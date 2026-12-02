// =====================================================================
//  הגרלה - the draw show: one animation (canvas 1080x1920) for the live view and for the exported video
//   style 'first': a slot machine that stops on each winner
//   style 'last' : everyone on screen, eliminated one by one, the last one left wins
//  Sound: effects synthesized with WebAudio (no audio files)
// =====================================================================
import { THEMES, flatPrizes } from "./common.js?v=20261203a";

export const W = 1080, H = 1920;
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const seg = (t, a, d) => clamp((t - a) / d);
const lerp = (a, b, x) => a + (b - a) * x;
const E = {
  out: x => 1 - Math.pow(1 - x, 3),
  out5: x => 1 - Math.pow(1 - x, 5),
  inOut: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  back: x => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); },
  elastic: x => x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - .75) * TAU / 3) + 1
};
function rng(seed) { let s = (seed >>> 0) || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

// ---------------------------------------------------------------------
//  Building the show from the raffle: a timeline of scenes + sound events
//  opts: { labels: Map(no -> name), meNo, pool: [names for the slot machine] }
// ---------------------------------------------------------------------
export function buildShow(r, opts = {}) {
  const th = THEMES[r.th?.c] || THEMES.party;
  const fp = flatPrizes(r);
  const style = r.ds === "last" ? "last" : "first";
  const w = (r.w || []).slice();
  const lab = no => opts.labels?.get(no) || `#${no}`;
  const S = { r, th, fp, style, w, lab, meNo: opts.meNo ?? null, events: [], seed: [...w, ...(r.el || []).slice(0, 30)].reduce((a, x) => (a * 31 + x) >>> 0, 7) % 100000 };
  const ev = (t, type, x) => S.events.push({ t, type, x });

  // ---- intro + countdown
  S.tIntro = 0; S.tCount = 3.4; S.tMain = 6.6;
  ev(0.1, "whoosh"); ev(0.5, "pop");
  for (let i = 0; i < 3; i++) ev(S.tCount + i, "beep", i);
  ev(S.tCount + 3 - .05, "boom");

  let t = S.tMain;
  if (style === "first") {
    // the slot machine: one spin per winner (the first 5 get a full animation)
    const pool = (opts.pool && opts.pool.length ? opts.pool : w.map(lab)).filter(Boolean);
    S.spins = [];
    w.forEach((no, i) => {
      if (i >= 5) return;
      const dur = i === 0 ? 5.2 : 3.4, N = i === 0 ? 46 : 30;
      const R = rng(S.seed + i * 977);
      const items = Array.from({ length: N }, () => pool[Math.floor(R() * pool.length)] || "🎁");
      items.push(lab(no));
      const sp = { no, i, t0: t, dur, items, hold: 2.3 };
      S.spins.push(sp);
      // a tick on every name passing in the window (by the same easing as the drawing)
      let last = 0;
      for (let k = 1; k <= 160; k++) {
        const x = k / 160, pos = Math.floor(E.out5(x) * N);
        if (pos > last) { ev(t + x * dur, "tick", pos / N); last = pos; }
      }
      ev(t + dur - 1.1, "roll", 1.05);
      ev(t + dur, "win", i);
      t += dur + sp.hold;
    });
  } else {
    // elimination: el = the order of who's out, then the podium places from the bottom up (w[n-1]..w[1]); w[0] is left
    const el = (r.el || []).slice();
    const podium = w.slice(1).reverse();
    const tiles = [...el, ...w];
    S.tiles = tiles;
    S.elimAt = new Map();
    S.podiumAt = new Map();
    const L = el.length, K = Math.min(5, L), fast = L - K;
    const fastDur = fast ? clamp(fast * 0.16, 1.6, 9) : 0;
    for (let i = 0; i < fast; i++) {
      // speeding up then slowing down - sin gives the feel of a wave
      const x = fast === 1 ? 0 : i / (fast - 1);
      const tt = t + 0.6 + fastDur * (x - Math.sin(x * TAU) * 0.06);
      S.elimAt.set(el[i], tt); ev(tt, "zap", i / Math.max(1, fast));
    }
    let tt = t + 0.6 + fastDur + (fast ? 0.9 : 0.3);
    S.tFinal = tt - 0.7;                           // the move to the "final" layout
    for (let i = fast; i < L; i++) { tt += 1.15; S.elimAt.set(el[i], tt); ev(tt - .35, "heart"); ev(tt, "zap2"); }
    podium.forEach((no, j) => {
      const place = w.length - j, slow = place <= 5;   // low places - fast, the top 5 - slow and dramatic
      tt += slow ? 1.9 : .6; S.elimAt.set(no, tt); S.podiumAt.set(no, { t: tt, place, slow });
      if (slow) ev(tt - .9, "roll", .85);
      ev(tt, "medal", place);
    });
    tt += 1.6;
    ev(tt - 1.3, "roll", 1.25);
    S.tLastWin = tt; ev(tt, "win", 0);
    t = tt + 0.4;
    // how many are still standing when we move to the "final"
    S.finalSet = tiles.filter(no => !S.elimAt.has(no) || S.elimAt.get(no) > S.tFinal + 0.01);
  }
  // ---- the big win + summary
  S.tFinale = t; ev(t + .2, "fanfare");
  S.tOutro = t + 5.2; ev(S.tOutro, "whoosh");
  S.duration = S.tOutro + 5.5;
  S.events.sort((a, b) => a.t - b.t);
  prepParticles(S);
  return S;
}

// ---------------------------------------------------------------------
//  Particles (deterministic - a function of time, so the video and the live view look identical)
// ---------------------------------------------------------------------
function prepParticles(S) {
  const R = rng(S.seed + 31);
  S.sparks = Array.from({ length: 70 }, () => ({ x: R() * W, y: R() * H, s: 2 + R() * 5, v: 20 + R() * 60, ph: R() * TAU, c: R() < .5 ? S.th.c : "#ffffff" }));
  S.bursts = [];
  const add = (t, x, y, n, power) => {
    const B = { t, x, y, p: [] };
    const cols = [S.th.a, S.th.b, S.th.c, "#ffffff", "#ffe066", "#4ef0ff"];
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, sp = power * (0.35 + R() * 0.65);
      B.p.push({ vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - power * .45, s: 10 + R() * 16, r: R() * TAU, vr: (R() - .5) * 12, c: cols[Math.floor(R() * cols.length)], sh: R() < .35 });
    }
    S.bursts.push(B);
  };
  if (S.style === "first") S.spins.forEach(sp => add(sp.t0 + sp.dur, W / 2, 900, sp.i === 0 ? 170 : 90, sp.i === 0 ? 1500 : 1100));
  else { for (const [, p] of S.podiumAt) add(p.t, W / 2, 1000, 60, 900); add(S.tLastWin, W / 2, 960, 190, 1600); }
  add(S.tFinale + .3, W * .25, 1250, 120, 1500);
  add(S.tFinale + .55, W * .75, 1250, 120, 1500);
  add(S.tFinale + 1.4, W / 2, 1150, 140, 1700);
}
function drawBursts(c, S, t) {
  for (const B of S.bursts) {
    const dt = t - B.t;
    if (dt < 0 || dt > 4.5) continue;
    const a = clamp(1 - (dt - 2.6) / 1.9);
    for (const p of B.p) {
      const drag = 1 - Math.exp(-dt * 1.4);
      const x = B.x + p.vx * drag / 1.4, y = B.y + p.vy * drag / 1.4 + 650 * dt * dt * .5;
      if (y > H + 50) continue;
      c.save(); c.translate(x, y); c.rotate(p.r + p.vr * dt); c.globalAlpha = a; c.fillStyle = p.c;
      if (p.sh) { c.beginPath(); c.arc(0, 0, p.s / 2, 0, TAU); c.fill(); }
      else { c.scale(1, Math.cos(dt * 9 + p.r)); c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); }
      c.restore();
    }
  }
}

