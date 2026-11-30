// =====================================================================
//  נגן מסונכרן למסך הגדול.
//  מציג את התוכן שנבחר בחדר (room.wall.src) ומיישר אותו לציר הזמן של החדר (room.target):
//     abs = מיקום על ציר הזמן באלפיות שנייה (0 = תחילת התוכן).
//  • וידאו (mp4 / webm / m3u8): תיקון 10 פעמים בשנייה לפי הפריים שמוצג בפועל, בשינוי מהירות זעיר;
//    קפיצה רק כשהפער גדול. וידאו שנגמר מתחיל מחדש (לולאה) - אצל כולם באותו רגע.
//  • "תמונת בדיקה": סצנה וקטורית (SVG) שמצוירת לפי השעון המשותף - חדה בכל גודל, בלי טעינה.
//  • נתקע אחד - כולם מחכים (room.requestHold), וממשיכים יחד.
// =====================================================================
import { clock } from "../kupa-rashit/clock.js?v=20261129a";

const HLS_URL = "https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js";
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let hlsP = null;
const loadHls = () => window.Hls ? Promise.resolve(window.Hls) : (hlsP ||= new Promise((res, rej) => {
  const s = document.createElement("script"); s.src = HLS_URL; s.onload = () => res(window.Hls); s.onerror = rej; document.head.appendChild(s);
}));

export const srcKey = s => !s ? "" : s.kind === "demo" ? "demo" : "v:" + (s.url || "");

function injectCss() {
  if (document.getElementById("bs-sync-css")) return;
  const st = document.createElement("style");
  st.id = "bs-sync-css";
  st.textContent = `
  .bsp{position:absolute;inset:0;overflow:hidden;background:#000}
  .bsp video{position:absolute;inset:0;width:100%;height:100%;object-fit:var(--kp-fit,contain);background:#000}
  .bsp svg.demo{position:absolute;inset:0;width:100%;height:100%;display:block}
  .bsp .msg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#000b;color:#fff;border-radius:12px;padding:8px 14px;font:600 14px system-ui,sans-serif;text-align:center;display:none;max-width:90%}
  .bsp.err .msg{display:block}`;
  document.head.appendChild(st);
}

export class SyncPlayer {
  /**
   * box: אלמנט שבתוכו מציגים. room: החדר.
   * opts.report: האם המכשיר הזה מדווח לחדר (מסכים כן; תצוגה מקדימה אצל השולט - לא)
   * opts.onAspect(ar): נקרא כשמתגלה יחס הרוחב-גובה של התוכן
   * opts.fit(): "contain" / "cover" (לתמונת הבדיקה)
   */
  constructor(box, room, opts = {}) {
    injectCss();
    this.room = room; this.o = opts;
    this.root = document.createElement("div");
    this.root.className = "bsp";
    this.root.innerHTML = `<div class="msg"></div>`;
    box.appendChild(this.root);
    this.el = { video: { muted: true } };   // לפני שיש וידאו (startScreen משנה muted)
    this.fine = 0;            // כוונון עדין (ms, חיובי = להציג מאוחר יותר)
    this.blocked = false;
    this.syncDiff = null;     // סטייה בשניות (חיובי = מאחור)
    this.playLat = 80;
    this.key = "";
    this.offs = [room.on("wall", () => this.load()), room.on("state", () => this.tick())];
    this.timer = setInterval(() => this.tick(), 100);
    this.load();
  }

  report(p, urgent) { if (this.o.report) this.room.report(p, urgent); }
  error(t) { this.root.classList.toggle("err", !!t); this.root.querySelector(".msg").textContent = t || ""; }

