// =====================================================================
//  גיאומטריה וראייה ממוחשבת למסך הענק (בלי ספריות, רץ גם ב-Node לבדיקות)
//
//  מיקום של טלפון על הקיר (L):  { x, y, s, th }
//     נקודה בטלפון (px,py) בפיקסלים של הדפדפן  ->  נקודה בקיר (מ"מ בערך):
//     wall = (x,y) + s * R(th) * (px,py)
//  s = כמה מ"מ שווה פיקסל אחד בטלפון הזה (כל טלפון שונה!), th = סיבוב.
// =====================================================================

export const MM = 0.17;   // הערכה גסה לפני כיול: פיקסל דפדפן בטלפון ≈ 0.17 מ"מ

// ---------- טרנספורמציות של טלפון ----------
export function toWall(L, px, py) {
  const c = Math.cos(L.th || 0) * L.s, s = Math.sin(L.th || 0) * L.s;
  return [L.x + c * px - s * py, L.y + s * px + c * py];
}
export function toPhone(L, wx, wy) {
  const c = Math.cos(L.th || 0) / L.s, s = Math.sin(L.th || 0) / L.s;
  const dx = wx - L.x, dy = wy - L.y;
  return [c * dx + s * dy, -s * dx + c * dy];
}
export function corners(L, w, h) { return [[0, 0], [w, 0], [w, h], [0, h]].map(([a, b]) => toWall(L, a, b)); }
/** CSS matrix שממפה קואורדינטות קיר -> פיקסלים בטלפון */
export function cssMatrix(L) {
  const c = Math.cos(L.th || 0) / L.s, s = Math.sin(L.th || 0) / L.s;
  const e = -(c * L.x + s * L.y), f = -(-s * L.x + c * L.y);
  return `matrix(${c},${-s},${s},${c},${e},${f})`;
}
export function bbox(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
/** סיבוב כל הקיר (כל הטלפונים) בזווית a סביב הראשית */
export function rotateLayout(L, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return { ...L, x: c * L.x - s * L.y, y: s * L.x + c * L.y, th: norm((L.th || 0) + a) };
}
export const norm = a => { a %= 2 * Math.PI; if (a > Math.PI) a -= 2 * Math.PI; if (a <= -Math.PI) a += 2 * Math.PI; return a; };

// ---------- אלגברה קטנה ----------
function solve(A, b) {           // אלימינציית גאוס עם pivoting
  const n = b.length;
  A = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
  }
  return A.map((r, i) => r[n] / r[i]);
}
function normT(pts) {             // נרמול הרטלי
  let mx = 0, my = 0; for (const [x, y] of pts) { mx += x; my += y; } mx /= pts.length; my /= pts.length;
  let d = 0; for (const [x, y] of pts) d += Math.hypot(x - mx, y - my); d = d / pts.length || 1;
  const k = Math.SQRT2 / d;
  return { f: ([x, y]) => [(x - mx) * k, (y - my) * k], inv: [k, mx, my] };
}
/** הומוגרפיה src -> dst (לפחות 4 זוגות). מחזיר מערך 9 */
export function homography(src, dst) {
  const ns = normT(src), nd = normT(dst);
  const S = src.map(ns.f), D = dst.map(nd.f);
  const AtA = Array.from({ length: 8 }, () => new Array(8).fill(0)), Atb = new Array(8).fill(0);
  const add = (row, v) => { for (let i = 0; i < 8; i++) { Atb[i] += row[i] * v; for (let j = 0; j < 8; j++) AtA[i][j] += row[i] * row[j]; } };
  for (let i = 0; i < S.length; i++) {
    const [x, y] = S[i], [u, v] = D[i];
    add([x, y, 1, 0, 0, 0, -u * x, -u * y], u);
    add([0, 0, 0, x, y, 1, -v * x, -v * y], v);
  }
  const h = solve(AtA, Atb);
  if (!h) return null;
  const Hn = [...h, 1];
  // ביטול הנרמול: H = Td^-1 * Hn * Ts
  const [ks, sx, sy] = ns.inv, [kd, dx, dy] = nd.inv;
  const Ts = [ks, 0, -ks * sx, 0, ks, -ks * sy, 0, 0, 1];
  const Tdi = [1 / kd, 0, dx, 0, 1 / kd, dy, 0, 0, 1];
  const H = mul3(Tdi, mul3(Hn, Ts));
  return H.map(v => v / H[8]);
}
function mul3(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
}
export function applyH(H, [x, y]) { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; }