// ---------------------------------------------------------------------
//  Drawing helpers
// ---------------------------------------------------------------------
function txt(c, s, x, y, { size = 60, font = "Rubik", weight = 600, color = "#fff", align = "center", max = 0, glow = 0, alpha = 1, dir = "rtl" } = {}) {
  s = String(s ?? "");
  c.save();
  c.globalAlpha *= alpha;
  c.direction = dir; c.textAlign = align; c.textBaseline = "middle";
  let sz = size;
  const set = () => { c.font = `${weight} ${sz}px "${font}", "Rubik", sans-serif`; };
  set();
  if (max) while (c.measureText(s).width > max && sz > 14) { sz -= 3; set(); }
  if (glow) { c.shadowColor = typeof glow === "string" ? glow : color; c.shadowBlur = 30; }
  c.fillStyle = color; c.fillText(s, x, y);
  c.restore();
  return sz;
}
function emoji(c, e, x, y, size, alpha = 1) {
  c.save(); c.globalAlpha *= alpha; c.textAlign = "center"; c.textBaseline = "middle";
  c.font = `${size}px ${EMOJI_FONT}`; c.fillText(e, x, y); c.restore();
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function grad(c, x0, y0, x1, y1, a, b) { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }

function background(c, S, t) {
  const th = S.th;
  c.fillStyle = "#0b0714"; c.fillRect(0, 0, W, H);
  const blob = (x, y, r, col, a) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col); g.addColorStop(1, "transparent");
    c.globalAlpha = a; c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
  };
  blob(W * (.8 + .12 * Math.sin(t * .35)), H * (.08 + .05 * Math.cos(t * .3)), 1100, th.a, .75);
  blob(W * (.15 + .1 * Math.cos(t * .28)), H * (.92 + .04 * Math.sin(t * .4)), 1200, th.b, .85);
  blob(W * (.5 + .3 * Math.sin(t * .22)), H * (.5 + .15 * Math.cos(t * .25)), 600, th.c, .18);
  // sparks floating upward
  for (const p of S.sparks) {
    const y = ((p.y - p.v * t) % H + H) % H;
    c.globalAlpha = .25 + .55 * (0.5 + 0.5 * Math.sin(t * 2.4 + p.ph));
    c.fillStyle = p.c; c.beginPath(); c.arc(p.x + Math.sin(t + p.ph) * 14, y, p.s / 2, 0, TAU); c.fill();
  }
  c.globalAlpha = 1;
}
// a small header at the top during the main part
function header(c, S, t, a) {
  if (a <= 0) return;
  emoji(c, S.r.th?.e || "🎁", W / 2, 150, 96, a);
  txt(c, S.r.t, W / 2, 262, { size: 58, font: "Secular One", weight: 400, max: W - 120, alpha: a });
}
function rays(c, x, y, t, a, col) {
  c.save(); c.translate(x, y); c.rotate(t * .25); c.globalAlpha = a;
  for (let i = 0; i < 16; i++) {
    c.rotate(TAU / 16);
    const g = c.createLinearGradient(0, 0, 0, -1300);
    g.addColorStop(0, col); g.addColorStop(1, "transparent");
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(-70, -1300); c.lineTo(70, -1300); c.closePath(); c.fill();
  }
  c.restore();
}
function ring(c, x, y, t0, t, col, maxR = 900, w = 18) {
  const dt = t - t0;
  if (dt < 0 || dt > 1.1) return;
  const x1 = E.out(dt / 1.1);
  c.save(); c.globalAlpha = 1 - x1; c.strokeStyle = col; c.lineWidth = w * (1 - x1) + 2;
  c.beginPath(); c.arc(x, y, 40 + maxR * x1, 0, TAU); c.stroke(); c.restore();
}
function flash(c, t0, t, col = "#fff", d = .45) {
  const dt = t - t0;
  if (dt < 0 || dt > d) return;
  c.save(); c.globalAlpha = (1 - dt / d) * .75; c.fillStyle = col; c.fillRect(0, 0, W, H); c.restore();
}

