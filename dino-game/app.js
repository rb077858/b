'use strict';

/* ================================================================
   Sprite sheet layout (Chrome dino, 2x / HDPI sheet: 2446 x 130)
   ================================================================ */
const SHEET_W = 2446;
const SHEET_H = 130;

const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

// cell: [x, y, w, h] = area that gets cleared. fit: optional inner box to draw into.
const SLOTS = [
  {
    id: 'trex', name: 'הדינוזאור', desc: 'עומד, רץ וקופץ (4 משבצות)', align: 'bottom', anim: 'run',
    cells: range(4, i => ({ c: [1678 + 88 * i, 2, 88, 94] })),
  },
  {
    id: 'duck', name: 'הדינוזאור מתכופף', desc: 'כשלוחצים חץ למטה (2 משבצות)', align: 'bottom', anim: 'run', link: 'trex',
    cells: range(2, i => ({ c: [2206 + 118 * i, 2, 118, 94], fit: [2206 + 118 * i, 44, 118, 52] })),
  },
  {
    id: 'crash', name: 'הדינוזאור נפסל', desc: 'כשנתקלים במכשול', align: 'bottom', anim: 'crash', link: 'trex',
    cells: range(2, i => ({ c: [2030 + 88 * i, 2, 88, 94] })),
  },
  {
    id: 'cactusSmall', name: 'קקטוס קטן', desc: 'מכשול נמוך (6 משבצות)', align: 'bottom',
    cells: range(6, i => ({ c: [446 + 34 * i, 2, 34, 70] })),
  },
  {
    id: 'cactusLarge', name: 'קקטוס גדול', desc: 'מכשול גבוה (6 משבצות)', align: 'bottom', link: 'cactusSmall',
    cells: range(6, i => ({ c: [652 + 50 * i, 2, 50, 100] })),
  },
  {
    id: 'ptero', name: 'הציפור (פטרודקטיל)', desc: 'מכשול מעופף (2 משבצות)', align: 'center', anim: 'flap',
    cells: range(2, i => ({ c: [260 + 92 * i, 2, 92, 80] })),
  },
  {
    id: 'cloud', name: 'ענן', desc: 'ברקע', align: 'center',
    cells: [{ c: [166, 2, 92, 28] }],
  },
  {
    id: 'restart', name: 'כפתור התחל מחדש', desc: 'מופיע בסוף המשחק', align: 'center',
    cells: [{ c: [2, 2, 72, 64] }],
  },
  {
    id: 'moon', name: 'ירח', desc: 'במצב לילה (7 שלבים)', align: 'center',
    cells: [0, 40, 80, 120, 200, 240, 280].map((x, i) => ({ c: [954 + x, 2, i === 3 ? 80 : 40, 80] })),
  },
  {
    id: 'star', name: 'כוכבים', desc: 'במצב לילה', align: 'center',
    cells: range(3, i => ({ c: [1276, 2 + 18 * i, 18, 18] })),
  },
];
const SLOT = Object.fromEntries(SLOTS.map(s => [s.id, s]));

// The cell next to the restart button always carries the site logo (not editable)
const LOGO_CELL = [76, 2, 88, 94];
let logoImg = null;

/* ================================================================
   Built-in collection: original pixel-art icons + emoji
   ================================================================ */