/** התאמת דמיון (הזזה+סיבוב+קנה מידה) src -> dst בשיטת הריבועים הפחותים. מחזיר L */
export function fitSim(src, dst) {
  const n = src.length;
  let mx = 0, my = 0, ux = 0, uy = 0;
  for (let i = 0; i < n; i++) { mx += src[i][0]; my += src[i][1]; ux += dst[i][0]; uy += dst[i][1]; }
  mx /= n; my /= n; ux /= n; uy /= n;
  let a = 0, b = 0, q = 0;
  for (let i = 0; i < n; i++) {
    const px = src[i][0] - mx, py = src[i][1] - my, qx = dst[i][0] - ux, qy = dst[i][1] - uy;
    a += px * qx + py * qy; b += px * qy - py * qx; q += px * px + py * py;
  }
  const sc = a / q, sn = b / q;
  const s = Math.hypot(sc, sn), th = Math.atan2(sn, sc);
  return { x: ux - (sc * mx - sn * my), y: uy - (sn * mx + sc * my), s, th };
}
export function rms(L, src, dst) {
  let e = 0; for (let i = 0; i < src.length; i++) { const [x, y] = toWall(L, ...src[i]); e += (x - dst[i][0]) ** 2 + (y - dst[i][1]) ** 2; }
  return Math.sqrt(e / src.length);
}

// ---------- זיהוי מסך מואר בתמונת מצלמה ----------
/**
 * diff: Float32Array (בהירות בתמונה פחות תמונת בסיס), w,h: מידות.
 * מחזיר { quad: [4 נקודות בסדר עם כיוון השעון], mask: Uint8Array, area } או null
 */
export function findScreen(diff, w, h, within = null) {
  // סף: בערך חצי מהבהירות של המסך המואר
  const vals = [];
  const step = Math.max(1, Math.floor(diff.length / 60000));
  for (let i = 0; i < diff.length; i += step) if (!within || within[i]) vals.push(diff[i]);
  vals.sort((a, b) => a - b);
  const hi = vals[Math.floor(vals.length * 0.997)] || 0;
  const lo = vals[Math.floor(vals.length * 0.5)] || 0;
  if (hi - lo < 14) return null;
  const thr = lo + (hi - lo) * 0.45;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) if (diff[i] > thr && (!within || within[i])) mask[i] = 1;
  // הרכיב המחובר הגדול ביותר
  const lab = new Int32Array(w * h);
  const stack = new Int32Array(w * h);
  let best = 0, bestN = 0, cur = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || lab[i]) continue;
    cur++; let n = 0, sp = 0; stack[sp++] = i; lab[i] = cur;
    while (sp) {
      const p = stack[--sp]; n++;
      const x = p % w, y = (p / w) | 0;
      if (x > 0 && mask[p - 1] && !lab[p - 1]) { lab[p - 1] = cur; stack[sp++] = p - 1; }
      if (x < w - 1 && mask[p + 1] && !lab[p + 1]) { lab[p + 1] = cur; stack[sp++] = p + 1; }
      if (y > 0 && mask[p - w] && !lab[p - w]) { lab[p - w] = cur; stack[sp++] = p - w; }
      if (y < h - 1 && mask[p + w] && !lab[p + w]) { lab[p + w] = cur; stack[sp++] = p + w; }
    }
    if (n > bestN) { bestN = n; best = cur; }
  }
  if (bestN < 150) return null;
  // מילוי חורים קטנים (שקע מצלמה, השתקפות)
  const blob = new Uint8Array(w * h);
  for (let i = 0; i < blob.length; i++) if (lab[i] === best) blob[i] = 1;
  // נקודות שפה
  const edge = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    if (blob[p] && (!blob[p - 1] || !blob[p + 1] || !blob[p - w] || !blob[p + w])) edge.push([x + 0.5, y + 0.5]);
  }
  const hull = convexHull(edge);
  if (hull.length < 4) return null;
  let quad = hullQuad(hull);
  quad = refineQuad(quad, edge);
  if (!quad) return null;
  if (area(quad) < 0) quad.reverse();
  return { quad, mask: blob, area: bestN };
}