// ---------------------------------------------------------------------
//  Scenes
// ---------------------------------------------------------------------
function sceneIntro(c, S, t) {
  const a = 1 - seg(t, S.tCount - .4, .4);
  if (a <= 0) return;
  const e1 = E.back(seg(t, .2, .9));
  c.save(); c.globalAlpha = a;
  c.save(); c.translate(W / 2, 640); c.scale(e1, e1); c.rotate(Math.sin(t * 2) * .08);
  emoji(c, S.r.th?.e || "🎁", 0, 0, 300); c.restore();
  const e2 = E.out(seg(t, .7, .8));
  txt(c, S.r.t, W / 2, 900 + (1 - e2) * 60, { size: 96, font: "Secular One", weight: 400, max: W - 100, alpha: e2, glow: S.th.a });
  // prizes
  const pz = S.r.pz.slice(0, 4);
  pz.forEach((p, i) => {
    const e = E.back(seg(t, 1.1 + i * .18, .6));
    if (e <= 0) return;
    const y = 1060 + i * 105, label = `🏆 ${p.n}${p.q > 1 ? `  ×${p.q}` : ""}`;
    c.save(); c.translate(W / 2, y); c.scale(e, e);
    c.font = '600 46px "Rubik"'; const w = Math.min(W - 160, c.measureText(label).width + 90);
    rr(c, -w / 2, -42, w, 84, 42); c.fillStyle = "rgba(0,0,0,.35)"; c.fill();
    c.strokeStyle = "rgba(255,255,255,.25)"; c.lineWidth = 2; c.stroke();
    txt(c, label, 0, 2, { size: 46, max: w - 50 });
    c.restore();
  });
  const e3 = E.out(seg(t, 1.8, .7));
  const n = S.style === "last" ? S.tiles.length : S.r.n;
  txt(c, `${n} משתתפים · ${S.style === "last" ? "האחרון שנשאר זוכה 🏝️" : "הראשון שיוצא זוכה 🥇"}`, W / 2, 1560, { size: 44, weight: 500, color: "rgba(255,255,255,.85)", alpha: e3 });
  c.restore();
}
function sceneCount(c, S, t) {
  const t0 = S.tCount;
  if (t < t0 || t > t0 + 3.3) return;
  const i = Math.floor(t - t0);
  if (i > 2) return;
  const x = (t - t0) - i;
  const sc = lerp(1.9, 1, E.out(Math.min(1, x * 2.2)));
  const a = x < .75 ? 1 : 1 - (x - .75) / .25;
  ring(c, W / 2, H / 2, t0 + i, t, S.th.c, 700, 26);
  c.save(); c.translate(W / 2, H / 2); c.scale(sc, sc);
  txt(c, String(3 - i), 0, 0, { size: 420, font: "Secular One", weight: 400, alpha: a, glow: S.th.a });
  c.restore();
  txt(c, "מתכוננים...", W / 2, H / 2 + 330, { size: 52, weight: 500, alpha: a * .8 });
}

