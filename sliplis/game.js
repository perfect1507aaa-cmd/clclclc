{
  const $ = (id) => document.getElementById(id), KEY = 'sliplis-v1', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const X = Core;
  let S = X.start(), sel = '', drag = null, said = '', saidTill = 0, sure = 0;
  document.body.insertAdjacentHTML('afterbegin', Art.defs);
  $('eggpic').innerHTML = Art.egg;

  const UNITS = ['', 'К', 'М', 'Б', 'Т'];
  function num(n) {
    if (!isFinite(n)) return '∞';
    if (n < 10 && n % 1 > 0.05) return n.toFixed(1).replace('.', ',');
    if (n < 1000) return String(Math.floor(n));
    let e = Math.floor(Math.log10(n) / 3), v = n / 1000 ** e;
    if (v >= 999.5) { v /= 1000; e++; }
    const k = e - UNITS.length, name = k < 0 ? UNITS[e] : String.fromCharCode(97 + Math.floor(k / 26) % 26, 97 + (k % 26));
    return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : v.toFixed(0)).replace('.', ',') + name;
  }

  // ---------- sound: short synth pops, off until asked ----------
  let ac = null;
  function pop(f, to, len = 0.12, type = 'triangle', v = 0.12) {
    if (!S.sound || document.hidden) return;
    try {
      ac = ac || new AudioContext();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
    } catch (e) { S.sound = false; }
  }

  // ---------- slots ----------
  const el = {}, sig = {}, hpWas = {};
  const make = (k, box, css = '') => { box.insertAdjacentHTML('beforeend', `<button class="s" type="button" data-k="${k}" style="${css}"></button>`); el[k] = box.lastElementChild; };
  for (let i = 0; i < X.FIELD; i++) make('f' + i, $('arena'), `grid-area:${(i % 3) + 1}/${i < 3 ? 2 : 1}`);
  for (let i = 0; i < X.LAIR; i++) make('l' + i, $('lair'));
  const nameOf = (m) => X.CLANS[m.a].name.toLowerCase() + (m.b ? ' и ' + X.CLANS[m.b].name.toLowerCase() : '');
  function drawSlots() {
    const B = X.bonus(S);
    for (const k in el) {
      if (k[0] === 'e') continue;
      const m = X.get(S, k), lock = X.locked(S, k), power = m && num(X.atk(S, m, B)), now = lock ? 'x' : m ? m.id + ':' + m.t + ':' + power : '';
      if (sig[k] !== now) {
        const same = m && sig[k] && sig[k].startsWith(m.id + ':' + m.t + ':');
        sig[k] = now;
        if (same) el[k].querySelector('.n').textContent = power;
        else el[k].innerHTML = m ? `${Art.monster(m)}<span class="t">${m.t}</span><span class="n">${power}</span>${k[0] === 'f' ? '<span class="hp"><i></i></span>' : ''}` : '';
        el[k].classList.toggle('full', !!m); el[k].classList.toggle('lock', lock);
        el[k].setAttribute('aria-label', lock ? 'Место закрыто' : m ? `Уровень ${m.t}, ${nameOf(m)}, удар ${power}` : 'Пусто');
        hpWas[k] = -1;
      }
      if (m && k[0] === 'f') {
        const h = Math.round(m.hp * 100);
        if (h !== hpWas[k]) { hpWas[k] = h; el[k].querySelector('.hp i').style.transform = `scaleX(${h / 100})`; el[k].classList.toggle('down', !h); }
      } else el[k].classList.remove('down');
      el[k].classList.toggle('sel', sel === k);
      const held = drag && drag.on ? drag.k : sel, h = held && X.get(S, held);
      el[k].classList.toggle('match', !!(h && m && k !== held && m.t === h.t));
      el[k].classList.toggle('from', !!(drag && drag.on && drag.k === k));
    }
  }
  function drawFoes() {
    for (const k in el) if (k[0] === 'e') { el[k].remove(); delete el[k]; }
    for (const f of S.foes) {
      const k = 'e' + f.slot, d = document.createElement('div');
      d.className = 'foe' + (f.boss ? ' boss' : '');
      d.dataset.e = f.slot;
      d.style.gridArea = f.boss ? '1/4/4/6' : `${(f.slot % 3) + 1}/${f.slot < 3 ? 4 : 5}`;
      d.innerHTML = (f.boss ? `<b>${Art.FOE[f.kind][0]}</b>` : '') + Art.foe(f.kind) + '<span class="hp"><i></i></span>';
      d.title = Art.FOE[f.kind][0];
      if (f.hp <= 0) d.style.visibility = 'hidden';
      $('arena').append(d); el[k] = d; hpWas[k] = -1;
      if (!calm) d.animate([{ transform: 'translateX(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' });
    }
  }
  const foeBars = () => { for (const f of S.foes) { const k = 'e' + f.slot, h = Math.ceil((f.hp / f.max) * 100); if (el[k] && h !== hpWas[k]) { hpWas[k] = h; el[k].querySelector('.hp i').style.transform = `scaleX(${h / 100})`; } } };

  // ---------- flying things ----------
  const at = (k) => { const r = el[k] && el[k].getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; };
  function fly(node, frames, opt) { $('fx').append(node); const a = node.animate(frames, { fill: 'both', ...opt }); a.onfinish = () => node.remove(); }
  function float(k, text, cls = '') {
    const p = at(k);
    if (!p || document.hidden || $('fx').childElementCount > 40) return;
    const b = document.createElement('b'), x = p.x + (Math.random() - 0.5) * 30 - 12, y = p.y - 16;
    b.textContent = text; b.className = cls;
    fly(b, [{ transform: `translate(${x}px,${y}px) scale(.6)`, opacity: 1 }, { transform: `translate(${x}px,${y - 26}px) scale(1)`, opacity: 1, offset: 0.35 }, { transform: `translate(${x}px,${y - 46}px)`, opacity: 0 }], { duration: cls.includes('big') ? 1100 : 750, easing: 'ease-out' });
  }
  function splash(k, colors, n = 12) {
    const p = at(k);
    if (!p || calm || document.hidden) return;
    for (let i = 0; i < n; i++) {
      const d = document.createElement('i'), a = Math.random() * 6.28, r = p.w * (0.5 + Math.random() * 0.6);
      d.style.background = colors[i % colors.length];
      fly(d, [{ transform: `translate(${p.x - 6}px,${p.y - 6}px) scale(1.3)` }, { transform: `translate(${p.x - 6 + Math.cos(a) * r}px,${p.y - 6 + Math.sin(a) * r}px) scale(0)` }], { duration: 380 + Math.random() * 250, easing: 'cubic-bezier(.1,.7,.4,1)' });
    }
  }
  const pic = (k) => el[k] && el[k].querySelector('svg');
  function lunge(k, to) {
    const a = at(k), b = at(to), s = pic(k);
    if (!a || !b || !s || calm) return;
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, q = Math.min(26, d * 0.3);
    s.animate([{ transform: 'none' }, { transform: `translate(${((b.x - a.x) / d) * q}px,${((b.y - a.y) / d) * q}px) scale(1.08,.94)`, offset: 0.35 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }
  const squash = (k) => { const s = pic(k); if (s && !calm) s.animate([{ transform: 'scale(.4,.5)' }, { transform: 'scale(1.35,.75)', offset: 0.35 }, { transform: 'scale(.86,1.18)', offset: 0.62 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' }); };

  // ---------- words ----------
  function say(t, sec = 5) { said = t; saidTill = performance.now() + sec * 1000; }
  function hint() {
    if (said && performance.now() < saidTill) return said;
    const free = S.field.some((m, i) => !m && i < X.slots(S)), some = S.lair.some(Boolean);
    if (!S.merges) return 'Перетащи рогача на рогача. Или нажми на одного, потом на другого.';
    if (free && some) return 'На коврике есть место. Перетащи туда монстра посильнее.';
    if (!S.bought && !S.runs) return 'Враги роняют деньги. Купи яйцо, вылупится новый монстр.';
    if (S.farm) return `Не прошли. Копим силы, новая попытка через ${S.farm + 1} ${S.farm ? 'боя' : 'бой'}.`;
    if (S.top >= X.GLUE_FROM && !S.runs) return 'Когда упрёшься, слепи большой ком: начнёшь заново, но сильнее.';
    if (S.merges < 6) return 'Слипаются любые одного уровня. Разные дают гибрида, он считается за обоих.';
    return '';
  }

  // ---------- panels ----------
  const cache = {};
  const put = (id, v, prop = 'textContent') => { if (cache[id + prop] !== v) { cache[id + prop] = v; $(id)[prop] = v; } };
  const list = (box, all, tag) => { $(box).innerHTML = Object.entries(all).map(([k, u]) => `<button type="button" id="${tag}-${k}" data-${tag}="${k}"><b>${u.name}</b><em id="${tag}l-${k}"></em><span>${u.text}</span><strong id="${tag}c-${k}"></strong></button>`).join(''); };
  list('ups', X.UPS, 'up'); list('perks', X.PERKS, 'perk');
  $('clans').innerHTML = Object.keys(X.CLANS).map((c) => `<button type="button" id="c-${c}" data-c="${c}">${Art.mini(c)}<span class="p">${'<i></i>'.repeat(6)}</span><span id="cn-${c}"></span></button>`).join('');
  $('dots').innerHTML = '<i></i>'.repeat(10);
  function clanText(c) {
    const C = X.CLANS[c], n = X.counts(S)[c], l = X.level(n), next = X.NEED[l];
    if (S.best < C.from) return `${C.name}: появятся на волне ${C.from}.`;
    return `${C.name} ${C.does}. На коврике ${n}${l ? ': ' + C.say(C.v[l]) : ''}.` + (next ? ` Наберёшь ${next}: ${C.say(C.v[l + 1])}.` : '');
  }
  function drawPanels() {
    put('gold', num(S.gold)); put('rate', num(S.rate) + ' в секунду');
    put('wave', 'Волна ' + S.wave); $('push').hidden = !S.farm;
    const d = (S.wave - 1) % 10;
    if (cache.dots !== d) { cache.dots = d; [...$('dots').children].forEach((i, j) => { i.className = j < d ? 'on' : j === d ? 'now' : ''; }); }
    const full = S.lair.every(Boolean), c = X.buyCost(S);
    put('buyc', full ? 'ящик полон' : num(c)); put('buy', S.gold < c || full ? 'no' : '', 'className');
    $('egg').firstElementChild.style.transform = `scaleX(${Math.min(1, S.egg)})`;
    for (const k in X.UPS) {
      const end = X.up(S, k) >= X.UPS[k].max, cost = X.upCost(S, k);
      put('upc-' + k, end ? 'всё' : num(cost)); put('upl-' + k, X.up(S, k) ? 'ур. ' + X.up(S, k) : ''); put('up-' + k, end || S.gold < cost ? 'no' : '', 'className');
    }
    const got = X.glueFor(S.top), seen = S.runs > 0;
    put('lumpt', got ? `Слепить всех в один ком и начать с первой волны. Ком даст ${num(got)} клея, он остаётся навсегда.${seen ? ` Сейчас клея: ${num(S.glue)}.` : ''}` : `Откроется на волне ${X.GLUE_FROM}.${seen ? ` Клея: ${num(S.glue)}.` : ' Начнёшь заново, но с постоянными усилениями.'}`);
    $('lump').hidden = !got; put('lump', sure > performance.now() ? 'Точно? Нажми ещё раз' : `Слепить ком, +${num(got)}`);
    $('perks').hidden = !seen;
    if (seen) for (const k in X.PERKS) {
      const end = X.perk(S, k) >= X.PERKS[k].max, cost = X.perkCost(S, k);
      put('perkc-' + k, end ? 'всё' : num(cost)); put('perkl-' + k, X.perk(S, k) ? 'ур. ' + X.perk(S, k) : ''); put('perk-' + k, end || S.glue < cost ? 'no' : '', 'className');
    }
    const n = X.counts(S);
    for (const k in X.CLANS) {
      const open = S.best >= X.CLANS[k].from, key = (open ? 'o' : '') + n[k] + X.CLANS[k].say(X.CLANS[k].v[X.level(n[k])]);
      if (cache['c' + k] === key) continue;
      cache['c' + k] = key;
      $('c-' + k).className = X.level(n[k]) ? '' : 'off';
      [...$('c-' + k).querySelectorAll('.p i')].forEach((i, j) => i.classList.toggle('on', j < n[k]));
      put('cn-' + k, open ? X.CLANS[k].name : 'волна ' + X.CLANS[k].from);
    }
    put('hint', hint());
    put('snd', S.sound ? 'Звук вкл' : 'Звук выкл');
  }
  const draw = () => { drawSlots(); foeBars(); drawPanels(); };

  // ---------- what the rules tell us ----------
  function merged(k, m) {
    const c = [Art.C[m.a].c, Art.C[m.b || m.a].c, '#fff4df'];
    drawSlots(); squash(k); splash(k, c, 10 + Math.min(14, m.t));
    float(k, num(X.atk(S, m, X.bonus(S))), 'big');
    pop(180 + Math.min(m.t, 16) * 32, 420 + Math.min(m.t, 16) * 60, 0.16);
  }
  function show(list) {
    for (const e of list) {
      if (e.what === 'wave') drawFoes();
      else if (e.what === 'go') lunge(e.at, e.to);
      else if (e.what === 'hit') float(e.at, num(e.n), e.at[0] === 'f' ? 'ouch' : '');
      else if (e.what === 'dead') { const d = el[e.at]; if (d) { splash(e.at, ['#fff4df', '#cfd9dc', '#ff8a6a'], 8); float(e.at, '+' + num(e.gold), 'gold'); d.style.visibility = 'hidden'; } pop(320, 90, 0.1, 'square', 0.05); }
      else if (e.what === 'egg') { drawSlots(); squash(e.at); }
      else if (e.what === 'merge') merged(e.at, X.get(S, e.at));
      else if (e.what === 'win' && e.boss) { say('Босс повержен. Денег насыпало впятеро больше.', 4); pop(300, 900, 0.35); }
      else if (e.what === 'clan') say(`Новая порода: ${X.CLANS[e.clan].name.toLowerCase()}, ${X.CLANS[e.clan].does}.`, 9);
      else if (e.what === 'lose') { say('Отряд лёг. Сливай одинаковых, даже лежачих: склейка лечит.', 4); pop(200, 70, 0.3, 'sawtooth', 0.05); }
    }
  }

  // ---------- hands ----------
  function act(from, to) {
    const r = X.drop(S, from, to);
    sel = '';
    if (r === 'merge') {
      const m = X.get(S, to);
      merged(to, m);
      if (m.b && !S.hyb) { S.hyb = 1; say('Гибрид! Тело от нижнего, вторая половина от верхнего. Считается за обе породы. Чистый бьёт на четверть сильнее.', 10); }
    } else if (r) { drawSlots(); squash(to); pop(240, 200, 0.06); }
    draw(); keep();
  }
  function toField(k) {
    let best = -1;
    for (let i = 0; i < X.slots(S); i++) if (!S.field[i]) { best = i; break; } else if (best < 0 || S.field[i].t < S.field[best].t) best = i;
    if (k[0] === 'l') act(k, 'f' + best); else { const i = S.lair.indexOf(null); if (i >= 0) act(k, 'l' + i); else { sel = ''; draw(); } }
  }
  function tap(k) {
    if (X.locked(S, k)) { sel = ''; say('Место откроется за улучшение «Место в отряде».'); return draw(); }
    if (sel === k) return toField(k);
    if (sel && X.get(S, sel)) return act(sel, k);
    sel = X.get(S, k) ? k : ''; draw();
  }
  const slotAt = (x, y) => { const s = document.elementFromPoint(x, y)?.closest('[data-k]'); return s && s.dataset.k; };
  document.addEventListener('pointerdown', (e) => {
    const s = e.target.closest('.s.full');
    if (!s || e.button > 0 || drag) return;
    drag = { k: s.dataset.k, id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
      const m = X.get(S, drag.k);
      if (!m) { drag = null; return; }
      drag.on = true; sel = ''; drag.w = el[drag.k].offsetWidth * 1.1;
      const g = document.createElement('div');
      g.id = 'ghost'; g.style.width = g.style.height = drag.w + 'px'; g.innerHTML = Art.monster(m);
      $('fx').append(g); drag.g = g; drawSlots();
    }
    e.preventDefault();
    drag.g.style.transform = `translate(${e.clientX - drag.w / 2}px,${e.clientY - drag.w * 0.6}px)`;
  });
  let dropped = 0;
  function letGo(e, cancel) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.on) return;
    d.g.remove(); dropped = performance.now();
    const to = !cancel && slotAt(e.clientX, e.clientY);
    if (to && X.locked(S, to)) say('Место откроется за улучшение «Место в отряде».');
    if (to && X.get(S, d.k)) act(d.k, to); else drawSlots();
  }
  document.addEventListener('pointerup', (e) => letGo(e)); document.addEventListener('pointercancel', (e) => letGo(e, true));
  document.addEventListener('dragstart', (e) => e.preventDefault());
  document.addEventListener('click', (e) => {
    if (performance.now() - dropped < 60) return;
    const s = e.target.closest('.s');
    if (s) return tap(s.dataset.k);
    const f = e.target.closest('[data-e]');
    if (f) { const out = X.poke(S, +f.dataset.e); if (out.length) { const p = pic('e' + f.dataset.e); if (p && !calm) p.animate([{ transform: 'scale(.88)' }, { transform: 'none' }], 120); pop(500, 260, 0.05); show(out); draw(); } return; }
    const b = e.target.closest('button');
    if (!b) { if (sel) { sel = ''; draw(); } return; }
    const { up, perk, c } = b.dataset;
    if (c) say(clanText(c), 8);
    if (up) { if (X.buyUp(S, up)) { pop(420, 640, 0.12); if (up === 'hatch') say('Яйца подросли, и вся мелочь подтянулась до их уровня.'); } }
    if (perk) { if (X.buyPerk(S, perk)) pop(420, 760, 0.16); }
    if (b.id === 'buy') { const k = X.buy(S); if (k) { drawSlots(); squash(k); pop(260, 380, 0.08); } else if (S.lair.every(Boolean)) say('Ящик полон. Слепи пару одного уровня.', 3); }
    if (b.id === 'push') X.push(S);
    if (b.id === 'snd') { S.sound = !S.sound; pop(400, 600); }
    if (b.id === 'lump') {
      if (sure < performance.now()) sure = performance.now() + 3500;
      else { sure = 0; const got = X.lump(S); drawFoes(); say(`Ком слеплен: +${num(got)} клея. Трать его на розовые листочки.`, 12); pop(120, 700, 0.5); }
    }
    draw(); keep();
  });

  // ---------- time and saving ----------
  const pack = () => { S.at = Date.now(); return S; };
  function keep() { try { localStorage.setItem(KEY, JSON.stringify(pack())); } catch (e) { /* no storage: the game still runs */ } }
  const good = (d) => d && d.v === 1 && Number.isFinite(d.gold) && d.wave >= 1 && Array.isArray(d.field) && d.field.length === X.FIELD && Array.isArray(d.lair) && d.lair.length === X.LAIR && Array.isArray(d.foes) && [...d.field, ...d.lair].every((m) => !m || (X.CLANS[m.a] && (!m.b || X.CLANS[m.b]) && m.t >= 1));
  function start(hot) {
    let old = null;
    try { old = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* no storage */ }
    const d = [hot, old].filter(good).sort((a, b) => b.at - a.at)[0];
    if (d) {
      S = { ...X.fresh(), ...d };
      const gone = (Date.now() - S.at) / 1000;
      if (gone > 60) { const g = X.away(S, gone); if (g >= 1) say(`Пока тебя не было, монстры накопили ${num(g)}.`, 9); }
    }
    drawFoes(); draw();
    let was = performance.now(), rest = 0;
    setInterval(() => {
      const now = performance.now(), dt = (now - was) / 1000;
      was = now;
      if (dt > 90) { X.away(S, dt); rest = 0; drawFoes(); return draw(); }
      rest += dt;
      const quiet = rest > 0.5;
      let wave = false;
      while (rest >= 0.05) { rest -= 0.05; const out = X.step(S, 0.05); if (quiet) wave = wave || out.length > 0; else if (out.length) show(out); }
      if (wave) drawFoes();
      if (drag && !X.get(S, drag.k)) { if (drag.g) drag.g.remove(); drag = null; }
      draw();
    }, 50);
    setInterval(keep, 5000);
    addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(pack);
  if (hot?.ready) hot.ready(start); else start(hot?.data);
}