export function area(q) { let a = 0; for (let i = 0; i < q.length; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % q.length]; a += x1 * y2 - x2 * y1; } return a / 2; }

function convexHull(pts) {
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop(); lower.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop(); upper.push(p); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
/** המרובע בעל השטח הגדול ביותר שקודקודיו על הקמור (בקירוב טוב: אלכסון ארוך + שתי נקודות רחוקות) */
function hullQuad(H) {
  const n = H.length;
  let bi = 0, bj = 1, bd = -1;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = (H[i][0] - H[j][0]) ** 2 + (H[i][1] - H[j][1]) ** 2; if (d > bd) { bd = d; bi = i; bj = j; } }
  const far = (a, b, from, to) => {
    let k = -1, m = -1;
    for (let t = (from + 1) % n; t !== to; t = (t + 1) % n) {
      const d = Math.abs((H[b][0] - H[a][0]) * (H[t][1] - H[a][1]) - (H[b][1] - H[a][1]) * (H[t][0] - H[a][0]));
      if (d > m) { m = d; k = t; }
    }
    return k;
  };
  const k1 = far(bi, bj, bi, bj), k2 = far(bi, bj, bj, bi);
  if (k1 < 0 || k2 < 0) return null;
  // שיפור מקומי: כל קודקוד זז על הקמור כל עוד השטח גדל
  let idx = [bi, k1, bj, k2];
  const ar = id => Math.abs(area(id.map(i => H[i])));
  for (let it = 0; it < 4 * n && it < 400; it++) {
    let improved = false;
    for (let q = 0; q < 4; q++) for (const d of [1, -1]) {
      const t = idx.slice(); t[q] = (t[q] + d + n) % n;
      if (new Set(t).size === 4 && ar(t) > ar(idx) + 1e-9) { idx = t; improved = true; }
    }
    if (!improved) break;
  }
  return idx.map(i => H[i]);
}
/** כל צלע: התאמת קו לנקודות השפה שבאמצע הצלע (בלי הפינות המעוגלות), ואז חיתוך קווים */
function refineQuad(q, edge) {
  if (!q) return null;
  let cx = 0, cy = 0; for (const [x, y] of q) { cx += x; cy += y; } cx /= 4; cy /= 4;
  const lines = [];
  const lens = [0, 1, 2, 3].map(i => Math.hypot(q[(i + 1) % 4][0] - q[i][0], q[(i + 1) % 4][1] - q[i][1]));
  const minLen = Math.min(...lens);
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = lens[i];
    if (len < 4) return null;
    const ux = dx / len, uy = dy / len;
    // נקודות באמצע הצלע (בלי הפינות המעוגלות)
    const mid = edge.filter(p => { const t = ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / len; return t > 0.15 && t < 0.85; });
    // התחלה מהקו הגס, ואז סבבים עם סובלנות שהולכת וקטנה (הפינות הגסות יכולות להיות רחוקות מהשפה האמיתית)
    let L = { nx: uy, ny: -ux, c: uy * a[0] - ux * a[1] };
    for (const tol of [Math.max(4, minLen * 0.15), Math.max(3, minLen * 0.05), 2, 1.2]) {
      const pts = mid.filter(p => Math.abs(L.nx * p[0] + L.ny * p[1] - L.c) < tol);
      if (pts.length < 6) break;
      L = fitLine(pts);
    }
    // השפה נמדדת חצי פיקסל בתוך המסך - מזיזים החוצה
    const side = L.nx * cx + L.ny * cy - L.c;
    L.c += side > 0 ? -0.5 : 0.5;
    lines.push(L);
  }
  const out = [];
  for (let i = 0; i < 4; i++) {
    const A = lines[(i + 3) % 4], B = lines[i];
    const det = A.nx * B.ny - A.ny * B.nx;
    if (Math.abs(det) < 1e-6) return null;
    out.push([(A.c * B.ny - A.ny * B.c) / det, (A.nx * B.c - A.c * B.nx) / det]);
  }
  return out;
}
function fitLine(pts) {
  if (pts.length < 2) return null;
  let mx = 0, my = 0; for (const [x, y] of pts) { mx += x; my += y; } mx /= pts.length; my /= pts.length;
  let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of pts) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);           // כיוון הקו
  const nx = -Math.sin(ang), ny = Math.cos(ang);
  return { nx, ny, c: nx * mx + ny * my };
}