// ---- slot machine
function sceneSpins(c, S, t) {
  if (S.style !== "first" || t < S.tMain - .2 || t > S.tFinale + .4) return;
  const hdr = seg(t, S.tMain - .2, .5) * (1 - seg(t, S.tFinale, .4));
  header(c, S, t, hdr);
  const sp = [...S.spins].reverse().find(s => t >= s.t0) || S.spins[0];
  if (!sp) return;
  const x = seg(t, sp.t0, sp.dur), p = E.out5(x) * (sp.items.length - 1);
  const landed = t >= sp.t0 + sp.dur;
  const bx = 70, by = 760, bw = W - 140, bh = 300;
  const fade = (1 - seg(t, S.tFinale, .35)) * seg(t, S.tMain - .2, .4);
  c.save(); c.globalAlpha = fade;
  // the prize being drawn
  txt(c, S.fp[sp.i] ? `פרס ${sp.i + 1}: ${S.fp[sp.i]}` : "", W / 2, 640, { size: 50, color: S.th.c, max: W - 140 });
  // box
  rr(c, bx, by, bw, bh, 44); c.fillStyle = "rgba(0,0,0,.45)"; c.fill();
  c.save(); rr(c, bx, by, bw, bh, 44); c.clip();
  const speed = landed ? 0 : (1 - x);
  for (let k = Math.floor(p) - 2; k <= Math.floor(p) + 2; k++) {
    if (k < 0 || k >= sp.items.length) continue;
    const dy = (k - p) * bh;
    const a = clamp(1 - Math.abs(dy) / (bh * 1.3));
    // motion blur: a few faded copies when fast
    const copies = speed > .25 ? 3 : 1;
    for (let m = 0; m < copies; m++) {
      txt(c, sp.items[k], W / 2, by + bh / 2 + dy - m * speed * 60, { size: 104, font: "Secular One", weight: 400, max: bw - 80, alpha: a * (m ? .25 : 1) });
    }
  }
  c.restore();
  // frame
  const gl = landed ? 1 - seg(t, sp.t0 + sp.dur, 1.4) * .6 : .5 + .5 * Math.sin(t * 14) * speed;
  c.save(); rr(c, bx, by, bw, bh, 44); c.lineWidth = 8; c.strokeStyle = S.th.c; c.shadowColor = S.th.c; c.shadowBlur = 40 * gl; c.stroke(); c.restore();
  // arrows on the sides
  for (const s of [-1, 1]) {
    c.save(); c.translate(W / 2 + s * (bw / 2 + 2), by + bh / 2); c.scale(-s, 1);
    c.beginPath(); c.moveTo(-34, -30); c.lineTo(10, 0); c.lineTo(-34, 30); c.closePath(); c.fillStyle = S.th.c; c.fill(); c.restore();
  }
  if (landed) {
    const dt = t - (sp.t0 + sp.dur);
    const e = E.elastic(clamp(dt / 1.1));
    c.save(); c.translate(W / 2, 1230); c.scale(e, e);
    txt(c, sp.i === 0 ? "🏆 זוכה!" : `🏅 מקום ${sp.i + 1}`, 0, 0, { size: 92, font: "Secular One", weight: 400, glow: S.th.c });
    c.restore();
    if (S.meNo != null && sp.no === S.meNo) txt(c, "🎉 זה את/ה!!!", W / 2, 1370, { size: 70, color: S.th.c, alpha: clamp(dt * 2), glow: true });
    ring(c, W / 2, by + bh / 2, sp.t0 + sp.dur, t, "#fff", 900, 30);
    flash(c, sp.t0 + sp.dur, t);
  }
  // the list of winners so far
  const done = S.spins.filter(s => t >= s.t0 + s.dur && s !== sp);
  done.forEach((s, j) => {
    const y = 1500 + j * 82;
    txt(c, `${s.i + 1}. ${S.lab(s.no)}  ·  ${S.fp[s.i] || ""}`, W / 2, y, { size: 40, weight: 500, color: "rgba(255,255,255,.8)", max: W - 160 });
  });
  c.restore();
}