const PAL = {
  K: '#2b2b2b', W: '#f4f4f4', R: '#e53935', G: '#43a047', g: '#2e7d32', B: '#1e88e5', Y: '#fdd835',
  O: '#fb8c00', S: '#9e9e9e', s: '#757575', P: '#f48fb1', N: '#8d6e63', V: '#8e24aa', C: '#4dd0e1',
};
const PIXEL_ICONS = {
  'רוח': [
    '....WWWW....', '..WWWWWWWW..', '.WWWWWWWWWW.', '.WWKKWWKKWW.', 'WWWKBWWKBWWW', 'WWWWWWWWWWWW',
    'WWWWWPPWWWWW', 'WWWWWWWWWWWW', 'WWWWWWWWWWWW', 'WWWWWWWWWWWW', 'WW.WWW.WWW.W', 'W...W...W...',
  ],
  'סליים': [
    '.....GG.....', '....GGGG....', '..GGGGGGGG..', '.GGWWGGGGGG.', '.GWWGGGGGGG.', 'GGGKKGGGKKGG',
    'GGGKKGGGKKGG', 'GGGGGGGGGGGG', 'GGGGGKKKGGGG', 'gGGGGGGGGGGg', '.gggggggggg.',
  ],
  'פטרייה': [
    '....RRRR....', '..RRWWRRRR..', '.RRRWWRRWWR.', '.RRRRRRRWWR.', 'RRWWRRRRRRRR', 'RWWWRRRRWWRR',
    'RRRRRRRRRRRR', '...WWWWWW...', '...WKWWKW...', '...WWWWWW...', '...WWWWWW...', '....WWWW....',
  ],
  'לב': [
    '.RRR...RRR.', 'RRWRR.RRRRR', 'RWRRRRRRRRR', 'RRRRRRRRRRR', 'RRRRRRRRRRR', '.RRRRRRRRR.',
    '..RRRRRRR..', '...RRRRR...', '....RRR....', '.....R.....',
  ],
  'רובוט': [
    '.....YY.....', '.....ss.....', '..SSSSSSSS..', '..SCCSSCCS..', '..SCKSSCKS..', '..SSSSSSSS..',
    '..SSKKKKSS..', '..SSSSSSSS..', '....ssss....', '.SSSSSSSSSS.', 'SS.SRRBBS.SS', 'SS.SSSSSS.SS',
    'ss.SSSSSS.ss', '...SS..SS...', '...ss..ss...',
  ],
  'חייזר': [
    '...GGGGGG...', '..GGGGGGGG..', '.GGGGGGGGGG.', 'GGKKKGGKKKGG', 'GGKWKGGKWKGG', 'GGGKGGGGKGGG',
    '.GGGGGGGGGG.', '..GGGKKGGG..', '...GGGGGG...', '....gggg....', '...GGGGGG...', '..GG.GG.GG..',
  ],
  'טיל': [
    '....RR....', '...RWWR...', '...WWWW...', '..WWWWWW..', '..WWBBWW..', '..WBCCBW..', '..WWBBWW..',
    '..WWWWWW..', '..WWWWWW..', '.RWWWWWWR.', 'RRWWWWWWRR', 'RR.SSSS.RR', 'R...OO...R', '....YO....',
    '....OY....', '.....O....',
  ],
  'חתול': [
    'O..........O', 'OO........OO', 'OOO......OOO', 'OOOOOOOOOOOO', 'OOGKOOOOGKOO', 'OOGKOOOOGKOO',
    'OOOOOPPOOOOO', 'WWOOOKKOOOWW', 'OOOOOOOOOOOO', '.OOOOOOOOOO.', '..OOOOOOOO..',
  ],
  'מטבע': [
    '...YYYY...', '.YYYYYYYY.', '.YYWOOYYY.', 'YYWYYOYYYO', 'YYWYYOYYYO', 'YYYYYOYYYO', 'YYYYYOYYYO',
    '.YYYOOOYO.', '.YYYYYYOO.', '...OOOO...',
  ],
  'עץ': [
    '....GG....', '...GGGG...', '..GGgGGG..', '.GGGGGgGG.', '..GgGGGG..', '.GGGGGGgG.', 'GGgGGGGGGG',
    'GGGGGgGGGg', '.ggggggggg', '....NN....', '....NN....', '...NNNN...',
  ],
  'עב"מ': [
    '....CCCC....', '...CCWWCC...', '...CWCCCC...', '.SSSSSSSSSS.', 'SSYSSYSSYSSS', '.ssssssssss.',
    '...Y.Y.Y....',
  ],
  'פינגווין': [
    '...KKKK...', '..KKKKKK..', '.KKWKKWKK.', '.KKKOOKKK.', 'KKWWOOWWKK', 'KKWWWWWWKK', 'KKWWWWWWKK',
    '.KWWWWWWK.', '.KWWWWWWK.', '..WWWWWW..', '..OO..OO..',
  ],
  'דרקון': [
    '......GGGG..', '.....GGKGGG.', '.....GGGGGGW', 'G....GGGG...', 'GG..GGGGGGG.', 'GGGGGGYGG...',
    '.GGGGGYYGG..', '..GGGGGGGG..', '...GGGG.GG..', '...GG...G...',
  ],
  'פיצה': [
    'YYYYYYYYYYYY', 'NNNNNNNNNNNN', '.YRYYYYRYYY.', '.YYYYGYYYYY.', '..YYRYYYRY..', '..YYYYYYYY..',
    '...YYGYRY...', '....YYYY....', '....YRYY....', '.....YY.....',
  ],
};
const EMOJI = [
  '🦖', '🦕', '🐱', '🐶', '🦄', '🐸', '🐧', '🐼', '🦊', '🐔', '🦆', '🦅', '🐉', '🐢', '🐌', '🦋',
  '👻', '👽', '🤖', '🎃', '💩', '🥷', '🧙', '🧛', '🌵', '🌲', '🍄', '🔥', '💣', '🧱', '🪨', '⛄',
  '🍕', '🍩', '🍔', '🎂', '🍦', '⚽', '🏀', '🚀', '✈️', '🛸', '🚗', '☁️', '🌙', '⭐', '☀️', '💎',
  '🎈', '🎁', '🔁', '👑', '❤️', '🍉', '🍌', '🐝',
];
const DICEBEAR_STYLES = [
  'adventurer', 'adventurer-neutral', 'avataaars', 'big-ears', 'big-smile', 'bottts', 'bottts-neutral',
  'croodles', 'dylan', 'fun-emoji', 'icons', 'identicon', 'lorelei', 'micah', 'miniavs', 'notionists',
  'open-peeps', 'personas', 'pixel-art', 'rings', 'shapes', 'thumbs',
];
const RANDOM_WORDS = [
  'dino', 'nezuko', 'banana', 'rocket', 'pixel', 'shadow', 'cactus', 'thunder', 'mango', 'ninja', 'comet',
  'pickle', 'falafel', 'zebra', 'storm', 'lemon', 'galaxy', 'pepper', 'yeti', 'waffle', 'turbo', 'koala',
];
const randWord = () =>
  RANDOM_WORDS[Math.floor(Math.random() * RANDOM_WORDS.length)] + '-' + Math.random().toString(36).slice(2, 6);

