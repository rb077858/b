// =====================================================================
//  שעון משותף מדויק (ברמת אלפיות שנייה) לצפייה משותפת ולמסך הענק.
//  כמו NTP: שולחים כמה בקשות קטנות לשרת זמן, מודדים כמה זמן לקח הלוך-חזור,
//  ולוקחים את הדגימה המהירה ביותר (בה אי-הוודאות הכי קטנה).
//  • מבוסס על performance.now() - שעון מונוטוני שלא קופץ כשהמכשיר מתקן את השעה.
//  • שרת הזמן של Akamai מחזיר אלפיות שנייה ומתיר גישה מדפדפן (CORS + Timing-Allow-Origin),
//    כך שאפשר למדוד בדיוק את רגע השליחה וההגעה (Resource Timing) בלי זמן החיבור.
//  • גיבוי: worldtimeapi, ובסוף - Firestore (נמדד מתוך room.js).
// =====================================================================

const perfEpoch = () => performance.timeOrigin + performance.now();
const DRIFT = 0.00005;      // הנחה שמרנית: שעון מכשיר זז עד 50 מיקרו-שנייה בשנייה

const SOURCES = [
  {
    name: "akamai",
    url: () => `https://time.akamai.com/?iso&ms&r=${Math.random().toString(36).slice(2, 8)}`,
    parse: t => Date.parse(t.trim()) + 0.5          // הערך חתוך לאלפית - האמצע
  },
  {
    name: "worldtimeapi",
    url: () => `https://worldtimeapi.org/api/timezone/Etc/UTC?r=${Math.random().toString(36).slice(2, 8)}`,
    parse: t => Date.parse(JSON.parse(t).utc_datetime) + 0.5
  }
];

class SharedClock {
  constructor() {
    this.off = Date.now() - perfEpoch();   // עד שיש מדידה: שעון המכשיר
    this.err = Infinity;
    this.samples = [];
    this.source = "device";
    this.listeners = new Set();
    this.started = false;
    try { performance.setResourceTimingBufferSize?.(400); } catch (e) {}
  }

  /** זמן שרת עכשיו (אלפיות שנייה מאז 1970, עם שברים) */
  now() { return perfEpoch() + this.off; }
  /** זמן שרת שמתאים לחותמת של performance.now() */
  atPerf(p) { return performance.timeOrigin + p + this.off; }
  /** חותמת performance.now() שמתאימה לזמן שרת */
  perfAt(serverMs) { return serverMs - this.off - performance.timeOrigin; }
  /** אי-הוודאות הנוכחית (אלפיות שנייה) */
  error() {
    const best = this.best;
    return best ? best.err + (performance.now() - best.at) * DRIFT : Infinity;
  }
  get ready() { return this.error() < 250; }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  /**
   * מוסיף מדידה. a,b = זמני performance.now() של יציאת הבקשה והגעת התשובה.
   * השרת קבע את השעה איפשהו ביניהם - לכן הטעות המקסימלית היא חצי מהטווח.
   */
  add(serverMs, a, b, source) {
    if (!isFinite(serverMs) || !(b >= a)) return;
    const mid = (a + b) / 2;
    const off = serverMs - (performance.timeOrigin + mid);
    const err = (b - a) / 2 + 1;
    this.samples.push({ off, err, at: b, source });
    if (this.samples.length > 40) this.samples.shift();
    this.pick();
  }
  pick() {
    const t = performance.now();
    let best = null, score = Infinity;
    for (const s of this.samples) {
      const sc = s.err + (t - s.at) * DRIFT;
      if (sc < score) { score = sc; best = s; }
    }
    if (!best) return;
    const prev = this.off;
    this.best = best;
    this.off = best.off;
    this.err = score;
    this.source = best.source;
    if (Math.abs(prev - this.off) > 0.5) this.listeners.forEach(fn => { try { fn(this); } catch (e) {} });
  }

  async sampleHttp(src) {
    const url = src.url();
    const t0 = performance.now();
    const r = await fetch(url, { cache: "no-store", credentials: "omit", mode: "cors" });
    const txt = await r.text();
    const t3 = performance.now();
    if (!r.ok) throw new Error(r.status);
    const server = src.parse(txt);
    if (!isFinite(server)) throw new Error("parse");
    let a = t0, b = t3;
    const e = performance.getEntriesByName(url).pop();
    if (e && e.requestStart > 0 && e.responseStart >= e.requestStart) { a = e.requestStart; b = e.responseStart; }
    this.add(server, a, b, src.name);
    return (b - a) / 2;
  }

  async burst(n) {
    for (const src of SOURCES) {
      let ok = 0;
      for (let i = 0; i < n; i++) {
        try { await this.sampleHttp(src); ok++; } catch (e) { if (!ok && i >= 1) break; }
        await new Promise(r => setTimeout(r, 90));
      }
      if (ok) return true;
    }
    return false;
  }

  /** מתחיל למדוד: פרץ של דגימות, ואז רענון תקופתי */
  start() {
    if (this.started) return this.first;
    this.started = true;
    this.first = this.burst(8);
    setInterval(() => { if (document.visibilityState !== "hidden") this.burst(3); }, 60e3);
    document.addEventListener("visibilitychange", () => {
      // אחרי שינה, חלק מהדפדפנים עוצרים את performance.now - מודדים מחדש
      if (document.visibilityState === "visible") { this.samples = []; this.best = null; this.burst(5); }
    });
    return this.first;
  }
}

export const clock = new SharedClock();