/**
 * מסדר את ארבע הפינות כך שהראשונה היא הפינה השמאלית-עליונה של הטלפון,
 * לפי מרכז הכובד של סימון הפינה (מלבן בהיר בחלק השמאלי-עליון: 0..cw רוחב, 0..ch גובה).
 */
export function orderByMarker(quad, marker, W, H, cw = 0.5, ch = 0.3) {
  let best = null, bd = Infinity;
  for (let k = 0; k < 4; k++) {
    const q = [0, 1, 2, 3].map(i => quad[(k + i) % 4]);
    const Hm = homography([[0, 0], [W, 0], [W, H], [0, H]], q);
    if (!Hm) continue;
    const [x, y] = applyH(Hm, [W * cw / 2, H * ch / 2]);
    const d = Math.hypot(x - marker[0], y - marker[1]);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

/**
 * פתרון משותף לכל הטלפונים: הומוגרפיה אחת מתמונת המצלמה למישור הקיר (מתקנת זווית צילום),
 * וקנה מידה+סיבוב+מיקום לכל טלפון. obs: [{ id, w, h, img: [4 פינות בסדר TL,TR,BR,BL] }]
 */
export function solveWall(obs) {
  if (!obs.length) return null;
  const rect = o => [[0, 0], [o.w, 0], [o.w, o.h], [0, o.h]];
  // הטלפון הגדול בתמונה הוא הייחוס
  const ref = obs.reduce((a, b) => (Math.abs(area(b.img)) > Math.abs(area(a.img)) ? b : a));
  const refL = { x: 0, y: 0, s: MM, th: 0 };
  let H = homography(ref.img, rect(ref).map(p => toWall(refL, ...p)));
  if (!H) return null;
  let Ls = {};
  for (let it = 0; it < 25; it++) {
    for (const o of obs) Ls[o.id] = o === ref ? refL : fitSim(rect(o), o.img.map(p => applyH(H, p)));
    if (obs.length === 1) break;
    const src = [], dst = [];
    for (const o of obs) { const r = rect(o); for (let i = 0; i < 4; i++) { src.push(o.img[i]); dst.push(toWall(Ls[o.id], ...r[i])); } }
    const H2 = homography(src, dst);
    if (!H2) break;
    H = H2;
  }
  const err = {};
  for (const o of obs) err[o.id] = rms(Ls[o.id], rect(o), o.img.map(p => applyH(H, p)));
  return { H, L: Ls, err };
}

/**
 * מיישר את הקיר: הצירים לאורך הטלפונים, "למעלה" = למעלה בתמונת המצלמה, ומתחיל מ-0,0.
 * up: וקטור "למעלה" במישור הקיר (למשל מההומוגרפיה).
 */
export function alignWall(Ls, dims, up = [0, -1]) {
  const ids = Object.keys(Ls);
  // ממוצע זוויות מודולו 90°
  let sx = 0, sy = 0; for (const id of ids) { sx += Math.cos(4 * Ls[id].th); sy += Math.sin(4 * Ls[id].th); }
  const alpha = Math.atan2(sy, sx) / 4;
  let rot = -alpha;
  // בוחרים את הסיבוב (בקפיצות של 90°) שבו "למעלה" מצביע ל- -y
  const upA = Math.atan2(up[1], up[0]);
  let best = 0, bd = Infinity;
  for (let k = 0; k < 4; k++) { const a = norm(upA + rot + k * Math.PI / 2); const d = Math.abs(norm(a + Math.PI / 2)); if (d < bd) { bd = d; best = k; } }
  rot += best * Math.PI / 2;
  const out = {};
  for (const id of ids) out[id] = rotateLayout(Ls[id], rot);
  return normalizeOrigin(out, dims);
}
export function normalizeOrigin(Ls, dims) {
  const pts = [];
  for (const id in Ls) pts.push(...corners(Ls[id], dims[id].w, dims[id].h));
  const b = bbox(pts);
  const out = {};
  for (const id in Ls) out[id] = { ...Ls[id], x: Ls[id].x - b.x, y: Ls[id].y - b.y };
  return out;
}

/**
 * מסגרת התמונה: המלבן הגדול ביותר שכולו מכוסה במסכים (רווחים קטנים בין טלפונים - המסגרות - נחשבים מכוסים).
 * mode "exact": בדיוק ביחס aspect (התמונה לא נמתחת ולא נחתכת; מה שמחוץ למלבן - שחור).
 * mode "fill":  המלבן בשטח הגדול ביותר (התמונה ממלאת אותו, ושוליה נחתכים).
 */
export function computeFrame(Ls, dims, { mode = "exact", aspect = 16 / 9, gap = 14 } = {}) {
  const ids = Object.keys(Ls);
  if (!ids.length) return null;
  const pts = []; for (const id of ids) pts.push(...corners(Ls[id], dims[id].w, dims[id].h));
  const b = bbox(pts);
  const cell = Math.max(0.5, Math.max(b.w, b.h) / 500);
  const W = Math.ceil(b.w / cell) + 1, Hh = Math.ceil(b.h / cell) + 1;
  let g = new Uint8Array(W * Hh);
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const wx = b.x + (i + 0.5) * cell, wy = b.y + (j + 0.5) * cell;
    for (const id of ids) { const [px, py] = toPhone(Ls[id], wx, wy); if (px >= 0 && py >= 0 && px <= dims[id].w && py <= dims[id].h) { g[j * W + i] = 1; break; } }
  }
  // סגירה מורפולוגית: ממלאת את הרווחים בין טלפונים צמודים
  const r = Math.round(gap / 2 / cell);
  if (r > 0) g = erode(dilate(g, W, Hh, r), W, Hh, r, g);
  // סכומים מצטברים
  const S = new Int32Array((W + 1) * (Hh + 1));
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) S[(j + 1) * (W + 1) + i + 1] = g[j * W + i] + S[j * (W + 1) + i + 1] + S[(j + 1) * (W + 1) + i] - S[j * (W + 1) + i];
  const full = (i, j, w, h) => S[(j + h) * (W + 1) + i + w] - S[j * (W + 1) + i + w] - S[(j + h) * (W + 1) + i] + S[j * (W + 1) + i] === w * h;
  const cxc = W / 2, cyc = Hh / 2;
  const place = (w, h) => {
    let best = null, bd = Infinity;
    for (let j = 0; j + h <= Hh; j++) for (let i = 0; i + w <= W; i++) {
      if (!full(i, j, w, h)) continue;
      const d = (i + w / 2 - cxc) ** 2 + (j + h / 2 - cyc) ** 2;
      if (d < bd) { bd = d; best = [i, j]; }
    }
    return best;
  };
  let res = null;
  if (mode === "fill") {
    // המלבן בשטח הגדול ביותר (שיטת ההיסטוגרמה)
    const hgt = new Int32Array(W); let bestA = 0;
    for (let j = 0; j < Hh; j++) {
      for (let i = 0; i < W; i++) hgt[i] = g[j * W + i] ? hgt[i] + 1 : 0;
      const st = [];
      for (let i = 0; i <= W; i++) {
        const hh = i < W ? hgt[i] : 0;
        while (st.length && hgt[st.at(-1)] >= hh) {
          const top = st.pop(), height = hgt[top], left = st.length ? st.at(-1) + 1 : 0, wdt = i - left;
          if (height * wdt > bestA) { bestA = height * wdt; res = [left, j - height + 1, wdt, height]; }
        }
        st.push(i);
      }
    }
  } else {
    // חיפוש בינארי על הרוחב, הגובה לפי היחס
    let lo = 1, hi = W, found = null;
    while (lo <= hi) {
      const w = (lo + hi) >> 1, h = Math.max(1, Math.floor(w / aspect));
      const p = h <= Hh ? place(w, h) : null;
      if (p) { found = [p[0], p[1], w, h]; lo = w + 1; } else hi = w - 1;
    }
    res = found;
  }
  if (!res) return null;
  let [i, j, w, h] = res;
  let fx = b.x + i * cell, fy = b.y + j * cell, fw = w * cell, fh = h * cell;
  if (mode !== "fill") { const nh = fw / aspect; fy += (fh - nh) / 2; fh = nh; }
  return { x: fx, y: fy, w: fw, h: fh, mode };
}
function dilate(g, W, H, r) {
  const t = new Uint8Array(W * H), o = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) { let last = -1e9; for (let i = 0; i < W; i++) { if (g[j * W + i]) last = i; if (i - last <= r) t[j * W + i] = 1; } last = 1e9; for (let i = W - 1; i >= 0; i--) { if (g[j * W + i]) last = i; if (last - i <= r) t[j * W + i] = 1; } }
  for (let i = 0; i < W; i++) { let last = -1e9; for (let j = 0; j < H; j++) { if (t[j * W + i]) last = j; if (j - last <= r) o[j * W + i] = 1; } last = 1e9; for (let j = H - 1; j >= 0; j--) { if (t[j * W + i]) last = j; if (last - j <= r) o[j * W + i] = 1; } }
  return o;
}
function erode(g, W, H, r, orig) {
  const inv = new Uint8Array(W * H); for (let i = 0; i < inv.length; i++) inv[i] = g[i] ? 0 : 1;
  // מחוץ לגבולות נחשב "ריק" כדי לא להרחיב את הקיר החוצה
  const d = dilateEdge(inv, W, H, r);
  const o = new Uint8Array(W * H);
  for (let i = 0; i < o.length; i++) o[i] = (d[i] ? 0 : 1) | orig[i];
  return o;
}
function dilateEdge(g, W, H, r) {
  const pad = new Uint8Array((W + 2) * (H + 2)).fill(1);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) pad[(j + 1) * (W + 2) + i + 1] = g[j * W + i];
  const d = dilate(pad, W + 2, H + 2, r);
  const o = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) o[j * W + i] = d[(j + 1) * (W + 2) + i + 1];
  return o;
}