/* ================================================================
   Icon builders: every source becomes a trimmed canvas
   ================================================================ */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function trim(src) {
  const w = src.width, h = src.height;
  const ctx = src.getContext('2d', { willReadFrequently: true });
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 10) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const out = makeCanvas(x1 - x0 + 1, y1 - y0 + 1);
  out.getContext('2d').drawImage(src, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  out.pixelated = !!src.pixelated;
  return out;
}

function pixelIcon(name) {
  const rows = PIXEL_ICONS[name];
  const gw = Math.max(...rows.map(r => r.length)), gh = rows.length;
  const S = 8, pad = 1;
  const grid = (x, y) => (rows[y] && rows[y][x] && rows[y][x] !== '.') ? rows[y][x] : null;
  const c = makeCanvas((gw + pad * 2) * S, (gh + pad * 2) * S);
  const ctx = c.getContext('2d');
  // dark outline around every filled pixel, so light icons read on the light ground
  ctx.fillStyle = '#2b2b2b';
  for (let y = -1; y <= gh; y++) {
    for (let x = -1; x <= gw; x++) {
      if (grid(x, y)) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && grid(x + dx, y + dy)) { near = true; break; }
      if (near) ctx.fillRect((x + pad) * S, (y + pad) * S, S, S);
    }
  }
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const k = grid(x, y);
      if (!k) continue;
      ctx.fillStyle = PAL[k] || '#000';
      ctx.fillRect((x + pad) * S, (y + pad) * S, S, S);
    }
  }
  c.pixelated = true;
  return trim(c);
}

function textIcon(text, color = '#535353', bold = true) {
  const t = (text || '').trim();
  if (!t) return null;
  const size = 160;
  const font = `${bold ? '800' : '500'} ${size}px Heebo, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
  const probe = makeCanvas(10, 10).getContext('2d');
  probe.font = font;
  const w = Math.ceil(probe.measureText(t).width) + 40;
  const c = makeCanvas(Math.min(w, 2400), size * 1.6);
  const ctx = c.getContext('2d');
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  ctx.fillText(t, c.width / 2, c.height / 2);
  return trim(c);
}

function sourceToCanvas(src) {
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  const max = 512, k = Math.min(1, max / Math.max(w, h));
  const c = makeCanvas(w * k, h * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}

// flood-fill from the borders, removing pixels close to the corner colour
function removeBackground(c, tol = 48) {
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const { width: w, height: h } = c;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  const ref = corners.map(i => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
  const close = (i) => {
    if (d[i * 4 + 3] < 10) return true;
    return ref.some(r => Math.abs(d[i * 4] - r[0]) + Math.abs(d[i * 4 + 1] - r[1]) + Math.abs(d[i * 4 + 2] - r[2]) <= tol);
  };
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (seen[i]) continue;
    seen[i] = 1;
    if (!close(i)) continue;
    d[i * 4 + 3] = 0;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w);
    if (y < h - 1) stack.push(i + w);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function loadImage(url, cors) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('load failed'));
    img.src = url;
  });
}

const diceCache = new Map();
async function dicebearIcon(style, seed) {
  const url = `https://api.dicebear.com/9.x/${encodeURIComponent(style)}/png?size=256&seed=${encodeURIComponent(seed)}`;
  if (!diceCache.has(url)) diceCache.set(url, loadImage(url, true).then(img => trim(sourceToCanvas(img))));
  try {
    return await diceCache.get(url);
  } catch (e) {
    diceCache.delete(url);
    throw e;
  }
}

/* ================================================================
   State
   ================================================================ */
const MODES = [
  ['template', 'מהתבנית'],
  ['collection', 'מהאוסף'],
  ['dicebear', 'DiceBear'],
  ['upload', 'תמונה שלי'],
  ['text', 'טקסט'],
  ['link', 'כמו…'],
  ['empty', 'ריק'],
];

const state = {
  template: null,
  templateName: 'template.png',
  gray: false,
  pixel: false,
  slots: {},
};
function defaultSlotState(slot) {
  return {
    mode: 'template',
    icon: null,
    pick: null,
    dice: { style: 'pixel-art', seed: '' },
    text: { value: '', color: '#535353' },
    upload: { canvas: null, removeBg: true, name: '' },
  };
}
SLOTS.forEach(s => { state.slots[s.id] = defaultSlotState(s); });

