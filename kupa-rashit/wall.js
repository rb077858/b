// =====================================================================
//  "מסך ענק": כמה טלפונים שמונחים זה ליד זה מציגים יחד תמונה אחת גדולה.
//
//  • כל טלפון נכנס לקישור (#wall=...) ומצטרף לחדר הצפייה המשותפת כ"מסך".
//  • המכשיר השולט (מי שיצר) מסדר את הטלפונים, מכייל - במצלמה (מדויק מאוד) או במגע - ובוחר מסגרת.
//  • כל טלפון יודע בדיוק איפה הוא על הקיר (מיקום, סיבוב, וכמה מ"מ שווה פיקסל אצלו),
//    ומציג רק את החלק שלו מהתמונה. טלפון רחב יותר לא מותח את התמונה - הוא פשוט מציג פחות/שחור.
//  • כל הטלפונים מסונכרנים לאותו פריים דרך ציר הזמן של החדר (room.js) והשעון המשותף (clock.js).
// =====================================================================
import { clock } from "./clock.js?v=20261129a";
import * as G from "./wallgeo.js?v=20261129f";
import { myName, setMyName } from "./room.js?v=20261129a";

const COLORS = ["#ff4d6d", "#3fa9f5", "#35d07f", "#ffb020", "#a66cff", "#ff7a3d", "#2dd4bf", "#f472b6", "#60a5fa", "#facc15", "#4ade80", "#fb7185"];
const SLOT = 700;          // משך כל הבהוב בסריקה (אלפיות שנייה)
const QR_URL = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const deg = a => Math.round(a * 180 / Math.PI * 10) / 10;

function injectCss() {
  if (document.getElementById("wl-css")) return;
  const st = document.createElement("style");
  st.id = "wl-css";
  st.textContent = `
  /* ---------- טלפון שהוא חלק מהמסך ---------- */
  .wl{position:fixed;inset:0;z-index:60;background:#000;color:#fff;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;font-family:var(--font,system-ui,sans-serif);direction:rtl}
  .wl .hide{display:none!important}
  .wl-world{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0;display:none}
  .wl.ph-align .wl-world,.wl.ph-test .wl-world,.wl.ph-play .wl-world{display:block}
  .wl-pat{position:absolute;overflow:visible;display:none}
  .wl.ph-align .wl-pat{display:block}
  .wl-frame{position:absolute;overflow:hidden}
  .wl-player{position:absolute;inset:0;display:none}
  .wl.ph-play .wl-player{display:block}
  .wl-idle{position:absolute;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:radial-gradient(120% 120% at 70% 0%,var(--bg2,#1a2a44),var(--bg,#0f1724) 70%);color:var(--text,#fff)}
  .wl.ph-play.idle .wl-idle{display:flex}
  .wl.ph-play.idle .wl-player{display:none}
  .wl-idle .t{font-weight:800;line-height:1.15;max-width:92%}
  .wl-idle .s{opacity:.75;margin-top:.35em;white-space:pre-line;max-width:92%;line-height:1.35}
  .wl-idle .c{font-weight:800;color:var(--accent,#3fa9f5);font-variant-numeric:tabular-nums;margin-top:.15em;line-height:1;direction:ltr;letter-spacing:.02em}
  .wl-bar,.wl-clock{position:absolute;display:none}
  .wl.ph-test .wl-bar,.wl.ph-test .wl-clock{display:block}
  .wl-bar{top:0;background:#fff}
  .wl-clock{font-weight:800;font-variant-numeric:tabular-nums;color:#fff;white-space:nowrap;direction:ltr}
  .wl-flash,.wl-mark{position:absolute;left:0;top:0;width:100%;height:100%;background:#fff;display:none}
  .wl-mark{width:50%;height:30%}
  .wl-ui{position:absolute;inset:0;display:none;align-items:center;justify-content:center;padding:20px;transition:background .3s}
  .wl.ph-setup .wl-ui,.wl.nolayout:not(.ph-scan) .wl-ui{display:flex}
  .wl.nolayout .wl-world{display:none!important}
  .wl-card{text-align:center;max-width:420px;width:100%}
  .wl-num{font-size:min(38vw,38vh);font-weight:900;line-height:1;text-shadow:0 6px 30px #0006}
  .wl-name{display:inline-block;margin-top:6px;font-size:clamp(20px,6vw,34px);font-weight:800;background:#0003;border:0;color:#fff;border-radius:12px;padding:6px 14px;text-align:center;width:auto;max-width:100%;font-family:inherit}
  .wl-st{margin-top:14px;font-size:17px;font-weight:600}
  .wl-tip{margin-top:10px;font-size:15px;opacity:.9;line-height:1.5}
  .wl-go{margin-top:16px;background:#fff;color:#111;border:0;border-radius:999px;padding:12px 26px;font:inherit;font-weight:700;font-size:17px}
  .wl.flashid .wl-ui{animation:wlId .5s 4 alternate}
  @keyframes wlId{to{filter:brightness(1.8) saturate(.3)}}
  .wl-hud{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#000c;border-radius:16px;padding:14px 18px;text-align:center;font-size:15px;line-height:1.6;pointer-events:none;display:none;max-width:86vw}
  .wl.ph-align .wl-hud,.wl.showhud .wl-hud{display:block}
  .wl.ph-align .wl-hud{background:#0008;top:auto;bottom:16px;transform:translateX(-50%)}
  .wl-hud b{font-size:20px}
  .wl-hud button{pointer-events:auto;margin-top:8px;background:#ffffff26;color:#fff;border:0;border-radius:999px;padding:8px 16px;font:inherit}
  .wl-dock{position:absolute;top:max(10px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:3;display:flex;gap:8px;direction:rtl}
  .wl-dock button{background:#000b;color:#fff;border:1px solid #ffffff40;border-radius:999px;padding:8px 14px;font:inherit;font-size:14px;font-weight:700;white-space:nowrap}
  .wl-dock .done{display:none;background:#35d07f;color:#06210f;border-color:transparent;font-size:16px;padding:11px 20px;box-shadow:0 6px 20px #0008}
  .wl.ph-align .wl-dock .done,.wl.ph-test .wl-dock .done{display:block}
  .wl:not(.ph-align):not(.ph-test) .wl-dock{left:auto;right:max(10px,env(safe-area-inset-right));transform:none;opacity:.4}
  .wl.ph-scan .wl-dock{display:none}
  .wl-warn{position:absolute;top:10px;left:50%;transform:translateX(-50%);background:#ffb020;color:#111;border-radius:999px;padding:6px 14px;font-weight:700;font-size:14px;display:none;white-space:nowrap}
  .wl.warn .wl-warn{display:block}

  /* ---------- המכשיר השולט ---------- */
  .wc{position:fixed;inset:0;z-index:70;background:var(--bg,#0f1724);color:var(--text,#f2f5fa);font-family:var(--font,system-ui,sans-serif);direction:rtl;display:flex;flex-direction:column;overflow:hidden}
  .wc *{box-sizing:border-box}
  .wc-head{display:flex;align-items:center;gap:12px;padding:12px max(16px,env(safe-area-inset-right)) 10px;border-bottom:1px solid color-mix(in srgb,var(--text,#fff) 10%,transparent)}
  .wc-head h2{margin:0;font-size:19px;flex:1}
  .wc-x{background:color-mix(in srgb,var(--text,#fff) 12%,transparent);color:inherit;border:0;width:38px;height:38px;border-radius:50%;font-size:18px;cursor:pointer}
  .wc-steps{display:flex;gap:6px;padding:10px 16px;overflow-x:auto;scrollbar-width:none}
  .wc-steps button{flex:none;display:flex;align-items:center;gap:7px;background:transparent;color:var(--muted,#9aa8bd);border:1px solid color-mix(in srgb,var(--text,#fff) 14%,transparent);border-radius:999px;padding:7px 13px;font:inherit;font-size:14px;cursor:pointer;white-space:nowrap}
  .wc-steps button i{font-style:normal;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:color-mix(in srgb,var(--text,#fff) 12%,transparent);font-size:12px;font-weight:700}
  .wc-steps button.on{color:var(--text,#fff);border-color:var(--accent,#3fa9f5);background:color-mix(in srgb,var(--accent,#3fa9f5) 16%,transparent)}
  .wc-steps button.on i,.wc-steps button.done i{background:var(--accent,#3fa9f5);color:#fff}
  .wc-body{flex:1;overflow-y:auto;padding:6px 16px 24px}
  .wc-in{max-width:760px;margin:0 auto}
  .wc h3{margin:14px 0 6px;font-size:22px}
  .wc p.lead{margin:0 0 14px;color:var(--muted,#9aa8bd);line-height:1.6;white-space:normal;font-size:15.5px}
  .wc-card{background:var(--card,#1b2638);border-radius:16px;padding:16px;margin:12px 0}
  .wc-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .wc-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:var(--accent,#3fa9f5);color:#fff;border:0;border-radius:999px;padding:10px 20px;font:inherit;font-weight:700;font-size:15px;cursor:pointer}
  .wc-btn.alt{background:color-mix(in srgb,var(--text,#fff) 12%,transparent);color:inherit}
  .wc-btn.sm{padding:6px 12px;font-size:13.5px;font-weight:600}
  .wc-btn:disabled{opacity:.4;cursor:default}
  .wc-foot{display:flex;justify-content:space-between;gap:10px;margin-top:18px}
  .wc-qr{display:flex;gap:18px;align-items:center;flex-wrap:wrap}
  .wc-qr .q{background:#fff;border-radius:14px;padding:10px;width:200px;height:200px;flex:none}
  .wc-qr .q svg{width:100%;height:100%;display:block}
  .wc-qr .info{flex:1;min-width:220px}
  .wc-link{direction:ltr;text-align:left;font-size:13px;background:color-mix(in srgb,var(--text,#fff) 8%,transparent);border-radius:10px;padding:8px 10px;word-break:break-all;margin:8px 0;user-select:all}
  .wc-list{display:flex;flex-direction:column;gap:8px}
  .wc-item{display:flex;align-items:center;gap:10px;background:color-mix(in srgb,var(--text,#fff) 6%,transparent);border-radius:12px;padding:9px 10px;flex-wrap:wrap}
  .wc-sw{width:30px;height:30px;border-radius:9px;flex:none;display:grid;place-items:center;font-weight:800;color:#fff;font-size:14px}
  .wc-item input{background:transparent;border:0;border-bottom:1px dashed color-mix(in srgb,var(--text,#fff) 30%,transparent);color:inherit;font:inherit;font-weight:700;width:120px;padding:2px 0}
  .wc-item .meta{color:var(--muted,#9aa8bd);font-size:13px;flex:1;min-width:110px}
  .wc-item .ok{color:#35d07f}.wc-item .bad{color:#ffb020}
  .wc-empty{color:var(--muted,#9aa8bd);text-align:center;padding:18px;border:1px dashed color-mix(in srgb,var(--text,#fff) 20%,transparent);border-radius:12px}
  .wc-ed{position:relative;background:#0a0f18;border-radius:16px;overflow:hidden;touch-action:none;height:min(58vh,520px)}
  .wc-ed svg{width:100%;height:100%;display:block}
  .wc-ed .r{cursor:grab}
  .wc-ed .r.sel rect.f{stroke:#fff;stroke-width:2.5}
  .wc-tools{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;min-height:38px;align-items:center}
  .wc-opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
  .wc-opt{background:var(--card,#1b2638);border:2px solid transparent;border-radius:16px;padding:16px;text-align:right;color:inherit;font:inherit;cursor:pointer}
  .wc-opt b{display:block;font-size:17px;margin-bottom:6px}
  .wc-opt span{color:var(--muted,#9aa8bd);font-size:14px;line-height:1.5}
  .wc-opt.on{border-color:var(--accent,#3fa9f5)}
  .wc-cam{position:relative;background:#000;border-radius:16px;overflow:hidden;aspect-ratio:16/9}
  .wc-cam video,.wc-cam canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
  .wc-cam .guide{position:absolute;inset:8%;border:2px dashed #ffffff80;border-radius:10px;pointer-events:none}
  .wc-prog{height:6px;border-radius:6px;background:color-mix(in srgb,var(--text,#fff) 12%,transparent);overflow:hidden;margin-top:10px}
  .wc-prog i{display:block;height:100%;width:0;background:var(--accent,#3fa9f5);transition:width .2s}
  .wc-note{font-size:13.5px;color:var(--muted,#9aa8bd);line-height:1.55;margin-top:8px}
  .wc-good{color:#35d07f;font-weight:700}.wc-warn{color:#ffb020;font-weight:700}
  .wc-sync{font-variant-numeric:tabular-nums;direction:ltr;display:inline-block;min-width:62px;text-align:center;border-radius:8px;padding:2px 6px;font-size:13px;font-weight:700}
  @media (max-width:560px){.wc-qr .q{width:160px;height:160px}.wc h3{font-size:19px}.wc-steps{justify-content:center}.wc-steps button:not(.on) span{display:none}.wc-steps button:not(.on){padding:7px 9px}}
  `;
  document.head.appendChild(st);
}