// ---- elimination
function tileLayout(n) {
  const aw = 980, ah = 1250, top = 420;
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * aw / ah)));
  const rows = Math.ceil(n / cols);
  const size = Math.min(aw / cols, ah / rows);
  const gx = (W - cols * size) / 2, gy = top + (ah - rows * size) / 2;
  return (i) => ({ x: gx + (cols - 1 - (i % cols)) * size + size / 2, y: gy + Math.floor(i / cols) * size + size / 2, s: size * .88 });
}
function finalLayout(n) {
  // the final: big tiles in the center (with lots of prizes - a dense grid)
  const cols = n <= 3 ? n : n <= 6 ? 3 : Math.ceil(Math.sqrt(n * .8)), rows = Math.ceil(n / cols), gap = n > 12 ? 14 : 34;
  const s = Math.min(n <= 2 ? 380 : 300, (980 - gap * (cols - 1)) / cols, (1150 - gap * (rows - 1)) / rows);
  const tw = cols * s + (cols - 1) * gap, th = rows * s + (rows - 1) * gap;
  return (i) => {
    const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols);
    const rw = inRow * s + (inRow - 1) * gap;
    return { x: (W + rw) / 2 - (i % cols) * (s + gap) - s / 2, y: (H - th) / 2 + 80 + row * (s + gap) + s / 2, s };
  };
}
function sceneElim(c, S, t) {
  if (S.style !== "last" || t < S.tMain - .2 || t > S.tFinale + .6) return;
  const fadeOut = 1 - seg(t, S.tFinale, .5);
  header(c, S, t, seg(t, S.tMain - .2, .5) * fadeOut);
  const tiles = S.tiles, n = tiles.length;
  const L1 = tileLayout(n), L2 = finalLayout(S.finalSet.length);
  const fIdx = new Map(S.finalSet.map((no, i) => [no, i]));
  const toFinal = E.inOut(seg(t, S.tFinal, 1.1));
  const alive = tiles.filter(no => !S.elimAt.has(no) || S.elimAt.get(no) > t).length;
  // counter
  const big = n > 60 ? 0 : 1;
  c.save(); c.globalAlpha = fadeOut;
  txt(c, alive === 1 ? "נשאר אחד! 🏝️" : `נשארו ${alive}`, W / 2, 360, { size: 64, font: "Secular One", weight: 400, color: S.th.c, glow: true });
  const small = n > 200;
  tiles.forEach((no, i) => {
    const et = S.elimAt.get(no);
    let a = 1, sc = 1, shake = 0, red = 0;
    if (et != null) {
      const dt = t - et;
      if (dt > .55) return;
      if (dt > -0.35 && dt < 0) { shake = (dt + .35) / .35; red = shake * .6; }
      if (dt >= 0) { a = 1 - dt / .55; sc = 1 + dt * .9; red = 1; }
    }
    const p1 = L1(i);
    let { x, y, s } = p1;
    if (fIdx.has(no)) { const p2 = L2(fIdx.get(no)); x = lerp(p1.x, p2.x, toFinal); y = lerp(p1.y, p2.y, toFinal); s = lerp(p1.s, p2.s, toFinal); }
    else if (toFinal > 0 && et == null) a *= 1 - toFinal;
    // heartbeat in the final
    if (toFinal >= 1) sc *= 1 + Math.max(0, Math.sin(t * 7.5)) * .035;
    if (shake) { x += Math.sin(t * 90) * 10 * shake; y += Math.cos(t * 77) * 6 * shake; }
    const isMe = S.meNo != null && no === S.meNo;
    c.save(); c.translate(x, y); c.scale(sc, sc); c.globalAlpha = a * fadeOut;
    if (small && toFinal < .5) {   // all as dots - so the finalists aren't revealed early
      c.fillStyle = red ? "#ff4d6d" : isMe ? S.th.c : "rgba(255,255,255,.85)";
      c.beginPath(); c.arc(0, 0, Math.max(2, s / 2.4), 0, TAU); c.fill();
    } else {
      rr(c, -s / 2, -s / 2, s, s, s * .2);
      c.fillStyle = red ? `rgba(255,${Math.round(77 - 40 * red)},${Math.round(109 - 60 * red)},.95)` : grad(c, -s / 2, -s / 2, s / 2, s / 2, S.th.a, S.th.b);
      c.fill();
      c.lineWidth = Math.max(2, s * .04); c.strokeStyle = isMe ? "#fff" : "rgba(255,255,255,.35)"; c.stroke();
      if (s > 34) txt(c, isMe ? "את/ה" : S.lab(no), 0, s * .02, { size: Math.min(s * .3, 74), max: s * .86, weight: 700 });
      if (red && et != null && t >= et) txt(c, "✕", 0, 0, { size: s * .8, color: "rgba(255,255,255,.85)", weight: 700 });
    }
    c.restore();
  });
  // podium places
  for (const [no, p] of S.podiumAt) {
    const dt = t - p.t, life = p.slow ? 1.8 : .6;
    if (dt < 0 || dt > life) continue;
    const e = E.back(clamp(dt / (p.slow ? .5 : .2))), a = 1 - seg(dt, life - .4, .4);
    c.save(); c.translate(W / 2, 1600); c.scale(e, e);
    txt(c, `${p.place === 2 ? "🥈" : p.place === 3 ? "🥉" : "🏅"} מקום ${p.place}: ${S.lab(no)}${S.fp[p.place - 1] ? " · " + S.fp[p.place - 1] : ""}`, 0, 0, { size: 52, max: W - 120, alpha: a, glow: S.th.c });
    c.restore();
  }
  c.restore();
  ring(c, W / 2, H / 2, S.tLastWin, t, "#fff", 1000, 34);
  flash(c, S.tLastWin, t);
}