function iconFor(id, depth = 0) {
  const st = state.slots[id];
  if (st.mode === 'link' && depth < 3) {
    const target = SLOT[id].link;
    const t = state.slots[target];
    if (t.mode === 'template' || t.mode === 'empty') return null;
    return iconFor(target, depth + 1);
  }
  return st.icon;
}

/* ================================================================
   Sheet rendering
   ================================================================ */
const sheet = document.getElementById('sheet');
sheet.width = SHEET_W;
sheet.height = SHEET_H;
const sctx = sheet.getContext('2d');

function drawIconInBox(ctx, icon, box, slot, frame) {
  const [bx, by, bw, bh] = box;
  const pad = Math.max(1, Math.round(Math.min(bw, bh) * 0.04));
  let aw = bw - pad * 2, ah = bh - pad * 2;
  let sx = 1, sy = 1, dyOff = 0, rot = 0;

  if (slot.anim === 'run' && frame >= 2) dyOff = frame === 2 ? -3 : 0;          // little bob while running
  if (slot.anim === 'flap' && frame === 1) { sy = 0.82; dyOff = 4; }            // wings "flap"
  if (slot.anim === 'crash') rot = -0.22;                                        // falls over
  if (slot.id === 'duck') sx = 1.35;                                             // squashed & stretched

  const k = Math.min(aw / (icon.width * sx), ah / icon.height);
  const w = icon.width * k * sx, h = icon.height * k * sy;
  const cx = bx + bw / 2;
  const cy = slot.align === 'bottom' ? by + bh - pad - h / 2 : by + bh / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(bx, by, bw, bh);
  ctx.clip();
  ctx.imageSmoothingEnabled = !icon.pixelated;
  ctx.imageSmoothingQuality = 'high';
  if (state.gray) ctx.filter = 'grayscale(1) contrast(1.1)';
  ctx.translate(cx, cy + dyOff);
  if (rot) ctx.rotate(rot);

  if (state.pixel && !icon.pixelated) {
    const pw = Math.max(1, Math.round(w / 3)), ph = Math.max(1, Math.round(h / 3));
    const tmp = makeCanvas(pw, ph);
    const tctx = tmp.getContext('2d');
    tctx.drawImage(icon, 0, 0, pw, ph);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, -w / 2, -h / 2, w, h);
  } else {
    ctx.drawImage(icon, -w / 2, -h / 2, w, h);
  }
  ctx.restore();

  if (slot.anim === 'crash') {
    // tiny "x x" stars over the crashed character
    ctx.save();
    ctx.fillStyle = '#535353';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✕', bx + bw - 14, by + 16);
    ctx.restore();
  }
}

function renderSheet() {
  sctx.clearRect(0, 0, SHEET_W, SHEET_H);
  if (state.template) sctx.drawImage(state.template, 0, 0);
  sctx.clearRect(LOGO_CELL[0], 0, LOGO_CELL[2], 102);
  if (logoImg) sctx.drawImage(logoImg, LOGO_CELL[0], LOGO_CELL[1], LOGO_CELL[2], LOGO_CELL[3]);
  for (const slot of SLOTS) {
    const st = state.slots[slot.id];
    if (st.mode === 'template') continue;
    const icon = st.mode === 'empty' ? null : iconFor(slot.id);
    if (st.mode !== 'empty' && !icon) continue; // nothing chosen yet → keep template
    slot.cells.forEach((cell, i) => {
      const [x, y, w, h] = cell.c;
      sctx.clearRect(x, y, w, h);
      if (slot.id === 'trex' || slot.id === 'crash') sctx.clearRect(x, 0, w, 102);
      if (icon) drawIconInBox(sctx, icon, cell.fit || cell.c, slot, i);
    });
  }
  updateThumbs();
}

let renderQueued = false;
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; renderSheet(); });
}

/* ================================================================
   Slot cards UI
   ================================================================ */
const slotsEl = document.getElementById('slots');
const tpl = document.getElementById('slotTpl');
const cards = {};

function updateThumbs() {
  for (const slot of SLOTS) {
    const card = cards[slot.id];
    if (!card) continue;
    const t = card.thumb;
    const ctx = t.getContext('2d');
    ctx.clearRect(0, 0, t.width, t.height);
    const cell = slot.cells[slot.id === 'trex' ? 2 : 0].c;
    const k = Math.min((t.width - 8) / cell[2], (t.height - 8) / cell[3]);
    const w = cell[2] * k, h = cell[3] * k;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sheet, cell[0], cell[1], cell[2], cell[3], (t.width - w) / 2, (t.height - h) / 2, w, h);
  }
}

function el(tag, props = {}, kids = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v);
  }
  for (const kid of [].concat(kids)) if (kid != null) e.append(kid);
  return e;
}