const dimsOf = scr => Object.fromEntries(Object.entries(scr || {}).filter(([, e]) => e && e.w && e.h && e.s).map(([id, e]) => [id, { w: e.w, h: e.h }]));
const layoutsOf = scr => Object.fromEntries(Object.entries(scr || {}).filter(([, e]) => e && e.w && e.h && e.s).map(([id, e]) => [id, { x: e.x, y: e.y, s: e.s, th: e.th || 0 }]));
let frCache = { k: "", v: null };
// המסגרת תמיד מחושבת מהמיקומים הנוכחיים (נשמר רק הסוג: מדויק / מילוי),
// כך שהיא מתעדכנת מיד כשמזיזים/מגדילים טלפון בכיוון במגע. כל הטלפונים מחשבים אותה זהה.
// fr.ar (לא חובה) = יחס הרוחב-גובה של התמונה (ברירת מחדל 16:9)
const aspectOf = wall => { const a = +wall.fr?.ar; return a > 0.2 && a < 6 ? a : 16 / 9; };
function frameOf(wall) {
  const mode = wall.fr?.mode === "fill" ? "fill" : "exact", aspect = aspectOf(wall);
  const k = mode + aspect + JSON.stringify(wall.scr || {});
  if (frCache.k !== k) frCache = { k, v: G.computeFrame(layoutsOf(wall.scr), dimsOf(wall.scr), { mode, aspect }) || { x: 0, y: 0, w: 160, h: 160 / aspect, mode } };
  return frCache.v;
}
let irCache = { k: "", v: null };
function idleRect(wall) {
  const k = JSON.stringify(wall.scr || {});
  if (irCache.k !== k) irCache = { k, v: G.computeFrame(layoutsOf(wall.scr), dimsOf(wall.scr), { mode: "fill" }) || frameOf(wall) };
  return irCache.v;
}
function wallBox(wall) {
  const pts = [];
  for (const e of Object.values(wall.scr || {})) if (e?.s) pts.push(...G.corners(e, e.w, e.h));
  return pts.length ? G.bbox(pts) : { x: 0, y: 0, w: 160, h: 90 };
}