// ---- the big win
function sceneFinale(c, S, t) {
  const t0 = S.tFinale;
  if (t < t0 || t > S.tOutro + .5) return;
  const a = 1 - seg(t, S.tOutro, .5);
  const winNo = S.w[0];
  rays(c, W / 2, 860, t, .35 * a * E.out(seg(t, t0, .8)), S.th.c);
  // glowing circle
  const e = E.elastic(seg(t, t0, 1.2));
  c.save(); c.globalAlpha = a; c.translate(W / 2, 860); c.scale(e, e);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 330);
  g.addColorStop(0, "#ffe066"); g.addColorStop(.6, "#ff9d00"); g.addColorStop(1, "#ff2e8b");
  c.shadowColor = "#ffcf33"; c.shadowBlur = 90;
  c.beginPath(); c.arc(0, 0, 300, 0, TAU); c.fillStyle = g; c.fill();
  c.shadowBlur = 0;
  emoji(c, "🏆", 0, 10, 300);
  c.restore();
  // a crown that drops in
  const cd = E.out(seg(t, t0 + .5, .6));
  emoji(c, "👑", W / 2, lerp(200, 500, cd) + Math.sin(t * 3) * 8, 150, a * cd);
  const e2 = E.back(seg(t, t0 + .7, .7));
  c.save(); c.translate(W / 2, 1290); c.scale(e2, e2);
  txt(c, S.lab(winNo), 0, 0, { size: 128, font: "Secular One", weight: 400, max: W - 100, alpha: a, glow: "#ffcf33" });
  c.restore();
  txt(c, S.fp[0] ? `זכה/תה ב: ${S.fp[0]}` : "זכה/תה!", W / 2, 1440, { size: 58, color: "#ffe066", alpha: a * seg(t, t0 + 1.1, .5), max: W - 120 });
  if (S.meNo != null && winNo === S.meNo) txt(c, "🎉 זה את/ה!!! 🎉", W / 2, 1560, { size: 72, alpha: a * seg(t, t0 + 1.4, .4), glow: true });
  txt(c, "מזל טוב! 🎉", W / 2, 1680, { size: 64, font: "Secular One", weight: 400, alpha: a * seg(t, t0 + 1.6, .6) });
}
// ---- summary
function sceneOutro(c, S, t) {
  const t0 = S.tOutro;
  if (t < t0) return;
  header(c, S, t, seg(t, t0, .5));
  txt(c, "🏆 הזוכים", W / 2, 440, { size: 84, font: "Secular One", weight: 400, alpha: seg(t, t0 + .1, .5), glow: S.th.a });
  const list = S.w.slice(0, 9);
  list.forEach((no, i) => {
    const e = E.back(seg(t, t0 + .35 + i * .15, .55));
    if (e <= 0) return;
    const y = 590 + i * 125;
    c.save(); c.translate(W / 2, y); c.scale(e, e);
    rr(c, -440, -52, 880, 104, 30); c.fillStyle = i === 0 ? grad(c, -440, 0, 440, 0, "#ffcf33", "#ff7a00") : "rgba(0,0,0,.35)"; c.fill();
    txt(c, `${i + 1}`, 380, 2, { size: 50, font: "Secular One", weight: 400 });
    txt(c, S.lab(no), 330, 2, { size: 50, align: "right", max: 420, weight: 700 });
    txt(c, S.fp[i] || "", -410, 2, { size: 36, align: "left", max: 300, color: i === 0 ? "#2a1400" : S.th.c, weight: 600 });
    c.restore();
  });
  if (S.w.length > 9) txt(c, `ועוד ${S.w.length - 9} זוכים`, W / 2, 590 + 9 * 125, { size: 40, color: "rgba(255,255,255,.7)" });
  txt(c, "reembir.com/b/hagrala · הגרלה", W / 2, H - 110, { size: 34, weight: 400, color: "rgba(255,255,255,.55)", alpha: seg(t, t0 + 1, .6) });
}