function buildCards() {
  slotsEl.innerHTML = '';
  for (const slot of SLOTS) {
    const node = tpl.content.firstElementChild.cloneNode(true);
    node.querySelector('h3').textContent = slot.name;
    node.querySelector('.desc').textContent = slot.desc;
    const modes = node.querySelector('.modes');
    const panel = node.querySelector('.panel');
    const thumb = node.querySelector('.thumb');
    cards[slot.id] = { node, modes, panel, thumb };
    for (const [m, label] of MODES) {
      if (m === 'link' && !slot.link) continue;
      const text = m === 'link' ? `כמו ${SLOT[slot.link].name}` : label;
      modes.append(el('button', {
        type: 'button', textContent: text, role: 'tab',
        onclick: () => setMode(slot.id, m),
      }));
      modes.lastChild.dataset.mode = m;
    }
    slotsEl.append(node);
    renderPanel(slot.id);
  }
}

function setMode(id, mode) {
  const st = state.slots[id];
  st.mode = mode;
  if (mode === 'dicebear' && !st.dice.seed) st.dice.seed = randWord();
  renderPanel(id);
  if (mode === 'dicebear') refreshDice(id);
  if (mode === 'text') refreshText(id);
  if (mode === 'upload' && st.upload.canvas) refreshUpload(id);
  if (mode === 'collection' && st.pick) applyPick(id, st.pick, false);
  scheduleRender();
}

function renderPanel(id) {
  const slot = SLOT[id], st = state.slots[id], { modes, panel } = cards[id];
  modes.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === st.mode)));
  panel.innerHTML = '';

  if (st.mode === 'template') {
    panel.append(el('p', { class: 'note', textContent: 'נשאר כמו בתמונת התבנית.' }));
  } else if (st.mode === 'empty') {
    panel.append(el('p', { class: 'note', textContent: 'המשבצת תהיה שקופה (הדבר ייעלם מהמשחק, אבל עדיין אפשר להיתקל בו).' }));
  } else if (st.mode === 'link') {
    panel.append(el('p', { class: 'note', textContent: `ישתמש באותו אייקון שבחרתם ל"${SLOT[slot.link].name}".` }));
  } else if (st.mode === 'collection') {
    const pixGrid = el('div', { class: 'grid-icons' });
    for (const name of Object.keys(PIXEL_ICONS)) {
      const c = pixelIcon(name);
      const b = el('button', { type: 'button', title: name, onclick: () => applyPick(id, { type: 'pixel', name }) }, c);
      if (st.pick && st.pick.type === 'pixel' && st.pick.name === name) b.classList.add('on');
      pixGrid.append(b);
    }
    const emoGrid = el('div', { class: 'grid-icons' });
    for (const e of EMOJI) {
      const b = el('button', { type: 'button', textContent: e, onclick: () => applyPick(id, { type: 'emoji', name: e }) });
      if (st.pick && st.pick.type === 'emoji' && st.pick.name === e) b.classList.add('on');
      emoGrid.append(b);
    }
    panel.append(el('p', { class: 'grid-label', textContent: 'פיקסל־ארט מקורי' }), pixGrid,
      el('p', { class: 'grid-label', textContent: 'אימוג׳י' }), emoGrid);
  } else if (st.mode === 'dicebear') {
    const sel = el('select', { onchange: () => { st.dice.style = sel.value; refreshDice(id); } },
      DICEBEAR_STYLES.map(s => el('option', { value: s, textContent: s, selected: s === st.dice.style })));
    let tmr;
    const inp = el('input', {
      type: 'text', value: st.dice.seed, placeholder: 'טקסט (seed) — כל טקסט נותן דמות אחרת',
      oninput: () => { st.dice.seed = inp.value; clearTimeout(tmr); tmr = setTimeout(() => refreshDice(id), 350); },
    });
    const rnd = el('button', {
      class: 'btn', type: 'button', textContent: '🎲 אקראי',
      onclick: () => { st.dice.seed = randWord(); inp.value = st.dice.seed; refreshDice(id); },
    });
    const status = el('p', { class: 'note dice-status', textContent: 'האייקון נוצר לפי הסגנון והטקסט, דרך api.dicebear.com' });
    panel.append(el('div', { class: 'row' }, [sel]), el('div', { class: 'row' }, [inp, rnd]), status);
  } else if (st.mode === 'upload') {
    const file = el('input', {
      type: 'file', accept: 'image/*',
      onchange: async () => {
        const f = file.files[0];
        if (!f) return;
        try {
          const bmp = await createImageBitmap(f);
          st.upload.canvas = sourceToCanvas(bmp);
          st.upload.name = f.name;
          refreshUpload(id);
          renderPanel(id);
        } catch { toast('לא הצלחתי לקרוא את התמונה'); }
      },
    });
    const pick = el('label', { class: 'btn' }, ['📁 בחירת תמונה', file]);
    file.hidden = true;
    const chk = el('input', { type: 'checkbox', checked: st.upload.removeBg, onchange: () => { st.upload.removeBg = chk.checked; refreshUpload(id); } });
    panel.append(
      el('div', { class: 'row' }, [pick, el('span', { class: 'note', textContent: st.upload.name || 'PNG שקוף נראה הכי טוב' })]),
      el('label', { class: 'chk' }, [chk, 'הסרת רקע אחיד (לבן וכו׳)']),
    );
  } else if (st.mode === 'text') {
    const inp = el('input', {
      type: 'text', value: st.text.value, placeholder: 'מילה, אות או אימוג׳י',
      oninput: () => { st.text.value = inp.value; refreshText(id); },
    });
    const col = el('input', { type: 'color', value: st.text.color, oninput: () => { st.text.color = col.value; refreshText(id); } });
    panel.append(el('div', { class: 'row' }, [inp, col]));
  }
}

