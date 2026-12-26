/* Pictures made once and kept as bitmaps: the black unit silhouettes against their land and the hero helms (cut from units.webp),
   the stone table and the hall behind it. Nothing here runs per frame. */
const Art = (() => {
'use strict';
/* one muted palette per land: night, a single light, everything else in fog */
const PAL = {
  haven:     {sky:['#0f141b','#35424f','#a39d88'], far:'#59646d', mid:'#2c353e', near:'#12161b', glow:'#e2d7b6', tone:'#aab6c0', stone:[50,54,60]},
  inferno:   {sky:['#0e0807','#381813','#a05530'], far:'#5a2b20', mid:'#2e1511', near:'#130908', glow:'#e09a62', tone:'#c98f74', stone:[52,43,40]},
  sylvan:    {sky:['#0a0f0b','#28362a','#8b9470'], far:'#4c5b48', mid:'#212d22', near:'#0c120d', glow:'#d3d6a4', tone:'#aab58c', stone:[46,51,43]},
  dungeon:   {sky:['#0b0910','#272034','#6f6186'], far:'#443a58', mid:'#1f192b', near:'#0d0a12', glow:'#c0aed6', tone:'#ab9dbd', stone:[47,44,55]},
  necropolis:{sky:['#080c0c','#1f302e','#7b968b'], far:'#40564f', mid:'#1b2a28', near:'#0a1010', glow:'#cfe3d6', tone:'#a3b8ad', stone:[43,50,49]},
  academy:   {sky:['#100e15','#40313a','#ab895f'], far:'#68504c', mid:'#33262f', near:'#141017', glow:'#e8cb94', tone:'#c4ab83', stone:[60,54,46]},
};
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgba = (h, a) => { const c = hex(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = s => { let h = 7; for (const ch of s) h = Math.imul(h, 31) + ch.charCodeAt(0) | 0; return h; };

/* ---------- tiling noise ---------- */
let _noise = null;
function noise() {
  if (_noise) return _noise;
  const N = 256, c = canvas(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), R = rng(11), f = new Float32Array(N * N);
  for (const [cells, amp] of [[6, .5], [14, .28], [36, .2], [128, .26]]) {
    const lat = Float32Array.from({length: cells * cells}, R), k = cells / N;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x * k, fy = y * k, x0 = fx | 0, y0 = fy | 0, x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
      let u = fx - x0, v = fy - y0; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      f[y * N + x] += amp * ((lat[y0 * cells + x0] * (1 - u) + lat[y0 * cells + x1] * u) * (1 - v) + (lat[y1 * cells + x0] * (1 - u) + lat[y1 * cells + x1] * u) * v);
    }
  }
  for (let i = 0; i < f.length; i++) { const v = (f[i] / 1.24 - .5) * 2.1; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v > 0 ? 255 : 0; im.data[i * 4 + 3] = Math.min(255, Math.abs(v) * 210); }
  g.putImageData(im, 0, 0); return _noise = c;
}

/* ---------- faction scenes ---------- */
function ridge(g, w, h, y, amp, steps, R, col, jag) {
  g.fillStyle = col; g.beginPath(); g.moveTo(0, h); let py = y + (R() - .5) * amp; g.lineTo(0, py);
  for (let i = 1; i <= steps; i++) {
    const x = w * i / steps, ny = y + (R() - .5) * amp * 2;
    if (jag) g.lineTo(x - w / steps * (.3 + R() * .4), ny - amp * .5), g.lineTo(x, y + amp * (.4 + R() * .5));
    else g.quadraticCurveTo(x - w / steps / 2, py, x, (py + ny) / 2);
    py = ny;
  }
  g.lineTo(w, h); g.closePath(); g.fill();
}
const glow = (g, x, y, r, col, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgba(col, a)); q.addColorStop(.45, rgba(col, a * .35)); q.addColorStop(1, rgba(col, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
const SCENE = {
  haven(g, w, h, R, P) {
    glow(g, w * .7, h * .5, h * .6, P.glow, .75);
    ridge(g, w, h, h * .56, h * .07, 7, R, rgba(P.far, .8));
    const u = h / 100, base = h * .66, x0 = w * (.12 + R() * .12);
    g.fillStyle = P.mid;
    for (let k = 0; k < Math.ceil(w / h * 1.3); k++) {
      const X = x0 + k * h * .82;
      for (const [dx, tw, th] of [[0, 9, 30], [13, 7, 20], [23, 12, 42], [38, 7, 24], [48, 9, 33]]) {
        const x = X + dx * u, W = tw * u, H = th * u; g.fillRect(x, base - H, W, H + h * .1);
        g.beginPath(); g.moveTo(x - u * 1.6, base - H); g.lineTo(x + W / 2, base - H - W * 1.5); g.lineTo(x + W + u * 1.6, base - H); g.fill();
        g.fillRect(x + W / 2 - u * .3, base - H - W * 1.5 - u * 6, u * .6, u * 6); g.beginPath(); g.moveTo(x + W / 2, base - H - W * 1.5 - u * 6); g.lineTo(x + W / 2 + u * 6, base - H - W * 1.5 - u * 4.4); g.lineTo(x + W / 2, base - H - W * 1.5 - u * 2.8); g.fill();
      }
      g.fillRect(X, base - 13 * u, 56 * u, 13 * u + h * .1);
      g.fillStyle = rgba(P.glow, .5); for (const [a, b] of [[4, 20], [27, 30], [29, 18], [51, 23]]) g.fillRect(X + a * u, base - b * u, 1.6 * u, 3 * u); g.fillStyle = P.mid;
    }
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) { const x = w * (.45 + i * .13); g.fillStyle = rgba(P.glow, .05); g.beginPath(); g.moveTo(w * .7, h * .3); g.lineTo(x - h * .3, h); g.lineTo(x - h * .1, h); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    ridge(g, w, h, h * .78, h * .04, 6, R, P.near);
  },
  inferno(g, w, h, R, P) {
    glow(g, w * .5, h * .62, h * .7, P.glow, .7);
    ridge(g, w, h, h * .55, h * .1, Math.ceil(w / h * 7), R, rgba(P.far, .85), true);
    for (let k = 0; k < Math.max(1, Math.round(w / h / 1.2)); k++) {
      const x = w * (.24 + R() * .1) + k * h * 1.25, y = h * .7, W = h * .36, H = h * .44;
      g.fillStyle = P.mid; g.beginPath(); g.moveTo(x - W, y); g.quadraticCurveTo(x - W * .3, y - H * .35, x - W * .16, y - H); g.lineTo(x + W * .16, y - H); g.quadraticCurveTo(x + W * .3, y - H * .35, x + W, y); g.fill();
      glow(g, x, y - H, h * .22, P.glow, .7);
      g.strokeStyle = rgba(P.glow, .55); g.lineWidth = h * .01; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y - H); g.lineTo(x + h * .03, y - H * .7); g.lineTo(x - h * .02, y - H * .45); g.lineTo(x + h * .05, y - H * .1); g.stroke();
    }
    ridge(g, w, h, h * .76, h * .05, Math.ceil(w / h * 9), R, P.near, true);
  },
  sylvan(g, w, h, R, P) {
    glow(g, w * .5, h * .38, h * .75, P.glow, .6);
    for (const [col, n, tw, a] of [[P.far, 9, .035, .75], [P.mid, 6, .06, 1], [P.near, 3, .1, 1]]) {
      g.fillStyle = rgba(col, a);
      for (let i = 0; i < n * w / h; i++) {
        const x = (i + .2 + R() * .6) / (n * w / h) * w, t = h * tw * (.7 + R() * .6); if (col === P.near && Math.abs(x / w - .5) < .28 && w <= h * 1.2) continue;
        g.beginPath(); g.moveTo(x - t * 1.5, h); g.quadraticCurveTo(x - t * .5, h * .7, x - t * .4, 0); g.lineTo(x + t * .4, 0); g.quadraticCurveTo(x + t * .5, h * .7, x + t * 1.6, h); g.fill();
        for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x + (R() - .5) * h * .22, h * (.02 + R() * .16), h * (.09 + R() * .06), h * .07, 0, 0, 7); g.fill(); }
      }
    }
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4 * w / h; i++) { const x = w * R(); g.fillStyle = rgba(P.glow, .07); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h * .1, 0); g.lineTo(x - h * .12, h); g.lineTo(x - h * .34, h); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    ridge(g, w, h, h * .82, h * .04, 9, R, P.near);
  },
  dungeon(g, w, h, R, P) {
    glow(g, w * .5, h * .55, h * .65, P.glow, .55);
    const spikes = (n, len, col, up) => { g.fillStyle = col; for (let i = 0; i < n * w / h; i++) { const x = (i + R()) / (n * w / h) * w, W = h * (.03 + R() * .05), L = h * len * (.4 + R() * .8); g.beginPath(); if (up) { g.moveTo(x - W, h); g.quadraticCurveTo(x - W * .3, h - L * .5, x, h - L); g.quadraticCurveTo(x + W * .3, h - L * .5, x + W, h); } else { g.moveTo(x - W, 0); g.quadraticCurveTo(x - W * .3, L * .5, x, L); g.quadraticCurveTo(x + W * .3, L * .5, x + W, 0); } g.fill(); } };
    spikes(9, .42, rgba(P.far, .75), false); spikes(8, .4, rgba(P.far, .7), true); spikes(7, .28, P.mid, false); spikes(6, .3, P.mid, true);
    for (let i = 0; i < 5 * w / h; i++) {
      const x = w * (i + .15 + R() * .5) / (5 * w / h), y = h * (.8 + R() * .08), s = h * (.06 + R() * .07), a = (R() - .5) * .7;
      glow(g, x, y - s, s * 2.2, P.glow, .2); g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = '#8877a3'; g.beginPath(); g.moveTo(-s * .3, 0); g.lineTo(-s * .34, -s * 1.3); g.lineTo(0, -s * 1.9); g.lineTo(s * .06, 0); g.fill();
      g.fillStyle = '#4a3d60'; g.beginPath(); g.moveTo(s * .06, 0); g.lineTo(0, -s * 1.9); g.lineTo(s * .34, -s * 1.2); g.lineTo(s * .3, 0); g.fill(); g.restore();
    }
    ridge(g, w, h, h * .86, h * .03, 8, R, P.near);
  },
  necropolis(g, w, h, R, P) {
    const mx = w * .68, my = h * .3; glow(g, mx, my, h * .55, P.glow, .6); g.fillStyle = '#c9d6cb'; g.beginPath(); g.arc(mx, my, h * .13, 0, 7); g.fill();
    g.fillStyle = 'rgba(110,135,125,.35)'; for (const [a, b, r] of [[-.04, -.03, .03], [.05, .03, .022], [-.01, .06, .018]]) { g.beginPath(); g.arc(mx + a * h, my + b * h, r * h, 0, 7); g.fill(); }
    ridge(g, w, h, h * .62, h * .07, 6, R, rgba(P.far, .7)); ridge(g, w, h, h * .72, h * .04, 7, R, P.mid);
    const branch = (x, y, a, l, t) => { if (l < h * .03) return; const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.lineWidth = t; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); branch(X, Y, a - .3 - R() * .4, l * .72, t * .66); branch(X, Y, a + .25 + R() * .45, l * .68, t * .62); };
    g.strokeStyle = P.near; g.lineCap = 'round'; for (let k = 0; k < Math.max(1, w / h | 0); k++) branch(w * .13 + k * h * 1.3, h * .84, -1.45, h * .22, h * .035);
    g.fillStyle = P.near;
    for (let i = 0; i < 5 * w / h; i++) { const x = w * (i + .3 + R() * .5) / (5 * w / h), y = h * .86, s = h * (.05 + R() * .03); g.save(); g.translate(x, y); g.rotate((R() - .5) * .3); if (i % 2) { g.fillRect(-s * .2, -s * 2.4, s * .4, s * 2.6); g.fillRect(-s * .75, -s * 1.85, s * 1.5, s * .4); } else { g.beginPath(); g.moveTo(-s * .7, s * .2); g.lineTo(-s * .7, -s); g.arc(0, -s, s * .7, Math.PI, 0); g.lineTo(s * .7, s * .2); g.fill(); } g.restore(); }
    ridge(g, w, h, h * .85, h * .02, 7, R, P.near);
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(190,215,200,.05)'; g.beginPath(); g.ellipse(w * R(), h * (.74 + R() * .16), w * .4, h * .05, 0, 0, 7); g.fill(); }
  },
  academy(g, w, h, R, P) {
    g.fillStyle = '#d8ccb0'; for (let i = 0; i < 26 * w / h; i++) { g.globalAlpha = .2 + R() * .6; g.fillRect(w * R(), h * .34 * R(), h * .008, h * .008); } g.globalAlpha = 1;
    glow(g, w * .5, h * .6, h * .6, P.glow, .75);
    ridge(g, w, h, h * .62, h * .05, 5, R, rgba(P.far, .85));
    const dome = (x, y, r, H, col) => { g.fillStyle = col; g.fillRect(x - r, y - H, r * 2, H + h * .12); g.beginPath(); g.moveTo(x - r * 1.15, y - H); g.bezierCurveTo(x - r * 1.7, y - H - r * 1.5, x - r * .3, y - H - r * 1.9, x, y - H - r * 2.7); g.bezierCurveTo(x + r * .3, y - H - r * 1.9, x + r * 1.7, y - H - r * 1.5, x + r * 1.15, y - H); g.fill(); };
    for (let k = 0; k < Math.ceil(w / h); k++) { const X = w * .08 + k * h * 1.02; for (const [dx, r, H] of [[.06, .028, .34], [.24, .085, .13], [.42, .035, .24], [.62, .1, .16], [.84, .028, .38]]) { dome(X + dx * h, h * .74, r * h, H * h, P.mid); g.fillStyle = rgba(P.glow, .8); g.fillRect(X + dx * h - h * .006, h * .74 - H * h * .7, h * .012, h * .035); } }
    ridge(g, w, h, h * .76, h * .04, 4, R, P.near);
  },
};
function scene(race, w, h, seed) {
  const c = canvas(w, h), g = c.getContext('2d'), P = PAL[race], q = g.createLinearGradient(0, 0, 0, h * .8);
  P.sky.forEach((s, i) => q.addColorStop(i / 2, s)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  SCENE[race](g, w, h, rng(seed), P); return c;
}

/* ---------- figure: the game's own approved silhouettes, flat black; their cut-outs let the light through ---------- */
const loadSVG = s => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); });
async function figure(svg, vb, N) {
  const im = await loadSVG(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${N}" height="${N}" overflow="visible"><style>*{fill:#000}.k{fill:#fff}.sep{stroke:#fff;stroke-width:2;stroke-linejoin:round;paint-order:stroke}</style>${svg}</svg>`);
  const c = canvas(N, N), g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(im, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N), a = d.data; for (let i = 0; i < a.length; i += 4) { a[i + 3] = a[i + 3] * (255 - a[i]) / 255; a[i] = 5; a[i + 1] = 4; a[i + 2] = 6; }
  g.putImageData(d, 0, 0); return c;
}
function tint(src, col) { const c = canvas(src.width, src.height), g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); return c; }
const toURL = c => new Promise(r => c.toBlob(b => r(URL.createObjectURL(b)), 'image/webp', .92));
const NP = 320;
/* the same print finish on every picture: fog, a single light, paper grain, dark corners */
function finish(g, N, P) {
  const v = g.createRadialGradient(N * .46, N * .4, N * .3, N * .5, N * .5, N * .76); v.addColorStop(0, 'rgba(6,5,7,0)'); v.addColorStop(1, 'rgba(6,5,7,.62)'); g.fillStyle = v; g.fillRect(0, 0, N, N);
  g.globalAlpha = .1; g.fillStyle = g.createPattern(noise(), 'repeat'); g.fillRect(0, 0, N, N); g.globalAlpha = 1;
}
async function plate(race, svg, vb, seed, N, size, cy) {
  const P = PAL[race], c = canvas(N, N), g = c.getContext('2d'), R = rng(seed), n = Math.round(N * size), x = (N - n) / 2, y = N * cy - n / 2, fig = await figure(svg, vb, n);
  g.filter = `blur(${N / 150}px)`; g.drawImage(scene(race, N, N, seed), 0, 0); g.filter = 'none';
  /* pale fog stands between the land and the figure, brightest right behind it */
  glow(g, N * .5, N * cy, N * .66, P.glow, .5); glow(g, N * .5, N * cy, N * .5, P.tone, .4);
  for (let i = 0; i < 6; i++) { g.save(); g.translate(N * R(), N * (.45 + R() * .4)); g.scale(1, .24); glow(g, 0, 0, N * (.35 + R() * .3), P.glow, .22); g.restore(); }
  g.filter = `blur(${N / 26}px)`; g.globalAlpha = .75; g.drawImage(tint(fig, P.glow), x, y); g.globalAlpha = 1; g.filter = 'none';
  finish(g, N, P); g.drawImage(fig, x, y); return toURL(c);
}
/* the approved sheet of pictures: a row per land, seven units and the hero's helm; cut once along its black lines */
const ROWS = ['haven', 'inferno', 'sylvan', 'dungeon', 'necropolis', 'academy'], CX = [0, 174.5, 350, 526.5, 703, 879, 1055.5, 1231.5, 1400], CY = [0, 173, 349.5, 525, 701, 878.5, 1045];
let sheet = null;
const loadSheet = () => sheet || (sheet = fetch('dark/units.webp').then(r => { if (!r.ok) throw new Error('units.webp ' + r.status); return r.blob(); }).then(b => createImageBitmap(b)));
async function cutOut(race, col, N) {
  const im = await loadSheet(), r = ROWS.indexOf(race), e = 4, x = CX[col] + e, y = CY[r] + e, w = Math.min(im.width - 1, CX[col + 1] - e) - x, h = Math.min(im.height - 1, CY[r + 1] - e) - y, k = Math.min(w, h);
  const c = canvas(N, N), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, x + (w - k) / 2, y + (h - k) / 2, k, k, 0, 0, N, N); return toURL(c);
}
/* units with another figure chosen in the list, and any trouble with the sheet: the silhouette is painted over its land */
const paintUnit = u => u.pick ? paint(u) : cutOut(u.race, u.i, 256).catch(() => paint(u));
const paintHero = h => cutOut(h.race, 7, 256).catch(() => plate(h.race, h.svg, '0 -4 64 68', 3, 200, .66, .53));
const paint = u => plate(u.race, u.svg, u.vb, hash(u.key), NP, .69, .45);
/* ---------- cache ---------- */
const units = new Map(), heroes = new Map();
let onReady = () => {};
const uid = (race, key, pick) => `${race}/${key}/${pick || 0}`;
function want(map, id, make) {
  let e = map.get(id); if (e) return e;
  e = {url: ''}; map.set(id, e);
  e.done = make().then(async u => { const i = new Image(); i.src = u; try { await i.decode(); } catch (_) {} e.url = u; e.keep = i; }).catch(err => { console.warn('art', id, err); });
  return e;
}
const unitURL = (race, key, pick) => units.get(uid(race, key, pick))?.url || '';
const heroURL = race => heroes.get(race)?.url || '';
/* paint what a match needs, a figure at a time so the page stays responsive */
async function prepare(list, heroList) {
  const todo = [...heroList.map(h => [heroes, h.race, () => paintHero(h)]), ...list.map(u => [units, uid(u.race, u.key, u.pick), () => paintUnit(u)])].filter(([m, id]) => !m.get(id));
  for (const [m, id, make] of todo) { await want(m, id, make).done; await new Promise(r => setTimeout(r, 0)); }
  if (todo.length) onReady();
}