// one frame
export function drawFrame(c, S, t) {
  background(c, S, t);
  sceneIntro(c, S, t);
  sceneCount(c, S, t);
  sceneSpins(c, S, t);
  sceneElim(c, S, t);
  sceneFinale(c, S, t);
  sceneOutro(c, S, t);
  drawBursts(c, S, t);
}

// ---------------------------------------------------------------------
//  Sound: synthesized effects
// ---------------------------------------------------------------------
let noiseBuf = null;
function noise(ac) {
  if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function tone(ac, out, at, freq, dur, { type = "sine", vol = .2, to = null, attack = .005 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
  o.connect(g).connect(out); o.start(at); o.stop(at + dur + .05);
}
function hiss(ac, out, at, dur, { vol = .3, f0 = 800, f1 = 4000, q = 1 } = {}) {
  const s = ac.createBufferSource(); s.buffer = noise(ac);
  const f = ac.createBiquadFilter(); f.type = "bandpass"; f.Q.value = q;
  f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur);
  const g = ac.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + dur * .3); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
  s.connect(f).connect(g).connect(out); s.start(at, Math.random()); s.stop(at + dur + .05);
}
const SFX = {
  whoosh: (ac, o, at) => hiss(ac, o, at, .6, { vol: .35, f0: 300, f1: 3000 }),
  pop: (ac, o, at) => tone(ac, o, at, 520, .18, { type: "triangle", vol: .3, to: 1040 }),
  beep: (ac, o, at, i) => tone(ac, o, at, 660, .25, { type: "square", vol: .12 }),
  boom: (ac, o, at) => { tone(ac, o, at, 120, .7, { vol: .55, to: 40 }); hiss(ac, o, at, .5, { vol: .25, f0: 2000, f1: 200 }); },
  tick: (ac, o, at, x) => tone(ac, o, at, 1400 - x * 500, .04, { type: "square", vol: .07 }),
  roll: (ac, o, at, d) => { for (let k = 0; k < d / .045; k++) { const x = k / (d / .045); hiss(ac, o, at + k * .045, .05, { vol: .08 + .25 * x, f0: 1500, f1: 900, q: .7 }); } },
  win: (ac, o, at, i) => { SFX.fanfareShort(ac, o, at); hiss(ac, o, at, .9, { vol: .25, f0: 6000, f1: 1500 }); },
  fanfareShort: (ac, o, at) => [523, 659, 784, 1047].forEach((f, k) => tone(ac, o, at + k * .09, f, .5, { type: "triangle", vol: .22 })),
  fanfare: (ac, o, at) => {
    [523, 659, 784, 1047, 784, 1047].forEach((f, k) => tone(ac, o, at + k * .13, f, .45, { type: "triangle", vol: .22 }));
    [523, 659, 784, 1047].forEach(f => tone(ac, o, at + .85, f, 1.6, { type: "sawtooth", vol: .06 }));
    [523, 659, 784].forEach(f => tone(ac, o, at + .85, f * 2, 1.6, { type: "triangle", vol: .1 }));
  },
  zap: (ac, o, at, x) => tone(ac, o, at, 700 - (x || 0) * 200, .12, { type: "sawtooth", vol: .07, to: 160 }),
  zap2: (ac, o, at) => { tone(ac, o, at, 520, .35, { type: "sawtooth", vol: .14, to: 90 }); hiss(ac, o, at, .25, { vol: .15, f0: 3000, f1: 500 }); },
  heart: (ac, o, at) => { tone(ac, o, at, 70, .18, { vol: .5, to: 45 }); tone(ac, o, at + .2, 65, .18, { vol: .4, to: 40 }); },
  medal: (ac, o, at) => { [784, 988, 1175].forEach((f, k) => tone(ac, o, at + k * .08, f, .4, { type: "triangle", vol: .2 })); }
};
// schedule all the events from a given point in time (t0 = audio time that corresponds to t=from in the show)
function scheduleAudio(ac, out, S, t0, from = 0) {
  for (const e of S.events) if (e.t >= from) SFX[e.type]?.(ac, out, t0 + e.t - from, e.x);
}
async function fontsReady() {
  await Promise.all(['400 60px "Secular One"', '600 40px "Rubik"', '700 40px "Rubik"', '500 40px "Rubik"'].map(f => document.fonts.load(f, "אבג").catch(() => {})));
}