function applyPick(id, pick, rerenderPanel = true) {
  const st = state.slots[id];
  st.pick = pick;
  st.icon = pick.type === 'pixel' ? pixelIcon(pick.name) : textIcon(pick.name);
  if (rerenderPanel) {
    cards[id].panel.querySelectorAll('.grid-icons button').forEach(b => b.classList.remove('on'));
    const btns = [...cards[id].panel.querySelectorAll('.grid-icons button')];
    const hit = btns.find(b => (pick.type === 'pixel' ? b.title === pick.name : b.textContent === pick.name));
    if (hit) hit.classList.add('on');
  }
  scheduleRender();
}

async function refreshDice(id) {
  const st = state.slots[id];
  const raw = st.dice.seed;
  const seed = raw || 'dino';
  const style = st.dice.style;
  const status = cards[id].panel.querySelector('.dice-status');
  if (status) { status.className = 'note dice-status'; status.textContent = '⏳ טוען…'; }
  try {
    const icon = await dicebearIcon(style, seed);
    if (st.mode !== 'dicebear' || st.dice.seed !== raw || st.dice.style !== style) return;
    st.icon = icon;
    if (status) status.textContent = `✔️ ${style} · "${seed}"`;
    scheduleRender();
  } catch {
    if (status) { status.className = 'err dice-status'; status.textContent = 'לא הצלחתי להביא אייקון מ־DiceBear (בדקו חיבור לאינטרנט)'; }
  }
}

function refreshText(id) {
  const st = state.slots[id];
  st.icon = textIcon(st.text.value, st.text.color);
  scheduleRender();
}

function refreshUpload(id) {
  const st = state.slots[id];
  const src = st.upload.canvas;
  if (!src) return;
  const c = makeCanvas(src.width, src.height);
  c.getContext('2d').drawImage(src, 0, 0);
  if (st.upload.removeBg) removeBackground(c);
  st.icon = trim(c);
  scheduleRender();
}

/* ================================================================
   Template handling
   ================================================================ */
const tplInfo = document.getElementById('tplInfo');
async function setTemplate(src, name) {
  state.template = src;
  state.templateName = name;
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  const ok = w === SHEET_W && h === SHEET_H;
  tplInfo.textContent = ok
    ? `תבנית: ${name} (${w}×${h}) ✔️`
    : `⚠️ התבנית ${name} בגודל ${w}×${h}, אבל הגיליון של כרום הוא ${SHEET_W}×${SHEET_H}. ייתכן שהמיקומים לא יתאימו.`;
  scheduleRender();
}
loadImage('logo.svg').then(img => { logoImg = img; scheduleRender(); }).catch(() => {});
loadImage('template.png').then(img => setTemplate(img, 'template.png')).catch(() => {
  tplInfo.textContent = '⚠️ לא נמצאה תמונת התבנית template.png. אפשר להעלות תבנית ידנית.';
});
document.getElementById('tplFile').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try { setTemplate(await createImageBitmap(f), f.name); } catch { toast('לא הצלחתי לקרוא את התבנית'); }
  e.target.value = '';
});
document.getElementById('tplReset').addEventListener('click', () => {
  loadImage('template.png').then(img => setTemplate(img, 'template.png')).catch(() => toast('template.png לא נמצא'));
});

/* ================================================================
   Global controls
   ================================================================ */
document.getElementById('optGray').addEventListener('change', e => { state.gray = e.target.checked; scheduleRender(); });
document.getElementById('optPixel').addEventListener('change', e => { state.pixel = e.target.checked; scheduleRender(); });
document.getElementById('resetAll').addEventListener('click', () => {
  SLOTS.forEach(s => { state.slots[s.id] = defaultSlotState(s); renderPanel(s.id); });
  scheduleRender();
});
document.getElementById('randAll').addEventListener('click', () => {
  const style = DICEBEAR_STYLES[Math.floor(Math.random() * DICEBEAR_STYLES.length)];
  for (const s of SLOTS) {
    const st = state.slots[s.id];
    if (s.link && (s.id === 'duck' || s.id === 'crash')) { st.mode = 'link'; renderPanel(s.id); continue; }
    if (s.id === 'moon' || s.id === 'star') continue;
    st.mode = 'dicebear';
    st.dice = { style, seed: randWord() };
    renderPanel(s.id);
    refreshDice(s.id);
  }
  scheduleRender();
  toast(`הוגרל סגנון: ${style}`);
});