  load() {
    const src = this.room.wall?.src || { kind: "demo" };
    const k = srcKey(src);
    if (k === this.key) return;
    this.key = k;
    this.unload();
    this.syncedOnce = false;
    this.error("");
    if (src.kind === "demo") return this.loadDemo();
    this.loadVideo(src);
  }
  unload() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.startT); this.startT = null;
    if (this.hls) { try { this.hls.destroy(); } catch (e) {} this.hls = null; }
    const v = this.el.video;
    if (v instanceof HTMLVideoElement) { v.pause(); v.removeAttribute("src"); try { v.load(); } catch (e) {} v.remove(); }
    this.demo?.svg.remove(); this.demo = null;
    this.el = { video: { muted: v?.muted ?? true } };
    this.lastFrame = null;
  }

  // ---------------- וידאו ----------------
  async loadVideo(src) {
    const key = this.key, muted = this.el.video.muted !== false;
    const v = document.createElement("video");
    v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", "");
    v.preload = "auto"; v.muted = muted; v.crossOrigin = null;
    this.root.prepend(v);
    this.el = { video: v };
    v.addEventListener("loadedmetadata", () => { if (v.videoWidth && v.videoHeight) this.o.onAspect?.(v.videoWidth / v.videoHeight); this.tick(); });
    v.addEventListener("waiting", () => { if (!v.paused && !v.seeking) this.waitSince ||= performance.now(); });
    v.addEventListener("playing", () => { this.waitSince = 0; });
    v.addEventListener("seeking", () => { this.waitSince = 0; this.lastFrame = null; });
    v.addEventListener("error", () => this.error("לא הצלחתי לטעון את הווידאו"));
    if (v.requestVideoFrameCallback) {
      const cb = (now, md) => {
        if (this.el.video !== v) return;
        if (md && md.mediaTime != null) this.lastFrame = { media: md.mediaTime, disp: md.expectedDisplayTime || now };
        if (this.playCalledAt) { this.playLat = clamp(0.7 * this.playLat + 0.3 * (performance.now() - this.playCalledAt), 20, 600); this.playCalledAt = 0; }
        v.requestVideoFrameCallback(cb);
      };
      v.requestVideoFrameCallback(cb);
    }
    const url = src.url || "";
    if (/\.m3u8(\?|$)/i.test(url) && !v.canPlayType("application/vnd.apple.mpegurl")) {
      try {
        const Hls = await loadHls();
        if (key !== this.key) return;
        if (!Hls.isSupported()) throw new Error("hls");
        const h = this.hls = new Hls({ maxBufferLength: 40, backBufferLength: 30, startLevel: -1, capLevelToPlayerSize: true });
        h.on(Hls.Events.ERROR, (e, d) => { if (d.fatal) { if (d.type === "networkError") h.startLoad(); else if (d.type === "mediaError") h.recoverMediaError(); else this.error("שגיאה בניגון"); } });
        h.loadSource(url); h.attachMedia(v);
      } catch (e) { this.error("הדפדפן לא תומך בסוג הווידאו הזה"); }
    } else v.src = url;
  }
  duration() { const d = this.el.video.duration; return isFinite(d) && d > 0 ? d : null; }
  bufferAhead() {
    const v = this.el.video, b = v.buffered, t = v.currentTime;
    for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.05 && b.end(i) >= t) return b.end(i) - t;
    return 0;
  }
  shownPos() {
    const v = this.el.video, f = this.lastFrame, t = performance.now();
    if (f && !v.paused && !v.seeking && t - f.disp < 250 && t - f.disp > -100) return f.media + (t - f.disp) / 1000 * v.playbackRate;
    return v.currentTime;
  }
  /** abs (ms על ציר הזמן) -> מיקום בווידאו (שניות). התוכן חוזר על עצמו בלולאה */
  posOf(abs, d) {
    const s = Math.max(0, abs) / 1000;
    if (this.room.wall?.src?.loop === false) return Math.min(s, d - 0.05);
    return s % d;
  }
  play() {
    const v = this.el.video;
    this.playCalledAt = performance.now();
    const p = v.play();
    p?.catch?.(e => {
      if (e?.name !== "NotAllowedError") return;
      // בלי מגע משתמש אסור לנגן עם קול - מנגנים בשקט, והקול יחזור בהקשה
      if (!v.muted) { v.muted = true; v.play().catch(() => { this.blocked = true; }); this.blocked = true; }
      else this.blocked = true;
    });
  }

  tick() {
    const room = this.room, v = this.el.video;
    if (this.demo) return;
    if (!(v instanceof HTMLVideoElement)) return;
    const T = room.target(clock.now());
    if (!T) { if (!v.paused) v.pause(); return; }
    const d = this.duration();
    if (d == null || v.readyState < 1) { this.report({ st: "wait", rd: 0 }); return; }
    const want = this.posOf(T.abs - this.fine, d);
    const now = clock.now();

    if (!T.play) {
      if (!v.paused) v.pause();
      v.playbackRate = T.rate || 1;
      if (!v.seeking && Math.abs(v.currentTime - want) > 0.03) v.currentTime = want;
      const ready = !v.seeking && v.readyState >= 3 && Math.abs(v.currentTime - want) < 0.1 && this.bufferAhead() >= Math.min(2, d - want - 0.1);
      this.report({ st: ready ? "ready" : "wait", rd: ready ? room.st.v : 0 });
      if (T.startAt) {
        const lead = T.startAt - now - this.playLat;
        if (lead < 400 && !this.startT) this.startT = setTimeout(() => { this.startT = null; this.play(); }, Math.max(0, lead));
      }
      this.syncDiff = 0;
      return;
    }
    clearTimeout(this.startT); this.startT = null;
    const rate0 = T.rate || 1;
    if (v.paused && !v.ended) this.play();
    if (v.seeking) { this.report({ st: "wait" }); return; }

    // נתקעתי - עוצרים את כולם באותה נקודה
    if (this.o.report && this.waitSince && performance.now() - this.waitSince > 350 && this.syncedOnce && now - room.st.t0 > 1500) {
      this.waitSince = 0;
      room.requestHold(T.abs - (this.syncDiff || 0) * 1000);
      this.report({ st: "wait" });
      return;
    }

    const cur = this.shownPos();
    let diff = want - cur;                         // חיובי = אנחנו מאחור
    if (diff > d / 2) diff -= d; else if (diff < -d / 2) diff += d;   // מעבר סוף->התחלה בלולאה
    this.syncDiff = diff;
    if (Math.abs(diff) > 1.2 || (v.ended && T.play)) {
      v.currentTime = Math.min(d - 0.05, (want + 0.25) % d);
      v.playbackRate = rate0;
      if (v.paused) this.play();
      this.report({ st: "wait" });
      return;
    }
    let rate = rate0;
    if (Math.abs(diff) > 0.004) rate = rate0 * (1 + clamp(diff * 0.9, Math.abs(diff) > 0.25 ? -0.25 : -0.1, Math.abs(diff) > 0.25 ? 0.25 : 0.1));
    if (rate > rate0 && this.bufferAhead() < 0.5) rate = rate0;
    if (Math.abs(v.playbackRate - rate) > 0.0015) v.playbackRate = rate;
    if (Math.abs(diff) < 0.06) this.syncedOnce = true;
    this.report({ st: this.syncedOnce ? "play" : "wait", rd: 0 });
    this.report({ d: Math.round(diff * 1000) }, false);
  }

  // ---------------- תמונת בדיקה ----------------
  loadDemo() {
    const W = 1600, H = 900;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "demo");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    let grid = "";
    for (let x = 0; x <= W; x += 50) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${x % 200 ? "#ffffff14" : "#ffffff33"}" stroke-width="${x % 200 ? 1 : 2}"/>`;
    for (let y = 0; y <= H; y += 50) grid += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${y % 200 ? "#ffffff14" : "#ffffff33"}" stroke-width="${y % 200 ? 1 : 2}"/>`;
    const bars = ["#ff4d6d", "#ffb020", "#facc15", "#35d07f", "#2dd4bf", "#3fa9f5", "#a66cff", "#f472b6"]
      .map((c, i) => `<rect x="${i * W / 8}" y="${H - 60}" width="${W / 8}" height="60" fill="${c}"/>`).join("");
    svg.innerHTML = `
      <defs>
        <radialGradient id="bsg" cx="30%" cy="20%" r="90%"><stop offset="0" stop-color="#26406e"/><stop offset=".6" stop-color="#101a2e"/><stop offset="1" stop-color="#070b14"/></radialGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#bsg)"/>
      ${grid}
      <line x1="0" y1="0" x2="${W}" y2="${H}" stroke="#ffcc33" stroke-width="3" opacity=".7"/>
      <line x1="${W}" y1="0" x2="0" y2="${H}" stroke="#ff5fa2" stroke-width="3" opacity=".7"/>
      <circle cx="${W / 2}" cy="${H / 2}" r="${H * 0.42}" fill="none" stroke="#35d07f" stroke-width="4" opacity=".8"/>
      <circle cx="${W / 2}" cy="${H / 2}" r="${H * 0.25}" fill="none" stroke="#35d07f" stroke-width="2" opacity=".5"/>
      <rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="none" stroke="#fff" stroke-width="12"/>
      ${bars}
      <g class="hand"><line x1="${W / 2}" y1="${H / 2}" x2="${W / 2}" y2="${H / 2 - H * 0.4}" stroke="#fff" stroke-width="10" stroke-linecap="round"/></g>
      <circle class="ball" r="46" fill="#ffb020" stroke="#fff" stroke-width="6"/>
      <rect class="sweep" x="0" y="0" width="14" height="${H - 60}" fill="#fff"/>
      <text x="${W / 2}" y="120" text-anchor="middle" font-size="84" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">מסך גדול</text>
      <text class="clk" x="${W / 2}" y="${H / 2 + 70}" text-anchor="middle" font-size="200" font-weight="800" fill="#fff" font-family="ui-monospace,Menlo,monospace" style="paint-order:stroke" stroke="#0009" stroke-width="14">00:00.00</text>
      <text x="40" y="80" font-size="44" font-weight="800" fill="#fff" font-family="system-ui">▲ למעלה</text>`;
    this.root.prepend(svg);
    const q = s => svg.querySelector(s);
    this.demo = { svg, hand: q(".hand"), ball: q(".ball"), sweep: q(".sweep"), clk: q(".clk") };
    this.o.onAspect?.(W / H);
    const draw = ts => {
      if (!this.demo || this.demo.svg !== svg) return;
      svg.setAttribute("preserveAspectRatio", this.o.fit?.() === "cover" ? "xMidYMid slice" : "xMidYMid meet");
      const T = this.room.target(clock.atPerf(ts + 16));
      if (T) {
        const t = Math.max(0, T.abs - this.fine);
        const P = 3000, f = (t % P) / P;
        this.demo.sweep.setAttribute("x", (f * (W - 14)).toFixed(1));
        this.demo.hand.setAttribute("transform", `rotate(${((t / 1000) * 36) % 360} ${W / 2} ${H / 2})`);
        const bx = 60 + Math.abs(((t / 2300) % 2) - 1) * (W - 120), by = 60 + Math.abs(((t / 1700) % 2) - 1) * (H - 180);
        this.demo.ball.setAttribute("cx", bx.toFixed(1)); this.demo.ball.setAttribute("cy", by.toFixed(1));
        const m = Math.floor(t / 60000), s = Math.floor(t / 1000) % 60, cs = Math.floor(t / 10) % 100;
        this.demo.clk.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
        const st = T.play ? "play" : "ready";
        this.report({ st, rd: T.play ? 0 : this.room.st.v });
        this.report({ d: 0 }, false);
        this.syncDiff = 0;
      }
      this.raf = requestAnimationFrame(draw);
    };
    this.raf = requestAnimationFrame(draw);
  }

  destroy() {
    this.dead = true;
    clearInterval(this.timer);
    this.offs.forEach(f => f());
    this.unload();
    this.root.remove();
  }
}