// ---------------------------------------------------------------------
//  Live playback on screen. Returns { done (Promise), setSound(on), stop() }
// ---------------------------------------------------------------------
export function playShow(canvas, S, { sound = false, scale = .5, from = 0 } = {}) {
  canvas.width = W * scale; canvas.height = H * scale;
  const c = canvas.getContext("2d");
  let ac = null, gain = null, stopped = false, start = null, resolve;
  const done = new Promise(r => resolve = r);
  const now = () => (performance.now() - start) / 1000 + from;
  const setSound = on => {
    if (on && !ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        gain = ac.createGain(); gain.connect(ac.destination);
        scheduleAudio(ac, gain, S, ac.currentTime + .05, start == null ? from : now());
      } catch { ac = null; }
    } else if (!on && ac) { ac.close().catch(() => {}); ac = null; }
  };
  fontsReady().then(() => {
    start = performance.now();
    if (sound) setSound(true);
    const frame = () => {
      if (stopped) return;
      const t = now();
      c.setTransform(scale, 0, 0, scale, 0, 0);
      drawFrame(c, S, Math.min(t, S.duration));
      if (t < S.duration) requestAnimationFrame(frame);
      else { if (ac) setTimeout(() => ac?.close().catch(() => {}), 1500); resolve(); }
    };
    requestAnimationFrame(frame);
  });
  return { done, setSound, stop() { stopped = true; ac?.close().catch(() => {}); resolve(); }, time: () => start == null ? 0 : now() };
}

// ---------------------------------------------------------------------
//  Video export: plays the show onto a canvas while recording it (with the sound)
//  onProgress(0..1). Returns { blob, ext, type }
// ---------------------------------------------------------------------
export function videoSupported() {
  return !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
}
function pickMime() {
  const list = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4",
    "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return list.find(m => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } }) || "";
}
export async function recordShow(S, { canvas, onProgress = () => {}, signal } = {}) {
  await fontsReady();
  const cv = canvas || document.createElement("canvas");
  cv.width = W; cv.height = H;
  const c = cv.getContext("2d");
  drawFrame(c, S, 0);
  const stream = cv.captureStream(30);
  let ac = null;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") await ac.resume();
    const dest = ac.createMediaStreamDestination();
    const tr = dest.stream.getAudioTracks()[0];
    if (tr) { stream.addTrack(tr); S._audio = { ac, dest }; }
  } catch { ac = null; }
  const mime = pickMime();
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 160_000 });
  const chunks = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => rec.onstop = r);
  rec.start(500);
  const t0 = performance.now();
  if (ac) scheduleAudio(ac, S._audio.dest, S, ac.currentTime + .02, 0);
  await new Promise(res => {
    const frame = () => {
      if (signal?.aborted) return res();
      const t = (performance.now() - t0) / 1000;
      drawFrame(c, S, Math.min(t, S.duration));
      onProgress(Math.min(1, t / S.duration));
      if (t < S.duration + .3) requestAnimationFrame(frame); else res();
    };
    requestAnimationFrame(frame);
  });
  rec.stop();
  await stopped;
  stream.getTracks().forEach(t => t.stop());
  ac?.close().catch(() => {});
  if (signal?.aborted) return null;
  const type = (mime || chunks[0]?.type || "video/webm").split(";")[0];
  return { blob: new Blob(chunks, { type }), ext: type.includes("mp4") ? "mp4" : "webm", type };
}

// ---------------------------------------------------------------------
//  Ranking by tickets (random, weighted): the whole order. The first = place 1
// ---------------------------------------------------------------------
export function weightedOrder(list, weight, randInt) {
  const left = list.slice(), out = [];
  let tot = left.reduce((a, e) => a + weight(e), 0);
  while (left.length) {
    let k = randInt(tot), i = 0;
    for (; i < left.length; i++) { k -= weight(left[i]); if (k < 0) break; }
    i = Math.min(i, left.length - 1);
    tot -= weight(left[i]);
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}