/* ================================================================
   Download + console command
   ================================================================ */
document.getElementById('downloadBtn').addEventListener('click', () => {
  renderSheet();
  sheet.toBlob(blob => {
    if (!blob) { toast('לא הצלחתי ליצור תמונה'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'dino-skin.png';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('✔️ התמונה הורדה. עכשיו העתיקו את הפקודה');
  }, 'image/png');
});

/* This function is pasted (as source text) into the console of chrome://dino.
   It opens a file picker and, once a skin is chosen, every draw from the game's
   sprite sheet is served from the chosen image instead. Works for both the 1x
   and 2x sprite sheets (coordinates are converted when needed). */
function dinoSkinLoader() {
  const P = CanvasRenderingContext2D.prototype;
  if (!P.__dinoOrigDraw) P.__dinoOrigDraw = P.drawImage;
  const draw = P.__dinoOrigDraw;
  // [x in 1x sheet, x in 2x sheet] where each region of the top row starts
  const L = [[2, 2], [40, 76], [86, 166], [134, 260], [228, 446], [332, 652], [484, 954], [645, 1276], [655, 1294], [848, 1678]];
  const up = (x, y) => {
    if (y >= 53) return [2 + (x - 2) * 2, 104 + (y - 54) * 2];
    let r = L[0]; for (const l of L) if (x >= l[0]) r = l;
    return [r[1] + (x - r[0]) * 2, 2 + (y - 2) * 2];
  };
  const down = (x, y) => {
    if (y >= 103) return [2 + (x - 2) / 2, 54 + (y - 104) / 2];
    let r = L[0]; for (const l of L) if (x >= l[1]) r = l;
    return [r[0] + (x - r[1]) / 2, 2 + (y - 2) / 2];
  };
  const isSprite = (img) => img instanceof HTMLImageElement &&
    (/^offline-resources-[12]x$/.test(img.id) || /offline-sprite/.test(img.src));
  P.drawImage = function (img, ...a) {
    const skin = window.__dinoSkin;
    if (skin && a.length === 8 && isSprite(img)) {
      let [sx, sy, sw, sh, dx, dy, dw, dh] = a;
      const src2 = img.naturalWidth > 1800, skin2 = skin.width > 1800;
      if (src2 !== skin2) {
        if (skin2) { [sx, sy] = up(sx, sy); sw *= 2; sh *= 2; }
        else { [sx, sy] = down(sx, sy); sw /= 2; sh /= 2; }
      }
      return draw.call(this, skin, sx, sy, sw, sh, dx, dy, dw, dh);
    }
    return draw.call(this, img, ...a);
  };
  const apply = async (file) => {
    if (!file || !/^image\//.test(file.type)) return;
    window.__dinoSkin = await createImageBitmap(file);
    console.log('%c🦖 הסקין הוחלף! (' + file.name + ')', 'font-size:16px;color:#2f7d4f');
    try { const r = window.Runner && Runner.instance_; if (r && r.trex) r.trex.draw(0, 0); } catch (e) { }
  };
  let input = document.getElementById('dino-skin-input');
  if (!input) {
    input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*'; input.id = 'dino-skin-input'; input.style.display = 'none';
    input.onchange = () => { apply(input.files[0]); input.value = ''; };
    document.body.appendChild(input);
    const btn = document.createElement('button');
    btn.textContent = '🦖 בחירת סקין';
    btn.style.cssText = 'position:fixed;top:10px;left:10px;z-index:99999;padding:8px 12px;font:600 14px sans-serif;border-radius:8px;border:1px solid #999;background:#fff;cursor:pointer';
    btn.onmousedown = btn.ontouchstart = (e) => e.stopPropagation();
    btn.onclick = (e) => { e.stopPropagation(); input.click(); };
    document.body.appendChild(btn);
    addEventListener('dragover', (e) => e.preventDefault());
    addEventListener('drop', (e) => { e.preventDefault(); apply(e.dataTransfer.files[0]); });
  }
  input.click();
  return '🦖 בחרו את הקובץ dino-skin.png';
}

const cmdEl = document.getElementById('cmd');
cmdEl.value = '(' + dinoSkinLoader.toString() + ')()';
document.getElementById('copyBtn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(cmdEl.value);
  } catch {
    cmdEl.select();
    document.execCommand('copy');
  }
  toast('📋 הפקודה הועתקה');
});

let toastT;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, 2600);
}

/* ================================================================
   Live preview: a tiny simulation drawn from the generated sheet
   (game units = 600 x 150, drawn on a 2x canvas)
   ================================================================ */
const game = document.getElementById('game');
const g = game.getContext('2d');
const gameBox = document.getElementById('gameBox');
const sim = {
  t: 0, last: 0, paused: false, night: false, speed: 6,
  groundX: 0, trexY: 93, vy: 0, ducking: false,
  obstacles: [], clouds: [{ x: 420, y: 40 }, { x: 150, y: 60 }], nextObs: 40, score: 0,
};
document.getElementById('nightBtn').addEventListener('click', () => {
  sim.night = !sim.night;
  gameBox.classList.toggle('night', sim.night);
});
const pauseBtn = document.getElementById('pauseBtn');
pauseBtn.addEventListener('click', () => {
  sim.paused = !sim.paused;
  pauseBtn.textContent = sim.paused ? '▶️ המשך' : '⏸️ עצור';
});

