// Every picture is a flat SVG in a 100x100 box. A monster is a body, eyes and a colour;
// a glued one wears the second colour on its right half, sewn with a seam.
const Art = (() => {
  const INK = '#26130e';
  const C = {
    slime: { c: '#5fce5a', d: '#2f9440', eye: 50, mouth: 70, body: 'M8 88Q4 44 30 25 50 10 70 25 96 44 92 88 84 97 76 90 68 84 60 90 50 98 40 90 32 84 24 90 16 97 8 88Z' },
    horn: { c: '#ff5b4a', d: '#c22c2c', eye: 48, mouth: 68, body: 'M13 42Q13 22 33 22H67Q87 22 87 42V76Q87 93 70 93H30Q13 93 13 76Z' },
    eye: { c: '#a98bff', d: '#6c4be0', eye: 46, mouth: 73, body: 'M50 12A39 39 0 0 1 89 51Q89 72 76 82L80 94H67L62 88Q50 92 38 88L33 94H20L24 82Q11 72 11 51A39 39 0 0 1 50 12Z' },
    ice: { c: '#62cbff', d: '#1f8fd6', eye: 50, mouth: 70, body: 'M46 9Q50 6 54 9L78 25 91 58Q92 61 91 64L79 90Q77 93 74 93H26Q23 93 21 90L9 64Q8 61 9 58L22 25Z' },
    frog: { c: '#ffc52e', d: '#d98a00', eye: 38, mouth: 64, body: 'M5 66Q5 42 21 37 22 20 36 20 46 20 50 29 54 20 64 20 78 20 79 37 95 42 95 66 95 93 68 93H32Q5 93 5 66Z' },
  };
  const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><clipPath id="half"><path d="M50 -20l4 14-6 14 6 14-6 14 6 14-6 14 6 14-6 14 4 14 80 10V-20z"/></clipPath>${Object.entries(C).map(([k, v]) => `<clipPath id="b-${k}"><path d="${v.body}"/></clipPath>`).join('')}</defs></svg>`;
  const horn = (s) => `<path d="M${50 + s * 20} 25Q${50 + s * 24} 8 ${50 + s * 42} 3 ${50 + s * 44} 22 ${50 + s * 34} 34Z" fill="#fff1d6"/>`;
  const stalk = (s) => `<path d="M${50 + s * 16} 20Q${50 + s * 20} 6 ${50 + s * 28} 4" stroke="${C.eye.d}" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="${50 + s * 30}" cy="4" r="8" fill="#fff"/><circle cx="${50 + s * 31}" cy="4" r="3.6" fill="${INK}"/>`;
  const shard = (s) => `<path d="M${50 + s * 14} 24L${50 + s * 20} -2 ${50 + s * 30} 28ZM${50 + s * 26} 30L${50 + s * 40} 10 ${50 + s * 38} 38Z" fill="#d8f4ff"/>`;
  const coin = (s) => `<circle cx="${50 + s * 24}" cy="14" r="11" fill="#ffe27a" stroke="${C.frog.d}" stroke-width="3"/><path d="M${50 + s * 24} 9v10" stroke="${C.frog.d}" stroke-width="3.4" stroke-linecap="round"/>`;
  const drip = () => `<path d="M52 14Q74 10 84 32 88 50 81 52 75 52 75 40 70 34 68 42 68 62 62 62 56 62 57 40Z" fill="${C.slime.c}"/>`;
  const behind = { horn: () => horn(-1) + horn(1), eye: () => '', ice: () => '', slime: () => '', frog: () => '' };
  const second = { horn: () => horn(1), eye: () => stalk(1), ice: () => shard(1), frog: () => coin(1), slime: () => '' };

  function eyes(m, y) {
    const n = ((m.t - 1) % 4) + 1, one = (x, yy, r) => `<circle cx="${x}" cy="${yy}" r="${r}" fill="#fff"/><circle cx="${x + r * 0.16}" cy="${yy + r * 0.12}" r="${r * 0.52}" fill="${INK}"/><circle cx="${x + r * 0.34}" cy="${yy - r * 0.18}" r="${r * 0.18}" fill="#fff"/>`;
    if (m.a === 'eye') return one(50, y + 2, 20) + [[24, 34], [76, 34], [50, 18]].slice(0, n - 1).map(([x, yy]) => one(x, yy, 7)).join('');
    if (m.a === 'frog') return (n === 1 ? [[36, y - 2, 13]] : [[35, y - 2, 13], [65, y - 2, 13], [50, y + 9, 7], [50, y - 8, 6]]).slice(0, n).map((e) => one(...e)).join('');
    return [[[50, 16]], [[35, 12], [65, 12]], [[27, 9], [50, 12], [73, 9]], [[24, 8], [41, 10], [59, 10], [76, 8]]][n - 1].map(([x, r]) => one(x, y, r)).join('');
  }
  function mouth(m, y, s) {
    if (s === 0) return `<path d="M39 ${y}Q50 ${y + 11} 61 ${y}" stroke="${INK}" stroke-width="4.6" fill="none" stroke-linecap="round"/>`;
    const w = s > 2 ? 24 : 18, teeth = s > 1 ? [-0.6, 0, 0.6] : [-0.4];
    return `<path d="M${50 - w} ${y - 2}H${50 + w}Q${50 + w - 4} ${y + 17} 50 ${y + 17} ${50 - w + 4} ${y + 17} ${50 - w} ${y - 2}Z" fill="${INK}"/>` + teeth.map((k) => `<path d="M${50 + k * w - 5} ${y - 2}h10l-5 8z" fill="#fff"/>`).join('') + (s > 2 ? `<path d="M40 ${y + 14}Q50 ${y + 6} 60 ${y + 14} 50 ${y + 19} 40 ${y + 14}Z" fill="#ff7c8f"/>` : '');
  }
  function monster(m) {
    const k = C[m.a], b = m.b && C[m.b], s = Math.floor((m.t - 1) / 4), size = Math.min(0.94, 0.78 + 0.015 * m.t), r = b || k;
    const wings = s > 3 ? `<path d="M22 46Q-8 10 -10 40 -14 58 4 60 6 70 20 66Z" fill="#fff1d6"/><path d="M78 46Q108 10 110 40 114 58 96 60 94 70 80 66Z" fill="#fff1d6"/>` : '';
    const spikes = s > 1 ? [[14, 40, -50], [28, 22, -25], [50, 13, 0], [72, 22, 25], [86, 40, 50]].map(([x, y, a], i) => `<path d="M-9 6L0 -15 9 6Z" fill="${i < 3 ? k.d : r.d}" transform="translate(${x} ${y}) rotate(${a})"/>`).join('') : '';
    const arms = s > 0 ? `<path d="M14 62Q-2 60 1 76" stroke="${k.d}" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M86 62Q102 60 99 76" stroke="${r.d}" stroke-width="9" fill="none" stroke-linecap="round"/>` : '';
    const crown = s > 2 ? `<path d="M31 18L28 -7 41 4 50 -12 59 4 72 -7 69 18Q50 24 31 18Z" fill="#ffd84a"/><path d="M50 -12L59 4 72 -7 69 18Q60 21 50 21Z" fill="#e9a81c"/>` : '';
    const halo = s > 4 ? `<g fill="#fff1d6">${Array.from({ length: Math.min(12, s + 3) }, (_, i) => `<circle cx="50" cy="-14" r="4" transform="rotate(${(i * 360) / Math.min(12, s + 3)} 50 52)"/>`).join('')}</g>` : '';
    return `<svg viewBox="-14 -20 128 122" aria-hidden="true"><g transform="translate(50 94) scale(${size}) translate(-50 -94)">${halo}${wings}${spikes}${arms}${behind[m.a]()}${b && m.b !== 'slime' ? second[m.b]() : ''}
      <path d="${k.body}" fill="${k.c}"/>${b ? `<path d="${k.body}" fill="${b.c}" clip-path="url(#half)"/>` : ''}
      <g clip-path="url(#b-${m.a})"><path d="M0 78Q50 104 100 52V110H0Z" fill="${INK}" opacity=".15"/>${m.a === 'ice' ? '<path d="M22 25L50 36 78 25 50 5Z" fill="#fff" opacity=".45"/>' : '<ellipse cx="28" cy="36" rx="9" ry="6" fill="#fff" opacity=".45" transform="rotate(-35 28 36)"/>'}${m.b === 'slime' ? drip() : ''}
      ${b ? `<path d="M50 -4l4 -2-6 14 6 14-6 14 6 14-6 14 6 14-6 14 4 14" stroke="${INK}" stroke-width="2.6" stroke-dasharray="5 4" fill="none" opacity=".7"/>` : ''}</g>
      ${eyes(m, k.eye)}${mouth(m, k.mouth, s)}${crown}</g></svg>`;
  }
  const face = (x, y, r = 5) => `<circle cx="${x - 13}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x + 13}" cy="${y}" r="${r}" fill="${INK}"/><path d="M${x - 23} ${y - 12}l16 6M${x + 23} ${y - 12}l-16 6" stroke="${INK}" stroke-width="4.4" stroke-linecap="round"/><path d="M${x - 9} ${y + 15}q9 -8 18 0" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  const FOE = {
    letter: ['Письмо', `<path d="M8 26h84v60H8z" fill="#fff6e6"/><path d="M50 62L92 26v60H8z" fill="#ecd9bb"/><path d="M8 26h84L50 60z" fill="#fff" stroke="#d6bd96" stroke-width="3" stroke-linejoin="round"/><circle cx="84" cy="26" r="12" fill="#ff5b4a"/><path d="M84 20v7M84 32v.5" stroke="#fff" stroke-width="4" stroke-linecap="round"/>${face(48, 70, 4.4)}`],
    mug: ['Остывший кофе', `<path d="M72 44h12q12 0 12 14t-12 14H72" stroke="#d9e4e6" stroke-width="9" fill="none"/><path d="M14 30h62v48q0 14-14 14H28q-14 0-14-14z" fill="#f7fbfb"/><path d="M56 30h20v48q0 14-14 14H48q12-24 8-62z" fill="#d3e0e2"/><ellipse cx="45" cy="30" rx="31" ry="8" fill="#6b3d22"/>${face(43, 60)}`],
    clock: ['Будильник', `<path d="M24 84l-8 10M76 84l8 10" stroke="#5b6d75" stroke-width="7" stroke-linecap="round"/><circle cx="22" cy="24" r="13" fill="#ff8a5c"/><circle cx="78" cy="24" r="13" fill="#e0633a"/><circle cx="50" cy="56" r="38" fill="#ff8a5c"/><path d="M50 18a38 38 0 0 1 0 76q22-34 0-76z" fill="#e0633a"/><circle cx="50" cy="56" r="29" fill="#fffaf0"/><path d="M50 33v8M27 56h5M68 56h5" stroke="#b9a58c" stroke-width="4" stroke-linecap="round"/>${face(50, 58, 4.4)}`],
    folder: ['Папка', `<path d="M8 28q0-6 6-6h24l8 10h40q6 0 6 6v46q0 6-6 6H14q-6 0-6-6z" fill="#4d9be0"/><path d="M18 30h64v20H18z" fill="#fff"/><path d="M8 46h84v38q0 6-6 6H14q-6 0-6-6z" fill="#74b7f2"/><path d="M92 46v38q0 6-6 6H40q42-8 52-44z" fill="#4d9be0"/>${face(48, 66)}`],
    phone: ['Телефон', `<path d="M22 44h56l12 42q0 8-8 8H18q-8 0-8-8z" fill="#7d8f96"/><path d="M62 44h16l12 42q0 8-8 8H52q18-20 10-50z" fill="#5b6d75"/><path d="M4 38q0-18 46-18t46 18v8q0 6-6 6H76q-6 0-6-6v-6H30v6q0 6-6 6H10q-6 0-6-6z" fill="#96a8ae"/>${face(48, 68)}`],
    stapler: ['Степлер', `<path d="M6 84h88v10H6z" fill="#5b6d75"/><path d="M8 82q-4-30 14-36L84 22q10-2 10 8v16q0 6-6 8L40 66l-8 16z" fill="#e5485a"/><path d="M94 36v10q0 6-6 8L40 66l-8 16H18q10-26 76-46z" fill="#b22c42"/><path d="M78 56h14v28H78z" fill="#cfd9dc"/>${face(44, 50, 4.4)}`],
    printer: ['Принтер зажевал', `<path d="M24 4h52v34H24z" fill="#fff"/><path d="M32 12h36M32 20h28" stroke="#c9d3d6" stroke-width="3"/><path d="M4 36q0-8 8-8h76q8 0 8 8v40q0 6-6 6H10q-6 0-6-6z" fill="#8fa3aa"/><path d="M96 36v40q0 6-6 6H50q36-14 40-54 6 2 6 8z" fill="#6b8088"/><path d="M16 58h68v8H16z" fill="${INK}"/><path d="M22 62h56l4 34-9-6-9 7-10-7-9 7-9-7-9 6-9-6z" fill="#fff"/><path d="M24 62l5 7 5-7 5 7 5-7 5 7 5-7 5 7 5-7 5 7 5-7z" fill="${INK}"/><circle cx="34" cy="44" r="7" fill="#fff"/><circle cx="66" cy="44" r="7" fill="#fff"/><circle cx="35" cy="45" r="3.4" fill="#e5485a"/><circle cx="65" cy="45" r="3.4" fill="#e5485a"/><path d="M22 32l18 6M78 32l-18 6" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`],
    monday: ['Понедельник', `<path d="M8 16h84v78H8z" fill="#fffaf0"/><path d="M62 16h30v78H48q30-34 14-78z" fill="#efdcc0"/><path d="M8 16h84v20H8z" fill="#e5485a"/><path d="M28 8v16M72 8v16" stroke="#7d8f96" stroke-width="6" stroke-linecap="round"/><text x="50" y="32" text-anchor="middle" font-family="Rubik,sans-serif" font-weight="800" font-size="15" fill="#fff">ПН</text><circle cx="34" cy="54" r="9" fill="${INK}"/><circle cx="66" cy="54" r="9" fill="${INK}"/><circle cx="36" cy="55" r="3.4" fill="#ff5b4a"/><circle cx="64" cy="55" r="3.4" fill="#ff5b4a"/><path d="M18 40l24 8M82 40l-24 8" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M26 72h48l-6 16H32z" fill="${INK}"/><path d="M28 72h10l-5 8zM40 72h10l-5 8zM51 72h10l-5 8zM62 72h10l-5 8z" fill="#fff"/>`],
    report: ['Годовой отчёт', `<path d="M14 88h76v8H14zM10 78h76v8H10zM16 68h76v8H16z" fill="#e3d2b6"/><path d="M12 4h60l18 18v52H12z" fill="#fffaf0"/><path d="M72 4l18 18H72z" fill="#d6bd96"/><path d="M22 22v-6M32 22v-11M42 22v-8M52 22V9" stroke="#1f8fd6" stroke-width="6"/><circle cx="34" cy="40" r="8" fill="${INK}"/><circle cx="66" cy="40" r="8" fill="${INK}"/><circle cx="36" cy="41" r="3" fill="#ffc52e"/><circle cx="64" cy="41" r="3" fill="#ffc52e"/><path d="M20 27l22 7M80 27l-22 7" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M26 56h48v10q-24 10-48 0z" fill="${INK}"/><path d="M28 56h12l-6 8zM44 56h12l-6 8zM60 56h12l-6 8z" fill="#fff"/>`],
  };
  const foe = (k) => `<svg viewBox="-4 -2 108 102" aria-hidden="true">${FOE[k][1]}</svg>`;
  const egg = `<svg viewBox="0 0 40 46" aria-hidden="true"><path d="M20 2Q36 18 36 29 36 44 20 44 4 44 4 29 4 18 20 2Z" fill="#fff6e6" stroke="#4b2a20" stroke-width="2.4"/><path d="M24 6Q36 20 36 29 36 44 20 44 34 32 24 6Z" fill="#e6cfa8"/><circle cx="14" cy="24" r="3.6" fill="#5fce5a"/><circle cx="24" cy="33" r="4.4" fill="#ff5b4a"/><circle cx="22" cy="17" r="2.6" fill="#a98bff"/></svg>`;
  const mini = (c) => monster({ a: c, b: null, t: 2 });
  return { C, FOE, defs, monster, foe, egg, mini };
})();