// ---------- מחוות מגע (כיוון ידני) ----------
/**
 * הזזה/צביטה/סיבוב: הנקודה בקיר שמתחת לכל אצבע נשארת מתחת לאצבע.
 * before/after: מערך של 1-2 נקודות בטלפון (px). מחזיר L חדש.
 */
export function gesture(L, before, after) {
  const A = before.map(p => toWall(L, ...p));
  if (before.length === 1) {
    const c = Math.cos(L.th) * L.s, s = Math.sin(L.th) * L.s;
    const [qx, qy] = after[0];
    return { ...L, x: A[0][0] - (c * qx - s * qy), y: A[0][1] - (s * qx + c * qy) };
  }
  const [q1, q2] = after;
  const dqx = q2[0] - q1[0], dqy = q2[1] - q1[1], dax = A[1][0] - A[0][0], day = A[1][1] - A[0][1];
  const den = dqx * dqx + dqy * dqy;
  if (den < 1) return L;
  // z = (A2-A1)/(q2-q1) כמספרים מרוכבים
  const zr = (dax * dqx + day * dqy) / den, zi = (day * dqx - dax * dqy) / den;
  const s = Math.hypot(zr, zi), th = Math.atan2(zi, zr);
  if (s < L.s * 0.5 || s > L.s * 2) return L;
  return { ...L, s, th, x: A[0][0] - (zr * q1[0] - zi * q1[1]), y: A[0][1] - (zi * q1[0] + zr * q1[1]) };
}