function spr(sx, sy, sw, sh, dx, dy) {
  // sheet coords are 2x; destination is game units, canvas is 2x
  g.drawImage(sheet, sx, sy, sw, sh, dx * 2, dy * 2, sw, sh);
}

function spawnObstacle() {
  const r = Math.random();
  if (r < 0.4) {
    const n = 1 + Math.floor(Math.random() * 3);
    sim.obstacles.push({ type: 'small', n, x: 620, y: 105, w: 17 * n });
  } else if (r < 0.75) {
    const n = 1 + Math.floor(Math.random() * 2);
    sim.obstacles.push({ type: 'large', n, x: 620, y: 90, w: 25 * n });
  } else {
    sim.obstacles.push({ type: 'ptero', x: 620, y: Math.random() < 0.5 ? 75 : 50, w: 46 });
  }
}

function step(dt) {
  const f = dt / 16.67;
  sim.t += dt;
  sim.score += dt / 100;
  sim.groundX = (sim.groundX + sim.speed * f) % 1200;
  for (const c of sim.clouds) { c.x -= 0.4 * f; if (c.x < -50) { c.x = 620 + Math.random() * 100; c.y = 30 + Math.random() * 40; } }
  for (const o of sim.obstacles) o.x -= (o.type === 'ptero' ? sim.speed + 1 : sim.speed) * f;
  sim.obstacles = sim.obstacles.filter(o => o.x > -80);
  sim.nextObs -= f;
  if (sim.nextObs <= 0) { spawnObstacle(); sim.nextObs = 60 + Math.random() * 70; }

  // simple "AI": jump over cacti and high birds, duck under low birds
  const ahead = sim.obstacles.find(o => o.x + o.w > 50 && o.x < 50 + 44 + 70);
  const onGround = sim.trexY >= 93;
  sim.ducking = false;
  if (ahead) {
    if (ahead.type === 'ptero' && ahead.y === 75) { if (onGround) sim.ducking = true; }
    else if (ahead.type !== 'ptero' && onGround && ahead.x < 50 + 44 + 30) sim.vy = -10;
  }
  sim.vy += 0.6 * f;
  sim.trexY = Math.min(93, sim.trexY + sim.vy * f);
  if (sim.trexY >= 93) sim.vy = 0;
}

function drawGame() {
  g.clearRect(0, 0, game.width, game.height);
  g.imageSmoothingEnabled = true;

  if (sim.night) {
    const phase = Math.floor(sim.t / 4000) % 7;
    const mx = [0, 40, 80, 120, 200, 240, 280][phase], mw = phase === 3 ? 80 : 40;
    spr(954 + mx, 2, mw, 80, 470, 30);
    spr(1276, 2, 18, 18, 120, 25);
    spr(1276, 20, 18, 18, 300, 55);
  }
  for (const c of sim.clouds) spr(166, 2, 92, 28, c.x, c.y);

  // horizon (2400 px wide in the sheet, two halves)
  const gx = sim.groundX * 2;
  g.drawImage(sheet, 2 + gx, 104, Math.min(2400 - gx, 1200), 24, 0, 254, Math.min(2400 - gx, 1200), 24);
  if (2400 - gx < 1200) g.drawImage(sheet, 2, 104, 1200 - (2400 - gx), 24, 2400 - gx, 254, 1200 - (2400 - gx), 24);

  for (const o of sim.obstacles) {
    if (o.type === 'small') spr(446, 2, 34 * o.n, 70, o.x, o.y);
    else if (o.type === 'large') spr(652, 2, 50 * o.n, 100, o.x, o.y);
    else spr(260 + (Math.floor(sim.t / 160) % 2) * 92, 2, 92, 80, o.x, o.y);
  }

  const runFrame = Math.floor(sim.t / 90) % 2;
  if (sim.ducking) spr(2206 + runFrame * 118, 2, 118, 94, 50, 93);
  else if (sim.trexY < 93) spr(1678, 2, 88, 94, 50, sim.trexY);
  else spr(1854 + runFrame * 88, 2, 88, 94, 50, sim.trexY);

  // score from the text sprite
  const s = String(Math.floor(sim.score) % 100000).padStart(5, '0');
  for (let i = 0; i < s.length; i++) spr(1294 + 20 * Number(s[i]), 2, 20, 26, 545 + i * 11, 5);
}

function loop(now) {
  const dt = Math.min(50, now - (sim.last || now));
  sim.last = now;
  if (!sim.paused) step(dt);
  drawGame();
  requestAnimationFrame(loop);
}

buildCards();
renderSheet();
requestAnimationFrame(loop);
