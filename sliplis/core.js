// Rules of the game, with no drawing. The state S is plain JSON, so it saves and simulates as is.
const Core = (() => {
  const CLANS = {
    slime: { name: 'Слизни', does: 'лечат отряд', from: 1, v: [0, 0.03, 0.07, 0.15], say: (v) => `+${Math.round(v * 100)}% здоровья в секунду` },
    horn: { name: 'Рогачи', does: 'бьют сильнее', from: 1, v: [1, 1.5, 2.5, 5], say: (v) => `удар ×${v}` },
    eye: { name: 'Глазуны', does: 'бьют чаще', from: 6, v: [1, 1.4, 2, 3], say: (v) => `скорость ×${v}` },
    ice: { name: 'Ледышки', does: 'живучие', from: 12, v: [1, 1.5, 2.5, 5], say: (v) => `здоровье ×${v}` },
    frog: { name: 'Жадины', does: 'приносят деньги', from: 20, v: [1, 1.6, 3, 7], say: (v) => `деньги ×${v}` },
  };
  const NEED = [2, 4, 6];
  const UPS = {
    hatch: { name: 'Яйца крупнее', text: 'новые монстры сразу на уровень старше', base: 150, k: 6.5, max: 99 },
    slot: { name: 'Место в отряде', text: 'ещё один боец на поле', base: 60, k: 22, max: 3 },
    rage: { name: 'Злость', text: 'удар ×1,3', base: 25, k: 1.9, max: 999 },
    fat: { name: 'Сало', text: 'здоровье ×1,3', base: 25, k: 1.9, max: 999 },
    greed: { name: 'Жадность', text: 'деньги ×1,25', base: 40, k: 2.1, max: 999 },
  };
  const PERKS = {
    might: { name: 'Крепкий ком', text: 'удар и здоровье ×1,6', base: 1, k: 1.75, max: 999 },
    rich: { name: 'Липкие лапы', text: 'деньги ×1,7', base: 1, k: 1.75, max: 999 },
    auto: { name: 'Сами липнут', text: 'пары в ящике слипаются сами', base: 3, k: 2.6, max: 5 },
    nest: { name: 'Тёплое гнездо', text: 'яйца появляются на 20% чаще', base: 2, k: 2, max: 8 },
    head: { name: 'Крупная порода', text: 'начинаешь с яйцами на уровень старше', base: 4, k: 3, max: 12 },
  };
  const LAIR = 15, FIELD = 6, BOSS = 10, GLUE_FROM = 20, FIGHT_MAX = 40;
  const KINDS = ['letter', 'mug', 'clock', 'folder', 'phone', 'stapler'], BOSSES = ['printer', 'monday', 'report'];
  const rnd = (n) => Math.floor(Math.random() * n);

  const fresh = () => ({ v: 1, gold: 12, wave: 1, top: 1, best: 1, farm: 0, bought: 0, ups: {}, perks: {}, glue: 0, runs: 0, merges: 0, big: 1,
    egg: 0, auto: 0, rate: 0, id: 1, field: Array(FIELD).fill(null), lair: Array(LAIR).fill(null), foes: [], rest: 0.6, clock: 0, sound: false, at: 0 });
  // Every run opens with a fighter on the field and a pair to glue.
  function seed(S) {
    const m = (a) => ({ id: S.id++, t: hatchTier(S), a, b: null, hp: 1, cd: 0.4 });
    S.field[1] = m('slime'); S.lair[6] = m('horn'); S.lair[8] = m('horn');
    return S;
  }
  const start = () => seed(fresh());
  const up = (S, k) => S.ups[k] || 0, perk = (S, k) => S.perks[k] || 0;
  const slots = (S) => 3 + up(S, 'slot');
  const hatchTier = (S) => 1 + up(S, 'hatch') + perk(S, 'head');
  const upCost = (S, k) => UPS[k].base * UPS[k].k ** up(S, k);
  const perkCost = (S, k) => Math.ceil(PERKS[k].base * PERKS[k].k ** perk(S, k));
  const buyCost = (S) => 5 * 1.075 ** S.bought * 2.4 ** perk(S, 'head');
  const eggTime = (S) => 9 * 0.8 ** perk(S, 'nest');
  const autoTime = (S) => [0, 6, 4, 2.5, 1.5, 0.7][perk(S, 'auto')];
  const clansOpen = (S) => Object.keys(CLANS).filter((c) => S.best >= CLANS[c].from);

  function counts(S) {
    const n = {};
    for (const c in CLANS) n[c] = 0;
    for (const m of S.field) if (m) { n[m.a]++; if (m.b) n[m.b]++; }
    return n;
  }
  const level = (n) => NEED.filter((x) => n >= x).length;
  function bonus(S) {
    const n = counts(S), out = {};
    for (const c in CLANS) out[c] = CLANS[c].v[level(n[c])];
    return out;
  }
  const pure = (m) => (m.b ? 1 : 1.25), STEP = 2.35;
  const atk = (S, m, B) => 3 * STEP ** (m.t - 1) * pure(m) * 1.3 ** up(S, 'rage') * 1.6 ** perk(S, 'might') * B.horn;
  const life = (S, m, B) => 24 * STEP ** (m.t - 1) * pure(m) * 1.3 ** up(S, 'fat') * 1.6 ** perk(S, 'might') * B.ice;
  const goldMul = (S, B) => 1.25 ** up(S, 'greed') * 1.7 ** perk(S, 'rich') * B.frog;

  const GROW = 1.28;
  const waveHp = (w) => 11 * GROW ** (w - 1) * (1 + w * 0.12), waveAtk = (w) => 1.4 * GROW ** (w - 1) * (1 + w * 0.06), waveGold = (w) => 3 * 1.16 ** (w - 1) * (1 + w * 0.05);
  const glueFor = (w) => (w < GLUE_FROM ? 0 : Math.floor(3 * 1.045 ** (w - GLUE_FROM)));

  function makeWave(S) {
    const w = S.wave, boss = w % BOSS === 0;
    S.clock = 0;
    if (boss) {
      const hp = waveHp(w) * 1.5;
      S.foes = [{ kind: BOSSES[(w / BOSS - 1) % BOSSES.length], boss: true, hp, max: hp, atk: waveAtk(w) * 1.3, gold: waveGold(w) * 5, cd: 1.4, slot: 0 }];
      return;
    }
    const n = Math.min(6, 1 + Math.floor((w % BOSS) / 1.6) + (w > 10 ? 1 : 0)), all = KINDS.slice(0, Math.min(KINDS.length, 2 + Math.floor(w / 4)));
    S.foes = Array.from({ length: n }, (_, i) => {
      const hp = waveHp(w) / n;
      return { kind: all[(w * 7 + i * 3) % all.length], hp, max: hp, atk: waveAtk(w) / n, gold: waveGold(w) / n, cd: 0.6 + Math.random(), slot: i };
    });
  }

  function hatch(S) {
    const free = S.lair.map((m, i) => (m ? -1 : i)).filter((i) => i >= 0);
    if (!free.length) return null;
    const i = free[0], open = clansOpen(S);
    S.lair[i] = { id: S.id++, t: hatchTier(S), a: open[rnd(open.length)], b: null, hp: 1, cd: Math.random() };
    S.big = Math.max(S.big, S.lair[i].t);
    return 'l' + i;
  }
  const get = (S, k) => (k[0] === 'f' ? S.field : S.lair)[+k.slice(1)];
  const set = (S, k, m) => { (k[0] === 'f' ? S.field : S.lair)[+k.slice(1)] = m; };
  const locked = (S, k) => k[0] === 'f' && +k.slice(1) >= slots(S);
  // The one dropped on keeps its body; the dragged one gives the second half.
  function glued(S, m, on) {
    const b = m.a !== on.a ? m.a : on.b || (m.b !== on.a ? m.b : null) || null;
    return { id: S.id++, t: on.t + 1, a: on.a, b, hp: 1, cd: 0.2 };
  }
  function drop(S, from, to) {
    const m = get(S, from), o = get(S, to);
    if (!m || from === to || locked(S, to)) return '';
    if (!o) { set(S, to, m); set(S, from, null); return 'move'; }
    if (o.t !== m.t) { set(S, to, m); set(S, from, o); return 'swap'; }
    const g = glued(S, m, o);
    set(S, to, g); set(S, from, null);
    S.merges++; S.big = Math.max(S.big, g.t);
    return 'merge';
  }
  // A pair in the lair for gluing without the player: twins first, then any two of one level.
  function pairIn(S) {
    let any = null;
    for (let i = 0; i < LAIR; i++) for (let j = i + 1; j < LAIR; j++) {
      const x = S.lair[i], y = S.lair[j];
      if (!x || !y || x.t !== y.t) continue;
      if (x.a === y.a && !x.b && !y.b) return ['l' + j, 'l' + i];
      any = any || ['l' + j, 'l' + i];
    }
    return any;
  }
  function buy(S) {
    const c = buyCost(S);
    if (S.gold < c) return null;
    const at = hatch(S);
    if (at) { S.gold -= c; S.bought++; }
    return at;
  }
  function buyUp(S, k) {
    const c = upCost(S, k);
    if (up(S, k) >= UPS[k].max || S.gold < c) return false;
    S.gold -= c; S.ups[k] = up(S, k) + 1;
    if (k === 'hatch') grow(S);
    return true;
  }
  // Nobody stays smaller than a new egg, so no monster is left without a pair for good.
  function grow(S) { const t = hatchTier(S); for (const m of [...S.field, ...S.lair]) if (m && m.t < t) m.t = t; S.big = Math.max(S.big, t); }
  function buyPerk(S, k) {
    const c = perkCost(S, k);
    if (perk(S, k) >= PERKS[k].max || S.glue < c) return false;
    S.glue -= c; S.perks[k] = perk(S, k) + 1;
    if (k === 'head') grow(S);
    return true;
  }
  function lump(S) {
    const got = glueFor(S.top);
    if (!got) return 0;
    Object.assign(S, { ...fresh(), best: S.best, big: S.big, merges: S.merges, sound: S.sound, perks: S.perks, glue: S.glue + got, runs: S.runs + 1 });
    S.gold = 12 * 2.4 ** perk(S, 'head');
    seed(S);
    return got;
  }

  const rowOf = (i) => i % 3;
  function aimAt(list, row) { // list: [slot, unit]; the front line covers the back one
    const front = list.filter(([i]) => i < 3), pool = front.length ? front : list;
    return pool.find(([i]) => rowOf(i) === row) || pool[rnd(pool.length)];
  }
  const alive = (S) => S.field.map((m, i) => [i, m]).filter(([, m]) => m && m.hp > 0);
  const foesUp = (S) => S.foes.map((f) => [f.slot, f]).filter(([, f]) => f.hp > 0);

  function hurtFoe(S, f, n, B, out) {
    f.hp -= n;
    out.push({ what: 'hit', at: 'e' + f.slot, n });
    if (f.hp > 0) return;
    f.hp = 0;
    const g = f.gold * goldMul(S, B);
    S.gold += g; S.rate += g / 30;
    out.push({ what: 'dead', at: 'e' + f.slot, gold: g });
  }
  function poke(S, slot) {
    const f = S.foes.find((x) => x.slot === slot && x.hp > 0), out = [];
    if (!f || S.rest > 0) return out;
    const B = bonus(S), all = S.field.reduce((n, m) => n + (m ? atk(S, m, B) : 0), 0);
    hurtFoe(S, f, Math.max(1, all * 0.12), B, out);
    return out;
  }
  function step(S, dt) {
    const out = [];
    S.rate *= Math.exp(-dt / 30);
    S.egg += dt / eggTime(S);
    if (S.egg >= 1) { const at = hatch(S); if (at) { S.egg = 0; out.push({ what: 'egg', at }); } else S.egg = 1; }
    if (perk(S, 'auto') && (S.auto += dt) >= autoTime(S)) { S.auto = 0; const p = pairIn(S); if (p) { drop(S, ...p); out.push({ what: 'merge', at: p[1], from: p[0] }); } }
    if (S.rest > 0) {
      S.rest -= dt;
      if (S.rest <= 0) { for (const m of [...S.field, ...S.lair]) if (m) m.hp = 1; makeWave(S); out.push({ what: 'wave' }); }
      return out;
    }
    if (!S.field.some(Boolean)) return out; // nobody to fight: the foes wait
    const B = bonus(S);
    S.clock += dt;
    for (const [i, m] of alive(S)) {
      if (B.slime) m.hp = Math.min(1, m.hp + B.slime * dt);
      m.cd -= dt * B.eye;
      if (m.cd > 0) continue;
      m.cd += 1;
      const goal = S.foes[0] && S.foes[0].boss ? foesUp(S)[0] : aimAt(foesUp(S), rowOf(i));
      if (!goal) break;
      out.push({ what: 'go', at: 'f' + i, to: 'e' + goal[0] });
      hurtFoe(S, goal[1], atk(S, m, B), B, out);
    }
    for (const [i, f] of foesUp(S)) {
      f.cd -= dt;
      if (f.cd > 0) continue;
      f.cd += f.boss ? 1.4 : 1.2;
      const goal = aimAt(alive(S), f.boss ? rnd(3) : rowOf(i));
      if (!goal) break;
      const n = f.atk * (f.boss ? 1.4 : 1.2);
      goal[1].hp = Math.max(0, goal[1].hp - n / life(S, goal[1], B));
      out.push({ what: 'go', at: 'e' + i, to: 'f' + goal[0] }, { what: 'hit', at: 'f' + goal[0], n });
      if (!goal[1].hp) out.push({ what: 'down', at: 'f' + goal[0] });
    }
    if (!foesUp(S).length) {
      out.push({ what: 'win', boss: S.foes[0].boss });
      S.top = Math.max(S.top, S.wave + 1);
      const had = clansOpen(S).length;
      S.best = Math.max(S.best, S.top);
      if (clansOpen(S).length > had) out.push({ what: 'clan', clan: clansOpen(S)[had] });
      if (S.farm > 0) S.farm--; else S.wave++;
      S.rest = 0.9;
    } else if (!alive(S).length || S.clock > FIGHT_MAX) {
      out.push({ what: 'lose' });
      S.wave = Math.max(1, S.wave - 1); S.farm = 3; S.rest = 1.3;
    }
    return out;
  }
  function push(S) { if (S.farm > 0) { S.farm = 0; S.wave++; S.foes = []; S.rest = 0.5; } }
  // Time away: half of the recent income, at most eight hours.
  function away(S, sec) { const g = S.rate * Math.min(sec, 28800) * 0.5; S.gold += g; for (let i = 0; i < Math.min(LAIR, sec / eggTime(S)); i++) hatch(S); return g; }

  return { CLANS, NEED, UPS, PERKS, LAIR, FIELD, BOSS, GLUE_FROM, fresh, start, up, perk, slots, hatchTier, upCost, perkCost, buyCost, eggTime, clansOpen, counts, level, bonus, atk, life, glueFor, get, set, locked, glued, drop, pairIn, buy, buyUp, buyPerk, lump, poke, step, push, away, waveGold };
})();
