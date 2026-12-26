/* Opponent AI: a rules simulator and a Monte Carlo tree search over it.
   The same file runs in a Web Worker (normal case) and in the page (fallback, tests).

   How a move is chosen. The search plays thousands of short games from the current position:
     1. selection   - walk down the tree of actions, balancing what worked against what is untried (PUCT);
     2. expansion   - add one new action;
     3. simulation  - play on with a fast noisy policy until both sides have finished two turns;
     4. backup      - score the final position and credit every action on the path.
   The most visited action is played, and its subtree is kept for the next decision of the same turn.
   The AI does not see the player's hand: every simulated game deals the player random cards. */
(function (root) {
'use strict';
const ROWS = 4, FWD = [-1, 1], BACK = [3, 0], FRONT = [2, 1], CAMP_N = 3, HAND_MAX = 9, MANA_MAX = 4;
const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const at = (r, c) => r * 8 + c;                       // board cells live in a 4x8 grid, whatever the width
const END = 0, DEPLOY = 1, ATTACK = 2, STEP = 3, TRIO = 4, STACK = 5, CAMP = 6, UNCAMP = 7, UNSTACK = 8, HERO = 63;
const keyOf = a => a.k * 4096 + a.x * 64 + a.y;

/* ---------- rules context: unit tables of both sides and the mode ---------- */
const NUM = ['atk', 'hp', 'armor', 'charge', 'splash', 'breath', 'heal', 'poison'];
const FLAG = ['ranged', 'shield', 'quick', 'double', 'diagonal', 'noRetal', 'retalInf', 'retalRanged', 'chain', 'pierce', 'heroX2', 'summon', 'blind',
  'slow', 'undead', 'soak', 'ethereal', 'drain', 'raise', 'curse', 'brave'];
function context(req) {
  const def = u => {
    const d = {}; for (const k of NUM) d[k] = u[k] || 0; for (const k of FLAG) d[k] = !!u[k];
    d.ap = d.double ? 2 : 1;
    d.val = d.atk * 1.15 + d.hp * .34 + .5 + (d.ranged ? .5 + d.atk * .35 : 0) + (d.double ? d.atk * .8 : 0) + (d.diagonal ? .5 : 0) + (d.noRetal ? .4 + d.atk * .15 : 0)
      + (d.armor ? d.armor * d.hp * .06 : 0) + d.heal * .6 + d.splash * .5 + d.breath * .5 + d.poison * .5 + (d.pierce ? d.atk * .2 : 0) + (d.chain ? 1 : 0)
      + (d.blind ? 1.2 : 0) + (d.curse ? 1.2 : 0) + (d.drain ? .9 : 0) + (d.raise ? 1.5 : 0) + (d.ethereal ? 1.6 : 0) + (d.shield ? .4 : 0) + (d.heroX2 ? 2 : 0) - (d.slow ? .4 : 0);
    return d;
  };
  return {cols: req.cols, camp: !!req.camp, trio: req.upgrade === 'trio', stack: req.upgrade === 'stack', odds: req.odds, unlock: !!req.unlock, instant: !!req.instant,
    horizon: req.horizon || HORIZON, blunder: req.blunder || 0,
    U: [req.units[0].map(def), req.units[1].map(def)]};
}

/* ---------- state ----------
   unit: s side (0 the player, 1 the opponent), t tier, r/c cell, i camp slot (-1 on the field), sl asleep, ap action points,
   act acted, sw used its sleeping swap, ru retaliated, st stunned, po poison, cu cursed, so "solid" (a ghost's next blow lands). */
const unit = (s, t, hp, r, c, i, sl, ap) => ({s, t, hp, r, c, i, sl, ap, act: false, sw: false, ru: false, st: false, po: 0, cu: false, so: false, dead: false});
function link(s) {
  s.b = new Array(32).fill(null); s.cp = [[null, null, null], [null, null, null]];
  for (const u of s.un) if (u.i < 0) s.b[at(u.r, u.c)] = u; else s.cp[u.s][u.i] = u;
  return s;
}
function clone(s) {
  const un = new Array(s.un.length);
  for (let i = 0; i < un.length; i++) {
    const u = s.un[i];
    un[i] = {s: u.s, t: u.t, hp: u.hp, r: u.r, c: u.c, i: u.i, sl: u.sl, ap: u.ap, act: u.act, sw: u.sw, ru: u.ru, st: u.st, po: u.po, cu: u.cu, so: u.so, dead: false};
  }
  return link({un, b: null, cp: null, hero: [s.hero[0], s.hero[1]], mana: [s.mana[0], s.mana[1]], next: [s.next[0], s.next[1]],
    hand: [s.hand[0].slice(), s.hand[1].slice()], hn: [s.hn[0], s.hn[1]], unl: [s.unl[0], s.unl[1]], turn: s.turn, side: s.side, over: s.over});
}

/* ---------- rules (mirror of the game's own functions, without animation) ---------- */
function roll(G, s, side) {
  const o = G.odds, max = G.unlock ? s.unl[side] : o.length - 1;
  let sum = 0; for (let i = 0; i <= max && i < o.length; i++) sum += o[i];
  let x = Math.random() * sum;
  for (let i = 0; i <= max && i < o.length; i++) if ((x -= o[i]) < 0) return i;
  return 0;
}
function draw(G, s, side, n) { while (n-- > 0) if (s.hn[side] < HAND_MAX) { s.hand[side][roll(G, s, side)]++; s.hn[side]++; } }
function gain(s, side, n) { if (s.over < 0) { if (s.side === side) s.mana[side] += n; else s.next[side] += n; } }
function remove(s, u) { u.dead = true; s.un.splice(s.un.indexOf(u), 1); if (u.i < 0) { if (s.b[at(u.r, u.c)] === u) s.b[at(u.r, u.c)] = null; } else s.cp[u.s][u.i] = null; }
function place(s, u, r, c) { if (u.i < 0) { if (s.b[at(u.r, u.c)] === u) s.b[at(u.r, u.c)] = null; } else { s.cp[u.s][u.i] = null; u.i = -1; } u.r = r; u.c = c; s.b[at(r, c)] = u; }
const adj = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
const ready = u => u.i < 0 && !u.sl && u.ap > 0;
const eff = (G, t, d) => { const a = G.U[t.s][t.t].armor; return a ? Math.max(1, d - a) : d; };
const atkOf = (G, u) => { const a = G.U[u.s][u.t].atk; return u.cu ? Math.ceil(a / 2) : a; };
const dodges = (G, t) => G.U[t.s][t.t].ethereal && !t.so;
function rowFit(G, side, t, r) {
  const A = G.U[side][t];
  if (A.ranged) return r === BACK[side] ? 4 : -6;
  if (A.slow) return r === FRONT[side] ? 3 : -3;
  return r === FRONT[side] ? 3 : .5;
}
/* the first pair that forms a trio with x; with `moves`, one of the two must still have a move */
function trioOf(s, x, moves) {
  if (x.t >= 6 || x.i >= 0) return null;
  const same = []; for (const u of s.un) if (u !== x && u.s === x.s && u.t === x.t && u.i < 0) same.push(u);
  for (let i = 0; i < same.length; i++) for (let j = i + 1; j < same.length; j++) {
    const v = same[i], w = same[j], xv = adj(x, v), xw = adj(x, w), vw = adj(v, w);
    if (((xv && (xw || vw)) || (xw && vw)) && (!moves || ready(v) || ready(w))) return [v, w];
  }
  return null;
}
function spawn(G, s, side, near, sleep) {
  let spot = null;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const r = near.r + dr, c = near.c + dc;
    if ((!dr && !dc) || c < 0 || c >= G.cols || (r !== FRONT[side] && r !== BACK[side]) || s.b[at(r, c)]) continue;
    if (!spot || (spot[0] !== FRONT[side] && r === FRONT[side])) spot = [r, c];
  }
  if (!spot) return null;
  const A = G.U[side][0], v = unit(side, 0, A.hp, spot[0], spot[1], -1, sleep, sleep ? 0 : A.ap);
  s.un.push(v); s.b[at(v.r, v.c)] = v; return v;
}
function promote(G, s, u) {
  gain(s, u.s, 1); draw(G, s, u.s, 1);
  u.t++; const A = G.U[u.s][u.t]; u.hp = A.hp; u.sl = true;
  if (G.unlock) s.unl[u.s] = Math.max(s.unl[u.s], Math.min(u.t, 2));
  if (A.summon && u.i < 0) { const im = spawn(G, s, u.s, u, false); if (im) autoMerge(G, s, u.s, im); }
}
function autoMerge(G, s, side, pref) {
  if (!G.instant || !G.trio) return;
  for (let g = 0; g < 8; g++) {
    let best = null, bs = -99;
    if (pref && !pref.dead && trioOf(s, pref, false)) best = pref;
    else for (const x of s.un) if (x.s === side && x.i < 0 && trioOf(s, x, false)) { const f = rowFit(G, side, x.t + 1, x.r); if (f > bs) { bs = f; best = x; } }
    if (!best) return;
    trioOf(s, best, false).forEach(v => remove(s, v)); promote(G, s, best); pref = best;
  }
}
function kill(G, s, v) {
  gain(s, 1 - v.s, 1); remove(s, v);
  if (v.i < 0 && v.r === FRONT[v.s]) {
    const b = s.b[at(BACK[v.s], v.c)];
    if (b && !G.U[b.s][b.t].ranged) { place(s, b, FRONT[v.s], v.c); autoMerge(G, s, b.s, b); }
  }
}
function damage(G, s, t, raw) {
  if (G.U[t.s][t.t].ethereal) { if (!t.so) { t.so = true; return; } t.so = false; }
  t.hp -= eff(G, t, raw); if (t.hp <= 0) kill(G, s, t);
}
const foeAt = (G, s, side, r, c) => { if (r < 0 || r >= ROWS || c < 0 || c >= G.cols) return null; const v = s.b[at(r, c)]; return v && v.s !== side ? v : null; };
const pick = a => a.length ? a[Math.floor(Math.random() * a.length)] : null;
function around(G, s, u, r, c, x, y, dirs) { const out = []; for (const [dr, dc] of dirs) { const v = foeAt(G, s, u.s, r + dr, c + dc); if (v && v !== x && v !== y) out.push(v); } return out; }
function answers(G, u, t) {
  const A = G.U[u.s][u.t], T = G.U[t.s][t.t];
  if (t.t === 0 || (!T.ranged && t.r === BACK[t.s])) return false;
  return !t.dead && !u.dead && (T.brave || (!t.st && !t.sl)) && !A.noRetal && (!A.ranged || u.r === FRONT[u.s] || T.retalRanged) && (T.retalInf || !t.ru);
}
function blow(G, s, u, t) {
  const A = G.U[u.s][u.t], T = G.U[t.s][t.t], d = FWD[u.s], tr = t.r, tc = t.c;
  let dmg = atkOf(G, u); if (A.charge && Math.abs(tr - u.r) > 1) dmg += A.charge; if (A.ranged && T.shield) dmg = Math.ceil(dmg / 2);
  const behind = A.pierce ? foeAt(G, s, u.s, tr + d, tc) : null;
  const left = A.splash ? foeAt(G, s, u.s, tr, tc - 1) : null, right = A.splash ? foeAt(G, s, u.s, tr, tc + 1) : null;
  const flame = A.breath ? s.un.filter(v => v.i < 0 && v.s !== u.s && v.c === tc && (v.r - tr) * d > 0) : null;
  const hop1 = A.chain ? (foeAt(G, s, u.s, tr + d, tc) || pick(around(G, s, u, tr, tc, t, null, [[0, -1], [0, 1]]))) : null;
  const missed = dodges(G, t), excess = T.soak || missed ? 0 : eff(G, t, dmg) - t.hp, before = t.hp, dealt = missed ? 0 : Math.min(eff(G, t, dmg), before);
  damage(G, s, t, dmg);
  if (!t.dead && !missed) { if (A.poison && !T.undead) t.po = A.poison; if (A.curse) t.cu = true; if (A.blind) t.st = true; }
  if (answers(G, u, t)) { if (!T.retalInf) t.ru = true; damage(G, s, u, atkOf(G, t)); }
  if (A.drain && !u.dead && dealt > 0) u.hp = Math.min(A.hp, u.hp + dealt);
  if (A.raise && !u.dead && t.dead) { const sk = spawn(G, s, u.s, u, true); if (sk) autoMerge(G, s, u.s, sk); }
  if (A.chain) {
    if (!hop1 || hop1.dead) return;
    const r = hop1.r, c = hop1.c;
    const hop2 = pick(around(G, s, u, r, c, t, hop1, [[0, -1], [0, 1]])) || pick(around(G, s, u, r, c, t, hop1, [[-1, -1], [-1, 1], [1, -1], [1, 1]]));
    damage(G, s, hop1, 1); if (hop2 && !hop2.dead) damage(G, s, hop2, 1);
    return;
  }
  if (excess > 0) {
    let amount = excess;
    for (let r = tr; r >= 0 && r < ROWS && amount > 0; r += d) {
      const v = foeAt(G, s, u.s, r, tc); if (!v) continue;
      const over = G.U[v.s][v.t].soak || dodges(G, v) ? 0 : eff(G, v, amount) - v.hp; damage(G, s, v, amount); amount = over;
    }
    if (amount > 0) s.hero[1 - u.s] = Math.max(0, s.hero[1 - u.s] - amount);
  }
  if (behind && !behind.dead) damage(G, s, behind, Math.max(1, Math.floor(dmg / 2)));
  if (left && !left.dead) damage(G, s, left, A.splash);
  if (right && !right.dead) damage(G, s, right, A.splash);
  if (flame) for (const v of flame) if (!v.dead) damage(G, s, v, A.breath);
}
const heroDmg = (G, u) => { const A = G.U[u.s][u.t]; return (atkOf(G, u) + A.charge) * (A.heroX2 ? 2 : 1); };
function startTurn(G, s, side, first) {
  for (const u of s.un) if (u.s !== side) u.cu = false;
  for (const v of s.un.filter(v => v.s === side && v.i < 0 && v.po)) { const n = v.po; v.po = 0; if (!v.dead) damage(G, s, v, n); }
  for (const u of s.un) { if (u.s === side) { u.sl = u.st; u.st = false; u.ap = G.U[side][u.t].ap; u.act = false; u.sw = false; } u.ru = false; }
  s.mana[side] = Math.min(s.turn, MANA_MAX) + s.next[side]; s.next[side] = 0;
  for (const u of s.un) {
    const h = G.U[u.s][u.t].heal; if (!h || u.s !== side || u.i >= 0) continue;
    for (const v of s.un) if (v !== u && v.s === side && v.i < 0 && adj(u, v)) v.hp = Math.min(G.U[side][v.t].hp, v.hp + h);
  }
  if (!first) draw(G, s, side, 2);
}
function endTurn(G, s) {
  if (s.side === 0) { s.side = 1; startTurn(G, s, 1, s.turn === 1); } else { s.turn++; s.side = 0; startTurn(G, s, 0, false); }
}
const slot = (s, side, x) => x >= 32 ? s.cp[side][x - 32] : s.b[x];
function apply(G, s, a) {
  const side = s.side;
  if (a.k === END) { endTurn(G, s); return; }
  if (a.k === DEPLOY || a.k === CAMP || a.k === STACK) {
    const A = G.U[side][a.x]; s.hand[side][a.x]--; s.hn[side]--; s.mana[side] -= a.x + 1;
    if (a.k === STACK) { promote(G, s, slot(s, side, a.y)); return; }
    const u = a.k === CAMP ? unit(side, a.x, A.hp, -1, -1, a.y, !A.quick, 0) : unit(side, a.x, A.hp, a.y >> 3, a.y & 7, -1, !A.quick, A.ap);
    s.un.push(u); if (a.k === CAMP) s.cp[side][a.y] = u; else { s.b[a.y] = u; autoMerge(G, s, side, u); }
    return;
  }
  if (a.k === TRIO) { const u = s.b[a.x]; trioOf(s, u, true).forEach(v => remove(s, v)); promote(G, s, u); return; }
  if (a.k === STEP) {
    const u = s.b[a.x], v = s.b[a.y], asleep = u.sl || u.ap <= 0, r = a.y >> 3, c = a.y & 7;
    if (v) { v.r = u.r; v.c = u.c; s.b[a.x] = v; } else s.b[a.x] = null;
    u.r = r; u.c = c; s.b[a.y] = u;
    if (asleep) u.sw = true; else { u.ap--; u.act = true; }
    autoMerge(G, s, side, u); return;
  }
  if (a.k === UNCAMP) { place(s, s.cp[side][a.x], a.y >> 3, a.y & 7); return; }
  if (a.k === UNSTACK) { remove(s, s.cp[side][a.x]); promote(G, s, slot(s, side, a.y)); return; }
  const u = s.b[a.x]; u.ap--; u.act = true;
  if (a.y === HERO) s.hero[1 - side] = Math.max(0, s.hero[1 - side] - heroDmg(G, u)); else blow(G, s, u, s.b[a.y]);
  if (s.hero[1] <= 0) s.over = 0; else if (s.hero[0] <= 0) s.over = 1;
}

/* ---------- legal actions with a quick heuristic score (prior for the tree, policy for the simulations) ---------- */
function openLane(G, s, side, c) { const o = 1 - side; return !s.b[at(FRONT[o], c)] && !s.b[at(BACK[o], c)]; }
function cellScore(G, s, side, t, r, c) {
  const A = G.U[side][t], o = 1 - side, front = r === FRONT[side], mateF = s.b[at(FRONT[side], c)], mateB = s.b[at(BACK[side], c)];
  let v = A.ranged ? (front ? -6 : 4) : A.slow ? (front ? 3 : -3) : front ? 3 : mateF ? -1 : .5;
  if (A.soak && front && mateB) v += 1;
  const f1 = s.b[at(FRONT[o], c)], f2 = s.b[at(BACK[o], c)];
  if (A.charge && front && !f1) v += A.charge * .5;
  if (A.splash && front) for (const dc of [-1, 1]) if (foeAt(G, s, side, FRONT[o], c + dc)) v += .5;
  if (!f1 && !f2) v += 1.5 + A.atk * .4;
  else {
    const th = (f1 ? G.U[o][f1.t].atk : 0) + (f2 ? G.U[o][f2.t].atk : 0), weak = Math.min(f1 ? f1.hp : 99, f2 ? f2.hp : 99);
    v += 1 + (A.atk >= weak ? 1.2 : 0); if (!A.ranged && th >= A.hp) v -= 1.2;
    if (!mateF && !mateB) v += 1.5 + th * .3;
  }
  if (!A.ranged && front && mateB && G.U[side][mateB.t].ranged) v += 2.8;
  if (A.ranged && !front && mateF) v += 1;
  return v;
}
function near(G, s, side, t, r, c) { let n = 0; for (const [dr, dc] of ORTHO) { const rr = r + dr, cc = c + dc; if (cc < 0 || cc >= G.cols || rr < 0 || rr >= ROWS) continue; const v = s.b[at(rr, cc)]; if (v && v.s === side && v.t === t) n++; } return n; }
function hitScore(G, s, u, v) {
  const A = G.U[u.s][u.t], V = G.U[v.s][v.t];
  let raw = atkOf(G, u) + (A.charge && Math.abs(v.r - u.r) > 1 ? A.charge : 0); if (A.ranged && V.shield) raw = Math.ceil(raw / 2);
  const miss = dodges(G, v), dmg = miss ? 0 : eff(G, v, raw), kills = dmg >= v.hp, va = atkOf(G, v);
  let x = miss ? 1.5 + v.t * .5 - raw * .3 : kills ? 10 + va * 2 + v.t : Math.min(dmg, v.hp) + va * .6;
  let rt = !kills && answers(G, u, v) ? va : 0; if (A.curse && !kills && !miss) rt = Math.ceil(rt / 2);
  if (A.drain) x += Math.min(dmg, A.hp - u.hp) * .8;
  if (rt) x -= rt >= u.hp ? 8 : rt * .5;
  if (!kills && !miss) { if (A.poison && !V.undead && !v.po) x += v.hp - dmg <= A.poison ? 6 : 1.2; if (A.curse && !v.cu) x += va * .4; if (A.blind && !v.st) x += va * .6; }
  if (A.splash) for (const dc of [-1, 1]) { const w = foeAt(G, s, u.s, v.r, v.c + dc); if (w) x += Math.min(A.splash, w.hp) + (!dodges(G, w) && eff(G, w, A.splash) >= w.hp ? 6 : 0); }
  if (A.raise && kills) x += 2;
  return x;
}
function targets(G, s, u, out) {
  const A = G.U[u.s][u.t], d = FWD[u.s]; out.length = 0;
  if (A.ranged) { for (let r = u.r + d; r >= 0 && r < ROWS; r += d) { const v = foeAt(G, s, u.s, r, u.c); if (v) { out.push(v); break; } } }
  else {
    if (u.r !== FRONT[u.s]) return false;
    for (let dc = A.diagonal ? -1 : 0; dc <= (A.diagonal ? 1 : 0); dc++) { const v = foeAt(G, s, u.s, u.r + d, u.c + dc); if (v) out.push(v); }
    if (!s.b[at(u.r + d, u.c)]) { const v = foeAt(G, s, u.s, u.r + 2 * d, u.c); if (v) out.push(v); }
  }
  return openLane(G, s, u.s, u.c);
}
/* three units for one: worth it when the new unit outweighs them, opens a tier, or the board is full */
function mergeScore(G, s, side, u, pair) {
  const U = G.U[side], N = U[u.t + 1]; let v = N.val * .9 + 2.5; for (const w of [u, pair[0], pair[1]]) v -= U[w.t].val * (.4 + .6 * w.hp / U[w.t].hp) * (ready(w) ? 1 : .8);
  let free = 2 * G.cols; for (const w of s.un) if (w.s === side && w.i < 0) free--;
  if (free < 3) v += 3 * (3 - free); if (G.unlock && s.unl[side] < Math.min(u.t + 1, 2)) v += 5;
  return 4 + v + rowFit(G, side, u.t + 1, u.r) * .4 + near(G, s, side, u.t + 1, u.r, u.c);
}
const TG = [];
function actions(G, s) {
  const side = s.side, out = [{k: END, x: 0, y: 0, v: .4}], zone = side === 0 ? [2, 3] : [0, 1], U = G.U[side], mana = s.mana[side], hand = s.hand[side];
  const add = (k, x, y, v) => out.push({k, x, y, v});
  /* cards */
  for (let t = 0; t < 7; t++) {
    if (!hand[t] || t + 1 > mana) continue;
    const fits = t < 6 ? [rowFit(G, side, t + 1, 0), rowFit(G, side, t + 1, 1), rowFit(G, side, t + 1, 2), rowFit(G, side, t + 1, 3)] : null;
    for (const r of zone) for (let c = 0; c < G.cols; c++) {
      if (s.b[at(r, c)]) continue;
      let v = cellScore(G, s, side, t, r, c) + t * .5;
      if (G.trio && fits && (t >= 2 || fits[r] >= 0 || fits[FRONT[side]] >= 0)) {
        const n = near(G, s, side, t, r, c); v += n * (.8 + t * .4);
        if (n >= 2 || (n === 1 && hasPair(G, s, side, t, r, c))) v = Math.max(v, 4 + t);
      }
      add(DEPLOY, t, at(r, c), v);
    }
    if (G.stack && t < 6) for (const u of s.un) if (u.s === side && u.t === t) add(STACK, t, u.i >= 0 ? 32 + u.i : at(u.r, u.c), 4 + t * 1.5 + (u.i >= 0 ? 2 : rowFit(G, side, t + 1, u.r)));
    if (G.camp) for (let i = 0; i < CAMP_N; i++) if (!s.cp[side][i]) { add(CAMP, t, i, t < 6 && U[t + 1].ranged ? 1.5 : .2); break; }
  }
  /* units leaving the camp */
  if (G.camp) for (let i = 0; i < CAMP_N; i++) {
    const u = s.cp[side][i]; if (!u || u.sl) continue;
    for (const r of zone) for (let c = 0; c < G.cols; c++) if (!s.b[at(r, c)]) add(UNCAMP, i, at(r, c), cellScore(G, s, side, u.t, r, c) + 1);
    if (u.t < 6) for (const w of s.un) if (w !== u && w.s === side && w.t === u.t) add(UNSTACK, i, w.i >= 0 ? 32 + w.i : at(w.r, w.c), 5 + u.t * 1.5 + (w.i >= 0 ? 1 : rowFit(G, side, u.t + 1, w.r)));
  }
  /* units on the field */
  for (const u of s.un) {
    if (u.s !== side || u.i >= 0) continue;
    const A = U[u.t], x = at(u.r, u.c), act = !u.sl && u.ap > 0;
    if (act) {
      const hero = targets(G, s, u, TG);
      for (const v of TG) add(ATTACK, x, at(v.r, v.c), hitScore(G, s, u, v));
      if (hero) { const d = heroDmg(G, u); add(ATTACK, x, HERO, s.hero[1 - side] <= d ? 60 : d * 1.4 + (s.hero[1 - side] <= 10 ? d : 0)); }
      if (G.trio && !G.instant && u.t < 6 && trioOf(s, u, true)) add(TRIO, x, 0, mergeScore(G, s, side, u, trioOf(s, u, true)));
    }
    if (A.slow || !(act || (u.sl && !u.sw))) continue;
    const here = s.b[x];
    for (const [dr, dc] of ORTHO) {
      const r = u.r + dr, c = u.c + dc; if (c < 0 || c >= G.cols || (r !== zone[0] && r !== zone[1])) continue;
      const w = s.b[at(r, c)]; if (!w && !act) continue;
      if (w && (w.t === u.t || (w.act && act && u.t < w.t))) continue;                  // swapping twins changes nothing
      let v = -1.6;
      if (A.ranged && u.r === FRONT[side] && r === BACK[side]) v += w && U[w.t].ranged ? 0 : 4;
      else if (!A.ranged && u.r === BACK[side] && r === FRONT[side]) v += w ? (U[w.t].ranged ? 4 : .6) : 4;
      else if (A.ranged && r === FRONT[side]) v -= 3;
      if (act && !A.ranged && r === FRONT[side] && openLane(G, s, side, c) && u.ap > 1) v += 3;
      if (r === FRONT[side] && !w && !s.b[at(BACK[side], c)] && !openLane(G, s, side, c)) v += 1.2;
      if (G.trio && u.t < 6) { s.b[x] = null; const n = near(G, s, side, u.t, r, c); s.b[x] = here; if (n > near(G, s, side, u.t, u.r, u.c)) v += n * (1.4 + u.t * .8); }
      add(STEP, x, at(r, c), v);
    }
  }
  return out;
}
/* does a unit of tier t at (r, c) touch a unit that itself touches another one of the same tier? */
function hasPair(G, s, side, t, r, c) {
  for (const [dr, dc] of ORTHO) { const rr = r + dr, cc = c + dc; if (cc < 0 || cc >= G.cols || rr < 0 || rr >= ROWS) continue; const v = s.b[at(rr, cc)]; if (v && v.s === side && v.t === t && near(G, s, side, t, rr, cc) > 0) return true; }
  return false;
}

/* ---------- how good a position is for the opponent AI's side, 0..1 ---------- */
const heroVal = hp => hp * .55 + 7 * (1 - Math.exp(-hp / 6));
function evaluate(G, s, me) {
  if (s.over >= 0) return s.over === me ? 1 : 0;
  let d = heroVal(s.hero[me]) - heroVal(s.hero[1 - me]) + (s.hn[me] - s.hn[1 - me]) * .7 + (s.unl[me] - s.unl[1 - me]) * 1.2;
  for (const u of s.un) {
    const A = G.U[u.s][u.t]; let v = A.val * (.4 + .6 * u.hp / A.hp);
    if (u.st) v *= .85; if (u.cu) v *= .92; if (u.po) v -= .3; if (u.i >= 0) v *= .8; else if (A.ranged ? u.r === FRONT[u.s] : u.r === BACK[u.s]) v *= .9;
    if (G.trio && u.i < 0 && u.t < 6) v += near(G, s, u.s, u.t, u.r, u.c) * (.25 + u.t * .2);
    d += u.s === me ? v : -v;
  }
  return .02 + .96 / (1 + Math.exp(-d / 9));
}

/* ---------- search ---------- */
const HORIZON = 4, C_PUCT = 1.1, TEMP = 2.4;          // by default a simulated game lasts until both sides have ended two turns (difficulty can shorten it)
const node = () => ({n: 0, w: 0, ch: new Map()});
function deal(G, s, side) { const n = s.hn[side]; s.hand[side] = [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) s.hand[side][roll(G, s, side)]++; }
function choose(G, s, nd, me) {
  const A = actions(G, s); if (A.length === 1) return A[0];
  let top = -99; for (const a of A) if (a.v > top) top = a.v;
  let sum = 0; for (const a of A) sum += (a.p = Math.exp((a.v - top) / TEMP) + .015);
  const mine = s.side === me, q0 = nd.n ? nd.w / nd.n : .5, base = (mine ? q0 : 1 - q0) - .06, k = C_PUCT * Math.sqrt(nd.n + 1);
  let best = A[0], bs = -99;
  for (const a of A) {
    const c = nd.ch.get(keyOf(a)), n = c ? c.n : 0, q = n ? (mine ? c.w / n : 1 - c.w / n) : base, u = q + k * a.p / sum / (1 + n);
    if (u > bs) { bs = u; best = a; }
  }
  return best;
}
function policy(G, s) {
  const A = actions(G, s); let best = A[0], bs = 1 + Math.random();
  for (let i = 1; i < A.length; i++) { const v = A[i].v + Math.random() * 2.2; if (v > bs) { bs = v; best = A[i]; } }
  return best;
}
class Search {
  constructor(req) { this.root = node(); this.load(req); }
  load(req) {
    this.G = context(req); const q = req.state;
    this.me = q.side;
    this.s0 = link({un: q.units.map(u => Object.assign(unit(u.s, u.t, u.hp, u.r, u.c, u.i, u.sl, u.ap), u, {dead: false})), hero: q.hero.slice(), mana: q.mana.slice(), next: q.next.slice(),
      hand: [q.hand[0].slice(), q.hand[1].slice()], hn: q.hn.slice(), unl: q.unl.slice(), turn: q.turn, side: q.side, over: -1});
  }
  /* the chosen action was played: its subtree becomes the new root */
  advance(key, req) { this.root = this.root.ch.get(key) || node(); this.load(req); }
  iterate() {
    const G = this.G, me = this.me, s = clone(this.s0), path = [this.root];
    deal(G, s, 1 - me);
    let nd = this.root, ends = 0, grown = false, guard = 0;
    while (s.over < 0 && ends < G.horizon && guard++ < 160) {
      if (grown) { const a = policy(G, s); if (a.k === END) ends++; apply(G, s, a); continue; }
      const a = choose(G, s, nd, me), k = keyOf(a); if (a.k === END) ends++;
      apply(G, s, a);
      let c = nd.ch.get(k); if (!c) { c = node(); nd.ch.set(k, c); }
      grown = c.n === 0; nd = c; path.push(c);
    }
    let v = evaluate(G, s, me); if (s.over === me) v -= .01 * guard; for (const p of path) { p.n++; p.w += v; }
  }
  run(ms) {
    const end = now() + ms; let i = 0;
    do { for (let k = 0; k < 8; k++) this.iterate(); i += 8; } while (now() < end);
    return i;
  }
  best() {
    const A = actions(this.G, this.s0), kill = A.find(a => a.k === ATTACK && a.y === HERO && a.v === 60);
    if (kill) return {k: kill.k, x: kill.x, y: kill.y, key: keyOf(kill), n: 0, q: 1};   // the last blow is never postponed
    if (A.length === 1) return Object.assign(A[0], {key: keyOf(A[0]), n: 0, q: .5});
    /* easier levels sometimes play a plausible move from the quick heuristic instead of the searched one */
    if (this.G.blunder && Math.random() < this.G.blunder) { const a = policy(this.G, this.s0); return {k: a.k, x: a.x, y: a.y, key: keyOf(a), n: 0, q: .5, blunder: true}; }
    let b = null; for (const a of A) { const c = this.root.ch.get(keyOf(a)); if (c && c.n && (!b || c.n > b.n || (c.n === b.n && c.w / c.n > b.q))) b = {k: a.k, x: a.x, y: a.y, key: keyOf(a), n: c.n, q: c.w / c.n}; }
    return b || Object.assign(A[0], {key: 0, n: 0, q: .5});
  }
  only() { return actions(this.G, this.s0).length === 1; }
}
const now = () => (typeof performance !== 'undefined' ? performance : Date).now();

const API = {Search, context, link, clone, apply, actions, unit, evaluate, keyOf, END, DEPLOY, ATTACK, STEP, TRIO, STACK, CAMP, UNCAMP, UNSTACK, HERO};
if (typeof window === 'undefined' && typeof importScripts === 'function') {
  let search = null;
  root.onmessage = e => {
    const q = e.data;
    try {
      if (search && q.after != null) search.advance(q.after, q); else search = new Search(q);
      const sims = search.only() ? 0 : search.run(q.ms);
      root.postMessage({id: q.id, act: search.best(), sims, kept: search.root.n - sims});
    } catch (err) { root.postMessage({id: q.id, error: String(err && err.stack || err)}); }
  };
} else root.FieldAI = API;
})(typeof self !== 'undefined' ? self : this);