// =====================================================================
//  צד הטלפון (מסך)
// =====================================================================
export function startScreen(room, opts = {}) {
  injectCss();
  const me = room.mid;
  const root = document.createElement("div");
  root.className = "wl ph-setup nolayout idle";
  root.innerHTML = `
    <div class="wl-world">
      <svg class="wl-pat" xmlns="http://www.w3.org/2000/svg"></svg>
      <div class="wl-frame"><div class="wl-player"></div></div>
      <div class="wl-idle"><div class="t"></div><div class="s"></div><div class="c"></div></div>
      <div class="wl-bar"></div><div class="wl-clock"></div>
    </div>
    <div class="wl-flash"></div><div class="wl-mark"></div>
    <div class="wl-ui"><div class="wl-card">
      <div class="wl-num">?</div>
      <input class="wl-name" maxlength="24" aria-label="שם הטלפון">
      <div class="wl-st">✓ מחובר למסך הענק</div>
      <div class="wl-tip"></div>
      <button class="wl-go hide"></button>
    </div></div>
    <div class="wl-hud"></div>
    <div class="wl-warn"></div>`;
  document.body.appendChild(root);
  document.body.classList.add("wallscreen");
  // המכשיר השולט שהוא גם חלק מהמסך: כפתור קטן לחזרה ללוח הבקרה
  // בכיוון במגע / בדיקת סנכרון: כפתור גדול "סיימתי" שמחזיר ישר לשלב הבא
  if (opts.onMenu) {
    const d = document.createElement("div");
    d.className = "wl-dock";
    d.innerHTML = `<button class="done"></button><button class="menu">⚙ שליטה</button>`;
    d.addEventListener("pointerdown", e => e.stopPropagation());
    d.querySelector(".menu").onclick = e => { e.stopPropagation(); opts.onMenu(null); };
    d.querySelector(".done").onclick = e => { e.stopPropagation(); opts.onMenu((room.wall.ph || "") === "test" ? "calib" : "frame"); };
    root.appendChild(d);
    const txt = () => { d.querySelector(".done").textContent = room.wall.ph === "test" ? "✓ חזרה" : "✓ סיימתי לכוון"; };
    room.on("wall", txt); txt();
  }
  const q = s => root.querySelector(s);
  const el = { world: q(".wl-world"), pat: q(".wl-pat"), frame: q(".wl-frame"), player: q(".wl-player"), idle: q(".wl-idle"),
    bar: q(".wl-bar"), clk: q(".wl-clock"), flash: q(".wl-flash"), mark: q(".wl-mark"), ui: q(".wl-ui"), num: q(".wl-num"),
    name: q(".wl-name"), st: q(".wl-st"), tip: q(".wl-tip"), go: q(".wl-go"), hud: q(".wl-hud"), warn: q(".wl-warn") };

  let name = myName() || "";
  let local = null;        // מיקום מקומי בזמן מחוות מגע
  let player = null;
  let lastKey = "", lastPat = "", lastPh = "";
  let lock = null, dead = false;

  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const report = () => room.report({ role: "screen", n: name, scr: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1, fs: !!fsEl(), o: screen.orientation?.type || (innerWidth > innerHeight ? "landscape" : "portrait") } });
  room.me.role = "screen";
  report();
  let rT = 0;
  addEventListener("resize", () => { clearTimeout(rT); rT = setTimeout(() => { report(); lastKey = ""; }, 250); });
  document.addEventListener("fullscreenchange", () => { report(); lastKey = ""; ui(); });

  el.name.value = name;
  el.name.placeholder = "שם לטלפון";
  el.name.addEventListener("pointerdown", e => e.stopPropagation());
  el.name.addEventListener("change", () => { name = el.name.value.trim().slice(0, 24); setMyName(name); report(); });

  async function goFull() {
    try {
      if (!fsEl()) {
        const d = document.documentElement;
        await (d.requestFullscreen ? d.requestFullscreen({ navigationUI: "hide" }) : d.webkitRequestFullscreen?.());
      }
      // נועלים את הכיוון הנוכחי - שלא יסתובב כשמזיזים
      const t = screen.orientation?.type;
      if (t) screen.orientation.lock?.(t).catch(() => {});
    } catch (e) {}
    try { if ("wakeLock" in navigator && !lock) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); } } catch (e) {}
    if (player) { const s = room.wall.scr?.[me]; player.el.video.muted = !s?.snd; player.blocked = false; }
    ui();
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && fsEl()) goFull(); });

  function entry() { return room.wall.scr?.[me] || null; }
  const label = () => { const e = entry(); return e?.n || name || `טלפון ${(e?.c ?? 0) + 1}`; };
  function L() { const e = entry(); return local || (e && e.s ? e : null); }

  function ui() {
    const e = entry(), w = room.wall;
    const idx = e?.c ?? 0;
    el.ui.style.background = COLORS[idx % COLORS.length];
    el.num.textContent = e ? String((e.c ?? 0) + 1) : "…";
    const nm = e?.n || name;
    if (document.activeElement !== el.name) el.name.value = nm || "";
    const fs = !!fsEl(), canFs = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
    el.go.classList.toggle("hide", fs || !canFs);
    el.go.textContent = "למסך מלא";
    el.tip.innerHTML = !e ? "מחכים שהמכשיר השולט יוסיף את הטלפון..."
      : (canFs && !fs ? "הקישו למסך מלא (מומלץ), " : "") + "הניחו את הטלפון במקום, הגבירו בהירות, וכדאי לנעול את סיבוב המסך.";
    // אזהרה: הטלפון הסתובב או שגודל החלון השתנה מאז הכיול
    const turned = e && e.s && Math.abs(e.w - innerWidth) > 2 && Math.abs(e.w - innerHeight) <= 2 && Math.abs(e.h - innerWidth) <= 2;
    root.classList.toggle("warn", !!turned);
    el.warn.textContent = "הטלפון הסתובב - סובבו אותו בחזרה";
    root.classList.toggle("nolayout", !(e && e.s));
    // זיהוי ("איזה טלפון זה?")
    if (w.id?.m === me && clock.now() - (w.id.at || 0) < 2500 && w.id.at !== ui.idAt) {
      ui.idAt = w.id.at; root.classList.remove("flashid"); void root.offsetWidth; root.classList.add("flashid");
      setTimeout(() => root.classList.remove("flashid"), 2200);
    }
    if (player) { player.fine = +e?.fine || 0; if (!e?.snd !== player.el.video.muted && (e?.snd ? !player.blocked : true)) player.el.video.muted = !e?.snd; }
  }
  el.go.addEventListener("click", e => { e.stopPropagation(); goFull(); });

  // ---- ציור התבנית לכיוון (בקואורדינטות הקיר) ----
  function drawPattern() {
    const w = room.wall, b = wallBox(w), fr = frameOf(w);
    const key = JSON.stringify([b, fr, Object.keys(w.scr || {}).length]);
    if (key === lastPat) return;
    lastPat = key;
    const m = 40, x0 = Math.floor((b.x - m) / 10) * 10, y0 = Math.floor((b.y - m) / 10) * 10, x1 = b.x + b.w + m, y1 = b.y + b.h + m;
    let s = `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="#05070c"/>`;
    for (let x = x0; x <= x1; x += 5) s += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke="${x % 50 === 0 ? "#6d8fc9" : x % 10 === 0 ? "#2e4570" : "#162238"}" stroke-width="${x % 50 === 0 ? 0.7 : 0.35}"/>`;
    for (let y = y0; y <= y1; y += 5) s += `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="${y % 50 === 0 ? "#6d8fc9" : y % 10 === 0 ? "#2e4570" : "#162238"}" stroke-width="${y % 50 === 0 ? 0.7 : 0.35}"/>`;
    const span = (x1 - x0) + (y1 - y0);
    for (let k = -span; k <= span; k += 30) {
      s += `<line x1="${x0 + k}" y1="${y0}" x2="${x0 + k + (y1 - y0)}" y2="${y1}" stroke="#ffcc33" stroke-width="0.6"/>`;
      s += `<line x1="${x1 - k}" y1="${y0}" x2="${x1 - k - (y1 - y0)}" y2="${y1}" stroke="#ff5fa2" stroke-width="0.6"/>`;
    }
    const cx = fr.x + fr.w / 2, cy = fr.y + fr.h / 2;
    for (let r = 15; r < Math.max(b.w, b.h); r += 15) s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#35d07f" stroke-width="0.6"/>`;
    s += `<rect x="${fr.x}" y="${fr.y}" width="${fr.w}" height="${fr.h}" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="4 2"/>`;
    el.pat.setAttribute("viewBox", `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
    Object.assign(el.pat.style, { left: x0 + "px", top: y0 + "px", width: (x1 - x0) + "px", height: (y1 - y0) + "px" });
    el.pat.innerHTML = s;
  }

  function place() {
    const l = L(), w = room.wall, fr = frameOf(w);
    if (!l) return;
    const key = JSON.stringify([l.x, l.y, l.s, l.th, fr]);
    if (key !== lastKey) {
      lastKey = key;
      el.world.style.transform = G.cssMatrix(l);
      Object.assign(el.frame.style, { left: fr.x + "px", top: fr.y + "px", width: fr.w + "px", height: fr.h + "px" });
      root.style.setProperty("--kp-fit", fr.mode === "fill" ? "cover" : "contain");
      const fs = fr.h;
      // מסך ההמתנה הוא לא וידאו - הוא ממלא את כל השטח המשותף (לא רק 16:9), והטיימר הכי גדול שנכנס
      const ir = idleRect(w);
      Object.assign(el.idle.style, { left: ir.x + "px", top: ir.y + "px", width: ir.w + "px", height: ir.h + "px" });
      el.idle.querySelector(".t").style.fontSize = Math.min(ir.h * 0.1, ir.w / 11) + "px";
      el.idle.querySelector(".s").style.fontSize = Math.min(ir.h * 0.045, ir.w / 24) + "px";
      el.idle.querySelector(".c").style.fontSize = Math.min(ir.h * 0.3, ir.w / 4.5) + "px";
      const b = wallBox(w);
      Object.assign(el.bar.style, { height: (b.y + b.h + 20) + "px", top: (b.y - 10) + "px", width: Math.max(2, b.w * 0.012) + "px" });
      Object.assign(el.clk.style, { fontSize: fr.h * 0.3 + "px", left: fr.x + fr.w / 2 + "px", top: fr.y + fr.h / 2 + "px", transform: "translate(-50%,-50%)" });
    }
  }

  // ---- לולאת ציור ----
  function frame(ts) {
    if (dead || root.isConnected === false) return;
    const w = room.wall, ph = w.ph || "setup";
    if (ph !== lastPh) {
      root.classList.remove("ph-" + lastPh); root.classList.add("ph-" + ph); lastPh = ph;
      el.hud.innerHTML = ""; local = null; lastKey = "";
    }
    if (ph === "align") drawPattern();
    place();
    if (ph === "scan" && w.fl) {
      // הבהובים לפי לוח זמנים בשעון המשותף - המכשיר השולט מצלם בדיוק ברגעים האלה
      const t = clock.atPerf(ts + 12);
      const i = Math.floor((t - w.fl.t0) / w.fl.slot);
      const cur = w.fl.list?.[i] || "";
      const [m, p] = cur.split(":");
      el.flash.style.display = m === me && p === "w" ? "block" : "none";
      el.mark.style.display = m === me && p === "c" ? "block" : "none";
    } else { el.flash.style.display = "none"; el.mark.style.display = "none"; }
    if (ph === "test") {
      const b = wallBox(w), t = clock.atPerf(ts + 16), P = 2400;
      el.bar.style.left = (b.x + ((t % P) / P) * b.w) + "px";
      const d = new Date(t);
      el.clk.textContent = `${String(d.getSeconds()).padStart(2, "0")}.${String(Math.floor(d.getMilliseconds() / 10)).padStart(2, "0")}`;
    }
    if (ph === "align") {
      const e = entry();
      const h = `<b>${esc(label())}</b><br>גררו כדי להזיז, צבטו כדי לשנות גודל/לסובב,<br>עד שהקווים ממשיכים ישר לטלפונים השכנים`;
      if (el.hud.innerHTML !== h) el.hud.innerHTML = h;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---- מגע: כיוון ידני / הצגת מידע ----
  const pts = new Map();
  let lastWrite = 0, writeT = 0;
  const save = (force) => {
    if (!local) return;
    const e = entry() || {};
    const doWrite = () => { lastWrite = Date.now(); room.setWall({ ["scr." + me]: { ...e, x: local.x, y: local.y, s: local.s, th: local.th, cal: "touch" } }); };
    clearTimeout(writeT);
    if (force || Date.now() - lastWrite > 250) doWrite(); else writeT = setTimeout(doWrite, 250);
  };
  root.addEventListener("pointerdown", e => {
    if (!fsEl() && !e.target.closest(".wl-name")) goFull();
    if ((room.wall.ph || "setup") === "play") {
      root.classList.add("showhud");
      const d = player?.syncDiff, s = entry();
      el.hud.innerHTML = `<b>${esc(label())}</b><br>סטייה: ${d == null ? "—" : Math.round(d * 1000) + " ms"} · שעון ±${Math.round(clock.error())} ms`;
      clearTimeout(root._h); root._h = setTimeout(() => root.classList.remove("showhud"), 2500);
      return;
    }
    if (room.wall.ph !== "align" || !L()) return;
    try { root.setPointerCapture?.(e.pointerId); } catch (er) {}
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    local = { ...L() };
  });
  root.addEventListener("pointermove", e => {
    if (!pts.has(e.pointerId) || !local) return;
    const before = [...pts.values()];
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    const after = [...pts.values()];
    if (before.length > 2) return;
    local = G.gesture(local, before, after);
    save();
  });
  const up = e => { if (!pts.delete(e.pointerId)) return; save(true); if (!pts.size) setTimeout(() => { if (!pts.size) local = null; }, 1500); };
  root.addEventListener("pointerup", up);
  root.addEventListener("pointercancel", up);
  root.addEventListener("contextmenu", e => e.preventDefault());

  room.on("wall", ui);
  room.on("members", ui);
  ui();

  return {
    playerRoot() { el.player.innerHTML = ""; const d = document.createElement("div"); d.style.cssText = "position:absolute;inset:0"; el.player.appendChild(d); return d; },
    setPlayer(p) { player = p; root.classList.toggle("idle", !p); ui(); },
    setIdle({ title, sub, count }) {
      el.idle.querySelector(".t").textContent = title || "";
      el.idle.querySelector(".s").textContent = sub || "";
      el.idle.querySelector(".c").textContent = count || "";
    },
    destroy() { root.remove(); document.body.classList.remove("wallscreen"); dead = true; room.me.role = room.isHost ? "host" : room.me.role; room.report({ role: room.me.role }); }
  };
}

// =====================================================================
//  המכשיר השולט
// =====================================================================
let openCtl = null;
export function openController(room, { joinUrl, onClose, self = null, transport = null, startStep = null, playLead = null, playExtra = null } = {}) {
  injectCss();
  if (openCtl) { if (startStep) openCtl.go(startStep); return openCtl; }
  // self: { on(): bool, set(on) } - האם גם המכשיר הזה (השולט) הוא אחד המסכים
  const root = document.createElement("div");
  root.className = "wc";
  root.innerHTML = `
    <div class="wc-head"><h2>📱📱 מסך ענק מכמה טלפונים</h2><button class="wc-x" aria-label="סגירה">✕</button></div>
    <div class="wc-steps"></div>
    <div class="wc-body"><div class="wc-in"></div></div>`;
  document.body.appendChild(root);
  const body = root.querySelector(".wc-in");
  const STEPS = [["connect", "חיבור"], ["arrange", "סידור"], ["calib", "כיול מדויק"], ["frame", "תמונה"], ["play", "הפעלה"]];
  let step = startStep || (room.wall.ph === "play" ? "play" : "connect");
  let view = null;        // { update() } של השלב הנוכחי
  let cam = null;         // זרם המצלמה
  const offs = [];

  const screens = () => [...room.members.entries()]
    .filter(([, m]) => m.role === "screen" && room.fresh(m) && m.scr?.w)
    .map(([id, m]) => ({ id, m, e: room.wall.scr?.[id] }))
    .sort((a, b) => (a.e?.c ?? 99) - (b.e?.c ?? 99));
  const isMe = s => s.id === room.mid;
  const nameOf = s => s.e?.n || s.m.n || `טלפון ${(s.e?.c ?? 0) + 1}`;
  const colorOf = s => COLORS[(s.e?.c ?? 0) % COLORS.length];

  // טלפונים חדשים נכנסים לסידור אוטומטית (מימין לאחרונים), ומעדכנים גודל מסך שהשתנה
  function adopt() {
    const scr = room.wall.scr || {};
    const used = new Set(Object.values(scr).map(e => e?.c));
    const patch = {};
    let box = wallBox(room.wall), any = Object.keys(scr).length > 0;
    for (const s of screens()) {
      const { w, h } = s.m.scr;
      if (!s.e) {
        let c = 0; while (used.has(c)) c++; used.add(c);
        const x = any ? box.x + box.w + 8 : 0;
        const e = { x, y: any ? box.y : 0, s: G.MM, th: 0, w, h, c, snd: false };
        patch["scr." + s.id] = e;
        const pts = G.corners(e, w, h); box = G.bbox([...pts, [box.x, box.y], [box.x + box.w, box.y + box.h]]); any = true;
      } else if (Math.abs(s.e.w - w) > 1 || Math.abs(s.e.h - h) > 1) {
        // אותו טלפון, חלון בגודל אחר (מסך מלא / סרגל כתובת): הפינה השמאלית-עליונה נשארת במקום
        patch["scr." + s.id] = { ...s.e, w, h, cal: s.e.cal ? "stale" : s.e.cal || null };
      }
    }
    if (Object.keys(patch).length) room.setWall(patch);
  }

  function setPh(ph) { if (room.wall.ph !== ph) room.setWall({ ph }); }
  function identify(id) { room.setWall({ id: { m: id, at: Math.round(clock.now()) } }); }

  function renderSteps() {
    const bar = root.querySelector(".wc-steps");
    const order = STEPS.map(s => s[0]);
    bar.innerHTML = STEPS.map(([k, t], i) => `<button data-s="${k}" class="${k === step ? "on" : order.indexOf(step) > i ? "done" : ""}" title="${t}"><i>${i + 1}</i><span>${t}</span></button>`).join("");
    bar.querySelector(".on")?.scrollIntoView({ inline: "center", block: "nearest" });
    bar.onclick = e => { const b = e.target.closest("[data-s]"); if (b) go(b.dataset.s); };
  }
  function go(s) {
    if (s !== "calib") stopCam();
    step = s;
    renderSteps();
    body.innerHTML = "";
    view = null;            // השלב הקודם כבר לא על המסך - שלא יתעדכן בזמן שהחדש נבנה
    view = ({ connect: vConnect, arrange: vArrange, calib: vCalib, frame: vFrame, play: vPlay })[s]();
    root.querySelector(".wc-body").scrollTop = 0;
  }
  const foot = (back, next, nextTxt = "הלאה ›", nextOk = true) => {
    const f = document.createElement("div"); f.className = "wc-foot";
    f.innerHTML = `<span>${back ? `<button class="wc-btn alt" data-b>‹ חזרה</button>` : ""}</span><button class="wc-btn" data-n ${nextOk ? "" : "disabled"}>${nextTxt}</button>`;
    if (back) f.querySelector("[data-b]").onclick = () => go(back);
    f.querySelector("[data-n]").onclick = () => next();
    return f;
  };

  // ---------- 1. חיבור ----------
  function vConnect() {
    setPh("setup");
    body.innerHTML = `
      <h3>חברו את הטלפונים</h3>
      <p class="lead">בכל טלפון שיהיה חלק מהמסך: סרקו את הקוד או פתחו את הקישור. אפשר גם טאבלטים, ולא משנה אם הטלפונים שונים בגודל.</p>
      <div class="wc-card wc-qr"><div class="q"></div><div class="info">
        <b>קישור למסכים</b><div class="wc-link"></div>
        <div class="wc-row"><button class="wc-btn sm" data-copy>העתקה</button>${navigator.share ? `<button class="wc-btn sm alt" data-share>שליחה...</button>` : ""}</div>
        <div class="wc-note">המכשיר הזה הוא השלט. אם רוצים לכייל במצלמה, הוא צריך להיות מכשיר נוסף (לא אחד מהמסכים).</div>
      </div></div>
      ${self ? `<div class="wc-card wc-row" style="justify-content:space-between"><div><b>📱 גם הטלפון הזה חלק מהמסך</b><div class="wc-note" style="margin:2px 0 0">הוא יציג חלק מהתמונה כמו כולם. כפתור "⚙ שליטה" קטן בפינה מחזיר לכאן.</div></div><button class="wc-btn sm" data-self></button></div>` : ""}
      <div class="wc-card"><div class="wc-row" style="justify-content:space-between"><b>טלפונים מחוברים</b><span class="cnt wc-note" style="margin:0"></span></div><div class="wc-list" style="margin-top:10px"></div></div>`;
    body.querySelector(".wc-link").textContent = joinUrl;
    body.querySelector("[data-copy]").onclick = async e => { try { await navigator.clipboard.writeText(joinUrl); e.target.textContent = "הועתק ✓"; } catch (er) { prompt("העתיקו:", joinUrl); } };
    body.querySelector("[data-share]")?.addEventListener("click", () => navigator.share({ url: joinUrl }).catch(() => {}));
    loadQr().then(qrcode => {
      try { const qr = qrcode(0, "M"); qr.addData(joinUrl); qr.make(); body.querySelector(".q").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
      catch (e) { body.querySelector(".q").textContent = ""; }
    }).catch(() => { const q = body.querySelector(".q"); if (q) q.style.display = "none"; });
    const f = foot(null, () => go("arrange"));
    body.appendChild(f);
    const bSelf = body.querySelector("[data-self]");
    const selfUi = () => { if (bSelf) { const on = self.on(); bSelf.textContent = on ? "כן ✓" : "הוספה"; bSelf.classList.toggle("alt", on); } };
    if (bSelf) bSelf.onclick = async () => { await self.set(!self.on()); selfUi(); };
    selfUi();
    const list = body.querySelector(".wc-list");
    const upd = () => {
      const ss = screens();
      f.querySelector("[data-n]").disabled = !ss.length;
      body.querySelector(".cnt").textContent = ss.length ? `${ss.length} מחוברים` : "";
      // לא מציירים מחדש שורה שעורכים בה את השם
      if (list.contains(document.activeElement)) return;
      list.innerHTML = ss.length ? ss.map(s => `
        <div class="wc-item" data-id="${s.id}">
          <span class="wc-sw" style="background:${colorOf(s)}">${(s.e?.c ?? 0) + 1}</span>
          <input value="${esc(nameOf(s))}" maxlength="24" aria-label="שם">
          <span class="meta">${isMe(s) ? "<b>המכשיר הזה</b> · " : ""}<bdi dir="ltr">${s.m.scr.w}×${s.m.scr.h}</bdi> · ${s.m.scr.fs ? '<span class="ok">מסך מלא ✓</span>' : '<span class="bad">לא במסך מלא</span>'}</span>
          <button class="wc-btn sm alt" data-id-flash>זיהוי</button>
          <button class="wc-btn sm alt" data-rm aria-label="הסרה">✕</button>
        </div>`).join("") : `<div class="wc-empty">עוד אין טלפונים. פתחו את הקישור בטלפון הראשון...</div>`;
    };
    list.onclick = e => {
      const it = e.target.closest(".wc-item"); if (!it) return;
      const id = it.dataset.id;
      if (e.target.closest("[data-id-flash]")) identify(id);
      if (e.target.closest("[data-rm]")) { room.setWall({ ["scr." + id]: undefined }); room.kick(id); }
    };
    list.onchange = e => {
      const it = e.target.closest(".wc-item"); if (!it || e.target.tagName !== "INPUT") return;
      const e0 = room.wall.scr?.[it.dataset.id]; if (e0) room.setWall({ ["scr." + it.dataset.id]: { ...e0, n: e.target.value.trim().slice(0, 24) } });
    };
    upd();
    return { update: upd };
  }

  // ---------- 2. סידור ----------
  function vArrange() {
    setPh("setup");
    body.innerHTML = `
      <h3>איך הטלפונים מונחים?</h3>
      <p class="lead">גררו את המלבנים כך שיהיו מסודרים בדיוק כמו הטלפונים אצלכם (מה מעל מה, מה ליד מה). לחיצה על מלבן מהבהבת את הטלפון שלו. לא משנה אם טלפון עומד או שוכב - רק שלא יסתובב באמצע.</p>
      <div class="wc-ed"><svg xmlns="http://www.w3.org/2000/svg"></svg></div>
      <div class="wc-tools"><span class="wc-note" style="margin:0">בחרו טלפון כדי לסובב אותו</span></div>
      <div class="wc-note">זה סידור משוער. בשלב הבא מכיילים בדיוק (כולל המסגרות שבין המסכים וגדלים שונים).</div>`;
    const svg = body.querySelector("svg"), tools = body.querySelector(".wc-tools");
    let sel = null, drag = null, vb = null;
    const draw = () => {
      const ss = screens().filter(s => s.e?.s);
      const b = wallBox(room.wall);
      const m = Math.max(40, Math.max(b.w, b.h) * 0.25);
      if (!drag) vb = [b.x - m, b.y - m, b.w + 2 * m, b.h + 2 * m];
      svg.setAttribute("viewBox", vb.join(" "));
      svg.innerHTML = `<defs><pattern id="wcg" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#ffffff10" stroke-width="0.5"/></pattern></defs>
        <rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="url(#wcg)"/>` +
        ss.map(s => {
          const e = drag?.id === s.id ? drag.e : s.e;
          const cs = G.corners(e, e.w, e.h), [cx, cy] = G.toWall(e, e.w / 2, e.h / 2);
          const fs = Math.min(e.w, e.h) * e.s * 0.2;
          return `<g class="r ${sel === s.id ? "sel" : ""}" data-id="${s.id}">
            <polygon class="f" points="${cs.map(p => p.join(",")).join(" ")}" fill="${colorOf(s)}" fill-opacity=".85" stroke="#0008" stroke-width="1"/>
            <polygon points="${G.corners(e, e.w * 0.5, e.h * 0.3).map(p => p.join(",")).join(" ")}" fill="#fff" fill-opacity=".18"/>
            <text x="${cx}" y="${cy}" font-size="${fs}" fill="#fff" text-anchor="middle" dominant-baseline="middle" font-weight="800" style="pointer-events:none">${esc(nameOf(s))}</text>
          </g>`;
        }).join("");
      tools.innerHTML = sel && room.wall.scr?.[sel] ? `<b>${esc(nameOf(screens().find(s => s.id === sel) || { e: room.wall.scr[sel], m: {} }))}</b>
        <button class="wc-btn sm alt" data-rot="1">↻ סיבוב 90°</button><button class="wc-btn sm alt" data-rot="-1">↺</button><button class="wc-btn sm alt" data-fl>זיהוי</button>`
        : `<span class="wc-note" style="margin:0">בחרו טלפון כדי לסובב אותו</span>`;
    };
    const toSvg = ev => { const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; const r = p.matrixTransform(svg.getScreenCTM().inverse()); return [r.x, r.y]; };
    svg.addEventListener("pointerdown", ev => {
      const g = ev.target.closest(".r");
      if (!g) { sel = null; draw(); return; }
      const id = g.dataset.id, e = room.wall.scr[id];
      sel = id; identify(id);
      drag = { id, e: { ...e }, start: toSvg(ev), orig: { ...e } };
      svg.setPointerCapture(ev.pointerId);
      draw();
    });
    svg.addEventListener("pointermove", ev => {
      if (!drag) return;
      const [x, y] = toSvg(ev);
      let nx = drag.orig.x + x - drag.start[0], ny = drag.orig.y + y - drag.start[1];
      // הצמדה לצלעות של טלפונים אחרים
      const me = G.bbox(G.corners({ ...drag.e, x: nx, y: ny }, drag.e.w, drag.e.h));
      let bx = 7, by = 7, sx = 0, sy = 0;
      for (const [id, o] of Object.entries(room.wall.scr || {})) {
        if (id === drag.id || !o?.s) continue;
        const ob = G.bbox(G.corners(o, o.w, o.h));
        for (const [a, b2] of [[me.x, ob.x + ob.w + 3], [me.x + me.w, ob.x - 3], [me.x, ob.x], [me.x + me.w, ob.x + ob.w]]) if (Math.abs(b2 - a) < bx) { bx = Math.abs(b2 - a); sx = b2 - a; }
        for (const [a, b2] of [[me.y, ob.y + ob.h + 3], [me.y + me.h, ob.y - 3], [me.y, ob.y], [me.y + me.h, ob.y + ob.h]]) if (Math.abs(b2 - a) < by) { by = Math.abs(b2 - a); sy = b2 - a; }
      }
      drag.e.x = nx + sx; drag.e.y = ny + sy;
      draw();
    });
    const end = () => {
      if (!drag) return;
      const { id, e } = drag; drag = null;
      room.setWall({ ["scr." + id]: { ...room.wall.scr[id], x: e.x, y: e.y, cal: null } });
      draw();
    };
    svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
    tools.onclick = ev => {
      const b = ev.target.closest("button"); if (!b || !sel) return;
      const e = room.wall.scr[sel];
      if (b.dataset.fl != null) return identify(sel);
      const [cx, cy] = G.toWall(e, e.w / 2, e.h / 2);
      const th = G.norm((e.th || 0) + (+b.dataset.rot) * Math.PI / 2);
      const n = { ...e, th, x: 0, y: 0 };
      const [ox, oy] = G.toWall(n, e.w / 2, e.h / 2);
      room.setWall({ ["scr." + sel]: { ...n, x: cx - ox, y: cy - oy, cal: null } });
    };
    body.appendChild(foot("connect", () => go("calib")));
    draw();
    return { update: () => { if (!drag) draw(); } };
  }

  // ---------- 3. כיול ----------
  function vCalib() {
    body.innerHTML = `
      <h3>כיול מדויק</h3>
      <p class="lead">מעכשיו לא מזיזים את הטלפונים. בוחרים שיטה:</p>
      <div class="wc-opts">
        <button class="wc-opt" data-m="cam" style="display:none"><b>📷 סריקה במצלמה (מומלץ)</b><span>מצלמים את כל הטלפונים מלפנים במכשיר הזה, וכל טלפון מהבהב בתורו. מודד לבד את המיקום, הסיבוב, הגודל האמיתי של כל מסך והמסגרות שביניהם, בדיוק של עשיריות מילימטר.</span></button>
        <button class="wc-opt" data-m="touch"><b>✋ כיוון במגע</b><span>על כל הטלפונים מופיעה רשת של קווים. גוררים וצובטים על כל טלפון עד שהקווים ממשיכים ישר מטלפון לטלפון. בלי מצלמה.</span></button>
        <button class="wc-opt" data-m="test"><b>⏱ בדיקת סנכרון</b><span>פס שזז לרוחב כל הטלפונים ושעון עם מאיות שנייה - רואים בעין שכולם באותו רגע בדיוק.</span></button>
      </div>
      <div class="pane"></div>`;
    const pane = body.querySelector(".pane");
    const me = !!self?.on();
    // צילום רק אם במכשיר הזה יש מצלמה, והוא לא אחד המסכים (מכשיר לא יכול לצלם את עצמו)
    if (!me) hasCamera().then(ok => { const b = body.querySelector('[data-m="cam"]'); if (b && ok) b.style.display = ""; });
    let mode = room.wall.ph === "align" ? "touch" : room.wall.ph === "test" ? "test" : null;
    if (me && mode) mode = null;
    const pick = m => {
      mode = m;
      body.querySelectorAll(".wc-opt").forEach(b => b.classList.toggle("on", b.dataset.m === m));
      stopCam();
      pane.innerHTML = "";
      if (m === "cam") camPane(pane);
      if (m === "touch" && me) {
        // הטלפון הזה הוא אחד המסכים: סוגרים מיד את לוח הבקרה כדי שהרשת תופיע גם עליו
        setPh("align");
        setTimeout(close, 150);
        return;
      }
      if (m === "test" && me) { setPh("test"); setTimeout(close, 150); return; }
      if (m === "touch") {
        setPh("align");
        pane.innerHTML = `<div class="wc-card"><b>על הטלפונים מופיעה עכשיו רשת.</b>
          <div class="wc-note" style="font-size:15px">• אצבע אחת: מזיזה את התמונה בטלפון שנוגעים בו.<br>• שתי אצבעות: מגדילות/מקטינות ומסובבות.<br>• המטרה: הקווים האלכסוניים (צהובים וורודים) והעיגולים הירוקים ממשיכים ישר מטלפון לטלפון, כאילו המסגרות שביניהם שקופות.<br>• כדאי להתחיל מטלפון אחד ולהתאים אליו את השכנים.</div></div>`;
      }
      if (m === "test") { setPh("test"); pane.innerHTML = `<div class="wc-card">על כל הטלפונים פס לבן זז ושעון. אם הכל מסונכרן - הפס נראה כקו אחד רציף שעובר מטלפון לטלפון, והמספרים זהים בכולם.<div class="wc-note">אם טלפון מסוים מקדים או מאחר, אפשר לכוונן אותו בשלב "הפעלה".</div></div>`; }
    };
    body.querySelector(".wc-opts").onclick = e => { const b = e.target.closest(".wc-opt"); if (b) pick(b.dataset.m); };
    if (mode) pick(mode);
    if (me) {
      const n = document.createElement("div"); n.className = "wc-card";
      n.innerHTML = `<b>הטלפון הזה הוא אחד המסכים.</b><div class="wc-note" style="font-size:15px">בוחרים "כיוון במגע" - החלון הזה נסגר מיד והרשת מופיעה על כל הטלפונים, כולל זה. מניחים אותו במקום, מכוונים בגרירה, ולוחצים על "✓ סיימתי לכוון" שלמעלה במסך - וחוזרים ישר לשלב הבא.</div>`;
      body.appendChild(n);
    }
    body.appendChild(foot("arrange", () => go("frame")));
    return { update() {} };
  }

  function camPane(pane) {
    pane.innerHTML = `
      <div class="wc-card">
        <div class="wc-cam"><video playsinline muted autoplay></video><canvas style="display:none"></canvas><div class="guide"></div></div>
        <div class="wc-prog" style="display:none"><i></i></div>
        <div class="msg wc-note" style="font-size:15px">החזיקו את המכשיר מול הטלפונים (או מעליהם) כך שכולם בתמונה, יציב ככל האפשר, ולחצו "סריקה". עדיף בחדר לא מואר מדי.</div>
        <div class="wc-row" style="margin-top:10px"><button class="wc-btn" data-scan>📷 סריקה</button><button class="wc-btn alt" data-save style="display:none">שמירה</button></div>
      </div>`;
    const video = pane.querySelector("video"), canvas = pane.querySelector("canvas"), msg = pane.querySelector(".msg"), prog = pane.querySelector(".wc-prog");
    const bScan = pane.querySelector("[data-scan]"), bSave = pane.querySelector("[data-save]");
    let result = null;
    (async () => {
      try {
        cam = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        video.srcObject = cam;
        await video.play().catch(() => {});
      } catch (e) { msg.innerHTML = `<span class="wc-warn">אין גישה למצלמה.</span> אפשר לאשר גישה בהגדרות הדפדפן, או להשתמש בכיוון במגע.`; bScan.disabled = true; }
    })();
    bScan.onclick = async () => {
      // מכשיר לא יכול לצלם את עצמו: הוא ממוקם אחר כך בכיוון במגע
      const ss = screens().filter(s => s.e?.s && !isMe(s));
      if (!ss.length || !video.videoWidth) return;
      bScan.disabled = true; bSave.style.display = "none";
      video.style.display = ""; canvas.style.display = "none"; pane.querySelector(".guide").style.display = "";
      prog.style.display = ""; msg.textContent = "סורק... לא להזיז";
      try {
        result = await scan(video, ss, p => { prog.firstChild.style.width = Math.round(p * 100) + "%"; });
        prog.style.display = "none";
        drawResult(canvas, result, ss);
        video.style.display = "none"; canvas.style.display = ""; pane.querySelector(".guide").style.display = "none";
        const found = Object.keys(result.L || {});
        const missing = ss.filter(s => !found.includes(s.id)).map(nameOf);
        const meToo = screens().some(isMe);
        const err = Math.max(0, ...Object.values(result.err || {}));
        if (!found.length) msg.innerHTML = `<span class="wc-warn">לא זוהו טלפונים.</span> ודאו שכולם בתמונה, שהבהירות שלהם גבוהה, ושהמכשיר יציב, ונסו שוב.`;
        else {
          msg.innerHTML = (missing.length ? `<span class="wc-warn">לא זוהו: ${missing.map(esc).join(", ")}.</span> ` : `<span class="wc-good">זוהו כל ${found.length} הטלפונים ✓</span> `) +
            `דיוק משוער: ±${err < 0.1 ? "0.1" : err.toFixed(1)} מ"מ. ${err > 1.5 ? "כדאי לסרוק שוב ממרחק קטן יותר / יציב יותר." : ""}` +
            (meToo ? `<br>הטלפון הזה לא יכול לצלם את עצמו: אחרי השמירה, הניחו אותו במקום, בחרו "כיוון במגע" וגררו את התמונה עליו עד שהקווים ממשיכים ישר.` : "");
          bSave.style.display = "";
        }
      } catch (e) { console.error(e); msg.innerHTML = `<span class="wc-warn">הסריקה נכשלה.</span> ${esc(e.message || "")}`; prog.style.display = "none"; }
      bScan.disabled = false; bScan.textContent = "📷 סריקה חוזרת";
    };
    bSave.onclick = () => {
      if (!result?.L) return;
      const patch = {};
      const all = layoutsOf(room.wall.scr), dims = dimsOf(room.wall.scr);
      for (const id in result.L) { all[id] = result.L[id]; patch["scr." + id] = { ...room.wall.scr[id], ...result.L[id], cal: "cam" }; }
      // טלפונים שלא זוהו נשארים, אבל מוזזים יחד עם הקיר
      room.setWall(patch);
      msg.innerHTML = `<span class="wc-good">נשמר ✓</span> בדקו בשלב הבא את המסגרת.`;
      bSave.style.display = "none";
      setTimeout(() => go("frame"), 700);
    };
  }
  function stopCam() { if (cam) { cam.getTracks().forEach(t => t.stop()); cam = null; } }

  // סריקה: כל טלפון מהבהב בתורו (מסך לבן, ואז סימון בפינה השמאלית-עליונה), לפי לוח זמנים בשעון המשותף.
  async function scan(video, ss, onProg) {
    const list = [""];
    for (const s of ss) list.push(s.id + ":w", s.id + ":c");
    list.push("");
    const prev = room.wall.ph || "setup";
    const t0 = Math.round(clock.now() + 2200);
    await room.setWall({ ph: "scan", fl: { t0, slot: SLOT, list } });
    const vw = video.videoWidth, vh = video.videoHeight, k = Math.min(1, 1600 / vw);
    const W = Math.round(vw * k), H = Math.round(vh * k);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    const acc = list.map(() => ({ sum: new Float32Array(W * H), n: 0 }));
    const endT = t0 + list.length * SLOT + 200;
    await new Promise(res => {
      const next = cb => video.requestVideoFrameCallback ? video.requestVideoFrameCallback(cb) : requestAnimationFrame(t => cb(t, null));
      const stepFn = (now, md) => {
        // מתי הפריים צולם בפועל (לפי המצלמה, אם ידוע)
        const tc = md?.captureTime ? clock.atPerf(md.captureTime) : clock.atPerf(now) - 100;
        const f = (tc - t0) / SLOT, i = Math.floor(f), ph = f - i;
        if (i >= 0 && i < list.length && ph > 0.5 && ph < 0.93 && acc[i].n < 4) {
          ctx.drawImage(video, 0, 0, W, H);
          const d = ctx.getImageData(0, 0, W, H).data, a = acc[i].sum;
          for (let p = 0, j = 0; p < a.length; p++, j += 4) a[p] += 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
          acc[i].n++;
        }
        onProg(clamp(f / list.length, 0, 1));
        if (clock.now() > endT) res(); else next(stepFn);
      };
      next(stepFn);
    });
    room.setWall({ ph: prev === "scan" ? "setup" : prev, fl: undefined });
    const avg = i => { const a = acc[i]; if (!a.n) return null; const o = new Float32Array(a.sum.length); for (let p = 0; p < o.length; p++) o[p] = a.sum[p] / a.n; return o; };
    const b0 = avg(0), b1 = avg(list.length - 1);
    if (!b0 && !b1) throw new Error("המצלמה לא צילמה בזמן");
    const base = new Float32Array(W * H);
    for (let p = 0; p < base.length; p++) base[p] = b0 && b1 ? Math.min(b0[p], b1[p]) : (b0 || b1)[p];
    const obs = [], quads = {};
    ss.forEach((s, n) => {
      const fw = avg(1 + n * 2), fc = avg(2 + n * 2);
      if (!fw || !fc) return;
      const dw = new Float32Array(W * H), dc = new Float32Array(W * H);
      for (let p = 0; p < dw.length; p++) { dw[p] = fw[p] - base[p]; dc[p] = fc[p] - base[p]; }
      const f = G.findScreen(dw, W, H);
      if (!f || f.area < 400) return;
      const m = G.findScreen(dc, W, H, f.mask);
      if (!m) return;
      let sx = 0, sy = 0, c = 0;
      for (let p = 0; p < m.mask.length; p++) if (m.mask[p]) { sx += p % W + 0.5; sy += ((p / W) | 0) + 0.5; c++; }
      const quad = G.orderByMarker(f.quad, [sx / c, sy / c], s.e.w, s.e.h);
      if (!quad) return;
      quads[s.id] = quad;
      obs.push({ id: s.id, w: s.e.w, h: s.e.h, img: quad });
    });
    if (!obs.length) return { L: {}, err: {}, quads, base, W, H };
    const sol = G.solveWall(obs);
    if (!sol) throw new Error("החישוב נכשל");
    // "למעלה" בקיר = למעלה בתמונת המצלמה
    const c0 = G.applyH(sol.H, [W / 2, H / 2]), c1 = G.applyH(sol.H, [W / 2, H / 2 - 40]);
    const dims = Object.fromEntries(obs.map(o => [o.id, { w: o.w, h: o.h }]));
    const L = G.alignWall(sol.L, dims, [c1[0] - c0[0], c1[1] - c0[1]]);
    return { L, err: sol.err, quads, base, W, H };
  }
  function drawResult(canvas, r, ss) {
    canvas.width = r.W; canvas.height = r.H;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(r.W, r.H);
    for (let p = 0, j = 0; p < r.base.length; p++, j += 4) { const v = Math.min(255, r.base[p] * 1.6 + 20); img.data[j] = img.data[j + 1] = img.data[j + 2] = v; img.data[j + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    const lw = Math.max(2, r.W / 400);
    for (const s of ss) {
      const q = r.quads[s.id]; if (!q) continue;
      ctx.strokeStyle = colorOf(s); ctx.lineWidth = lw; ctx.fillStyle = colorOf(s) + "55";
      ctx.beginPath(); q.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(q[0][0], q[0][1], lw * 2.5, 0, 7); ctx.fill();
      const cx = q.reduce((a, p) => a + p[0], 0) / 4, cy = q.reduce((a, p) => a + p[1], 0) / 4;
      ctx.font = `800 ${Math.round(r.W / 40)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(nameOf(s), cx, cy);
    }
  }

  // ---------- 4. תמונה ----------
  function vFrame() {
    setPh("align");
    body.innerHTML = `
      <h3>איפה תהיה התמונה?</h3>
      <p class="lead">המלבן הלבן הוא התמונה. היא לא נמתחת לעולם: אם טלפון אחד רחב יותר, החלק העודף שלו פשוט שחור. על הטלפונים רואים עכשיו את הרשת עם המסגרת.</p>
      <div class="wc-opts">
        <button class="wc-opt" data-f="exact"><b>מלבן מדויק <bdi class="ar" dir="ltr"></bdi></b><span>כל התמונה נראית, בלי חיתוך ובלי מתיחה. שטח מסך שמחוץ למלבן - שחור.</span></button>
        <button class="wc-opt" data-f="fill"><b>מילוי כל השטח</b><span>התמונה ממלאת את השטח המשותף הגדול ביותר, ושוליים שלה נחתכים (בלי מתיחה).</span></button>
      </div>
      <div class="wc-ed" style="margin-top:12px;height:min(46vh,420px)"><svg xmlns="http://www.w3.org/2000/svg"></svg></div>
      <div class="wc-tools"><button class="wc-btn sm alt" data-r="-1">↺ סיבוב התמונה</button><button class="wc-btn sm alt" data-r="1">↻</button><button class="wc-btn sm alt" data-r="2">הפוך (180°)</button><span class="sz wc-note" style="margin:0"></span></div>`;
    const svg = body.querySelector("svg");
    const mode = () => room.wall.fr?.mode || "exact";
    const recompute = m => room.setWall({ fr: { ...(room.wall.fr || {}), mode: m } });
    const arTxt = () => { const a = aspectOf(room.wall); for (const [t, v] of [["16:9", 16 / 9], ["4:3", 4 / 3], ["21:9", 21 / 9], ["1:1", 1], ["9:16", 9 / 16], ["3:4", 3 / 4]]) if (Math.abs(a - v) < 0.02) return t; return a.toFixed(2) + ":1"; };
    const draw = () => {
      body.querySelector(".ar").textContent = arTxt();
      body.querySelectorAll("[data-f]").forEach(b => b.classList.toggle("on", b.dataset.f === mode()));
      const b = wallBox(room.wall), fr = frameOf(room.wall), m = Math.max(20, Math.max(b.w, b.h) * 0.12);
      svg.setAttribute("viewBox", `${b.x - m} ${b.y - m} ${b.w + 2 * m} ${b.h + 2 * m}`);
      svg.innerHTML = screens().filter(s => s.e?.s).map(s => `<polygon points="${G.corners(s.e, s.e.w, s.e.h).map(p => p.join(",")).join(" ")}" fill="${colorOf(s)}" fill-opacity=".35" stroke="${colorOf(s)}" stroke-width="0.8"/>`).join("") +
        `<rect x="${fr.x}" y="${fr.y}" width="${fr.w}" height="${fr.h}" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-width="1.2"/>
         <text x="${fr.x + fr.w / 2}" y="${fr.y + fr.h / 2}" font-size="${fr.h * 0.12}" fill="#fff" text-anchor="middle" dominant-baseline="middle" font-weight="800">▲ למעלה</text>`;
      body.querySelector(".sz").innerHTML = `גודל התמונה: כ-<bdi dir="ltr">${(fr.w / 10).toFixed(1)}×${(fr.h / 10).toFixed(1)}</bdi> ס"מ`;
    };
    body.querySelector(".wc-opts").onclick = e => { const b = e.target.closest("[data-f]"); if (b) recompute(b.dataset.f); };
    body.querySelector(".wc-tools").onclick = e => {
      const b = e.target.closest("[data-r]"); if (!b) return;
      const a = +b.dataset.r * Math.PI / 2;
      const Ls = layoutsOf(room.wall.scr), dims = dimsOf(room.wall.scr);
      for (const id in Ls) Ls[id] = G.rotateLayout(Ls[id], a);
      const out = G.normalizeOrigin(Ls, dims);
      const patch = {};
      for (const id in out) patch["scr." + id] = { ...room.wall.scr[id], ...out[id] };
      room.setWall(patch);
    };
    body.appendChild(foot("calib", () => go("play"), "הפעלה ▶"));
    draw();
    return { update: draw };
  }

  // ---------- 5. הפעלה ----------
  function vPlay() {
    setPh("play");
    body.innerHTML = `
      <h3>המסך הענק פועל ▶</h3>
      <p class="lead">${playLead || "כל הטלפונים מציגים עכשיו את השידור, מסונכרנים לאותו פריים. ניגון, השהיה ודילוג - מהנגן במכשיר הזה (סגרו את החלון הזה). אם השידור עוד לא התחיל, יוצג עליהם מסך המתנה."}</p>
      <div class="xtra"></div>
      <div class="wc-card"><div class="wc-row" style="justify-content:space-between"><b>מצב הטלפונים</b><span class="wc-note" style="margin:0">סטייה = כמה הטלפון לפני/אחרי (באלפיות שנייה)</span></div><div class="wc-list" style="margin-top:10px"></div></div>
      ${transport ? `<div class="wc-card wc-row" style="justify-content:center"><button class="wc-btn alt" data-t="back">↺ 10</button><button class="wc-btn" data-t="toggle">⏯ ניגון / השהיה</button><button class="wc-btn alt" data-t="fwd">10 ↻</button>${transport.live ? `<button class="wc-btn alt" data-t="live">● ${transport.liveLabel || "לשידור החי"}</button>` : ""}</div>` : ""}
      <div class="wc-row"><button class="wc-btn alt" data-test>⏱ בדיקת סנכרון</button><button class="wc-btn alt" data-stop>עצירת המסך הענק</button></div>`;
    const list = body.querySelector(".wc-list");
    const upd = () => {
      const ss = screens();
      list.innerHTML = ss.length ? ss.map(s => {
        const d = s.m.d, st = s.m.st;
        const ok = st === "play" && d != null && Math.abs(d) <= 15, mid = st === "play" && d != null && Math.abs(d) <= 40;
        const col = st !== "play" ? "#9aa8bd33" : ok ? "#35d07f33" : mid ? "#ffb02033" : "#ff4d6d33";
        return `<div class="wc-item" data-id="${s.id}">
          <span class="wc-sw" style="background:${colorOf(s)}">${(s.e?.c ?? 0) + 1}</span><b>${esc(nameOf(s))}</b>
          <span class="meta"><span class="wc-sync" style="background:${col}">${st === "play" && d != null ? (d > 0 ? "+" : "") + d + " ms" : st === "wait" ? "טוען..." : st === "ready" ? "מוכן" : "—"}</span> שעון ±${s.m.ce ?? "?"}ms${s.e?.fine ? ` · כוונון ${s.e.fine > 0 ? "+" : ""}${s.e.fine}` : ""}</span>
          <button class="wc-btn sm alt" data-snd>${s.e?.snd ? "🔊" : "🔇"}</button>
          <button class="wc-btn sm alt" data-fine="-10">−10</button><button class="wc-btn sm alt" data-fine="10">+10</button>
        </div>`;
      }).join("") : `<div class="wc-empty">אין טלפונים מחוברים</div>`;
    };
    list.onclick = e => {
      const it = e.target.closest(".wc-item"); if (!it) return;
      const id = it.dataset.id, e0 = room.wall.scr?.[id]; if (!e0) return;
      if (e.target.closest("[data-snd]")) room.setWall({ ["scr." + id]: { ...e0, snd: !e0.snd } });
      const f = e.target.closest("[data-fine]"); if (f) room.setWall({ ["scr." + id]: { ...e0, fine: (e0.fine || 0) + +f.dataset.fine } });
    };
    if (playExtra) { const off = playExtra(body.querySelector(".xtra")); if (typeof off === "function") offs.push(off); }
    body.querySelector("[data-test]").onclick = () => go("calib");
    body.querySelectorAll("[data-t]").forEach(b => b.onclick = () => ({ back: () => transport.skip(-10), fwd: () => transport.skip(10), toggle: () => transport.toggle(), live: () => transport.live() })[b.dataset.t]());
    body.querySelector("[data-stop]").onclick = () => go("connect");
    const t = setInterval(upd, 1500); offs.push(() => clearInterval(t));
    upd();
    return { update: upd };
  }

  const refresh = () => { adopt(); view?.update?.(); };
  offs.push(room.on("members", refresh), room.on("wall", () => view?.update?.()));
  const close = () => {
    stopCam();
    offs.forEach(f => f());
    root.remove();
    openCtl = null;
    onClose?.();
  };
  root.querySelector(".wc-x").onclick = close;
  renderSteps();
  go(step);
  adopt();
  openCtl = { close, go };
  return openCtl;
}

async function hasCamera() {
  try { return !!navigator.mediaDevices?.getUserMedia && (await navigator.mediaDevices.enumerateDevices()).some(d => d.kind === "videoinput"); }
  catch (e) { return false; }
}

let qrP = null;
function loadQr() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  return qrP ||= new Promise((res, rej) => { const s = document.createElement("script"); s.src = QR_URL; s.onload = () => res(window.qrcode); s.onerror = rej; document.head.appendChild(s); });
}