/* ---------- the table ---------- */
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
function board(cv, o) {
  const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(o.w * dpr); cv.height = Math.round(o.h * dpr);
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); const {w, h, midY, pad: f} = o, R = rng(hash(o.pr + o.er)), grain = g.createPattern(noise(), 'repeat'), PP = PAL[o.pr], EP = PAL[o.er];
  /* old dark wood with a thin brass line */
  let q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#221b15'); q.addColorStop(.5, '#14100d'); q.addColorStop(1, '#1b1511');
  rr(g, 0, 0, w, h, 14); g.fillStyle = q; g.fill(); g.save(); g.clip(); g.globalAlpha = .16; g.scale(3, .5); g.fillStyle = grain; g.fillRect(0, 0, w, h * 2); g.restore();
  g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 2; rr(g, 1, 1, w - 2, h - 2, 13); g.stroke();
  g.strokeStyle = 'rgba(176,146,92,.42)'; g.lineWidth = 1; rr(g, f * .5, f * .5, w - f, h - f, 9); g.stroke();
  g.save(); rr(g, f - 2, f - 2, w - 2 * f + 4, h - 2 * f + 4, 8); g.clip(); g.fillStyle = '#080706'; g.fillRect(0, 0, w, h);
  for (const c of o.cells) {
    const [r0, g0, b0] = (c.side === 'p' ? PP : EP).stone, k = (c.camp ? .58 : .8) + R() * .16, {x, y} = c, W = c.w, H = c.h;
    g.save(); rr(g, x, y, W, H, 6); g.clip();
    q = g.createLinearGradient(x, y, x + W * .5, y + H); q.addColorStop(0, `rgb(${r0 * k * 1.12},${g0 * k * 1.12},${b0 * k * 1.12})`); q.addColorStop(1, `rgb(${r0 * k * .7},${g0 * k * .7},${b0 * k * .7})`); g.fillStyle = q; g.fillRect(x, y, W, H);
    g.save(); g.translate(x - R() * 200, y - R() * 200); g.globalAlpha = .11; g.fillStyle = grain; g.scale(1.6, 1.6); g.fillRect(0, 0, 640, 640); g.restore();
    if (R() < .7) { let X = x + W * (R() < .5 ? .02 : .98), Y = y + H * (.1 + R() * .8), a = Math.atan2(y + H / 2 - Y, x + W / 2 - X) + (R() - .5); const pts = [[X, Y]]; for (let i = 0; i < 4; i++) { a += (R() - .5) * 1.2; X += Math.cos(a) * W * .09; Y += Math.sin(a) * W * .09; pts.push([X, Y]); }
      for (const [dx, col] of [[.8, 'rgba(235,225,205,.08)'], [0, 'rgba(0,0,0,.45)']]) { g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a + dx, b + dx) : g.moveTo(a + dx, b + dx)); g.stroke(); } }
    const cx = x + W / 2, cy = y + H / 2, r = Math.min(W, H) * .2; for (const [dx, col] of [[.8, 'rgba(235,225,205,.07)'], [0, 'rgba(0,0,0,.34)']]) { g.strokeStyle = col; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx + dx, cy - r + dx); g.lineTo(cx + r + dx, cy + dx); g.lineTo(cx + dx, cy + r + dx); g.lineTo(cx - r + dx, cy + dx); g.closePath(); g.stroke(); }
    q = g.createLinearGradient(x, y, x, y + H); q.addColorStop(0, 'rgba(235,225,205,.12)'); q.addColorStop(.03, 'rgba(235,225,205,0)'); q.addColorStop(.86, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.4)'); g.fillStyle = q; g.fillRect(x, y, W, H);
    g.restore();
  }
  /* one lamp over the table, dark edges */
  q = g.createRadialGradient(w * .46, midY, h * .1, w * .5, midY, w * .66); q.addColorStop(0, 'rgba(255,226,170,.085)'); q.addColorStop(.5, 'rgba(255,226,170,.01)'); q.addColorStop(.51, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.restore();
  q = g.createLinearGradient(f, 0, w - f, 0); q.addColorStop(0, 'rgba(190,160,104,0)'); q.addColorStop(.5, 'rgba(190,160,104,.75)'); q.addColorStop(1, 'rgba(190,160,104,0)'); g.fillStyle = q; g.fillRect(f, midY - .75, w - 2 * f, 1.5);
}
/* the hall: the two lands, far away in the dark */
function hall(cv, pr, er) {
  const W = 960, H = 540; cv.width = W; cv.height = H; const g = cv.getContext('2d'), e = scene(er, W, H, 21), ge = e.getContext('2d');
  g.filter = 'blur(3px)'; g.drawImage(scene(pr, W, H, 12), 0, 0);
  ge.globalCompositeOperation = 'destination-in'; let q = ge.createLinearGradient(W * .3, 0, W * .7, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, '#000'); ge.fillStyle = q; ge.fillRect(0, 0, W, H); g.drawImage(e, 0, 0); g.filter = 'none';
  g.fillStyle = 'rgba(8,7,9,.74)'; g.fillRect(0, 0, W, H);
  q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, 'rgba(6,5,7,.5)'); q.addColorStop(.4, 'rgba(6,5,7,0)'); q.addColorStop(1, 'rgba(6,5,7,.8)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  g.globalAlpha = .05; g.fillStyle = g.createPattern(noise(), 'repeat'); g.fillRect(0, 0, W, H); g.globalAlpha = 1;
}
return {PAL, unitURL, heroURL, prepare, board, hall, set onReady(f) { onReady = f; }};
})();
