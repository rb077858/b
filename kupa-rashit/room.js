// =====================================================================
//  חדר צפייה משותפת ב-Firestore  (kr_rooms/{rid}, וכל משתתף ב-kr_rooms/{rid}/m/{mid})
//
//  ציר הזמן של החדר (st) קובע מה צריך להיות על המסך אצל כולם, בכל רגע:
//     play=true :  הרגע המוצג = a0 + (שעון - t0) * r
//     play=false:  עומדים על a0  (השהיה, או "המתנה" אם מישהו נתקע)
//  רק יוצר הקישור (host) משנה את הציר: ניגון/השהיה, דילוג, גלילה, מהירות, השהיה מהשידור.
//  כשמשתתף כלשהו נתקע - הציר נעצר לכולם באותה נקודה (hold), כולם טוענים מראש,
//  וכשכולם מוכנים, ממשיכים יחד ברגע מתואם מראש בשעון המשותף (clock.js).
// =====================================================================
import { clock } from "./clock.js?v=20261129a";

let FB = null;
export async function fb() {
  if (FB) return FB;
  const cfg = await import("../firebase/config.js?v=20261101h");
  const fs = await import(`${cfg.SDK}/firebase-firestore.js`);
  return (FB = { db: cfg.db, ...fs });
}

const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
export const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => ABC[x % ABC.length]).join("");
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

export const FRESH_MS = 25000;     // משתתף שלא דיווח 25 שניות - כבר לא נחשב
const BEAT_MS = 6000;
const HOLD_MAX_MS = 20000;         // לא מחכים יותר מזה למשתתף איטי
const START_LEAD_MS = 900;         // התחלה מתואמת: כולם מתחילים יחד בעוד 0.9 שנייה

const timeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);

export const myName = () => store.get("kr-name", "") || "";
export const setMyName = n => store.set("kr-name", String(n || "").slice(0, 40));

export class Room {
  /** יצירת חדר חדש. st: { play, a0, t0?, r? } */
  static async create({ st, wall = null, name = myName() }) {
    const F = await fb();
    const rid = rnd(14), mid = rnd(12);
    const now = clock.now();
    await timeout(F.setDoc(F.doc(F.db, "kr_rooms", rid), {
      k: "watch", host: mid, hn: name || "", c: F.serverTimestamp(),
      exp: F.Timestamp.fromMillis(Date.now() + 3 * 864e5),
      st: { v: 1, play: !!st.play, t0: st.t0 ?? now, a0: st.a0, r: st.r ?? 1, hold: null, end: false },
      w: wall || {}
    }), 8000, "no connection");
    store.set("kr-room-" + rid, { mid, host: true, at: Date.now() });
    const r = new Room(rid, mid, "host");
    try { await r.open(); } catch (e) { r.leave(true); throw e; }
    return r;
  }

  /** הצטרפות לחדר קיים (יוצר החדר שחוזר מאותו דפדפן מקבל בחזרה שליטה) */
  static async join(rid, role = "viewer") {
    const saved = store.get("kr-room-" + rid, null);
    const mid = saved?.mid || rnd(12);
    store.set("kr-room-" + rid, { mid, host: !!saved?.host, at: Date.now() });
    const r = new Room(rid, mid, saved?.host ? "host" : role);
    try { await r.open(); } catch (e) { r.leave(true); throw e; }
    return r;
  }

  constructor(rid, mid, role) {
    this.rid = rid; this.mid = mid; this.role = role;
    this.isHost = role === "host";
    this.members = new Map();
    this.me = { role, n: myName() };
    this.h = {};
    this.unsubs = [];
    this.lastBeat = 0;
    this.dirty = false;
  }
  on(ev, fn) { (this.h[ev] ||= new Set()).add(fn); return () => this.h[ev].delete(fn); }
  emit(ev, x) { this.h[ev]?.forEach(fn => { try { fn(x); } catch (e) { console.error(e); } }); }

  async open() {
    const F = this.F = await fb();
    this.ref = F.doc(F.db, "kr_rooms", this.rid);
    this.mref = F.doc(F.db, "kr_rooms", this.rid, "m", this.mid);
    await new Promise((res, rej) => {
      let first = true;
      setTimeout(() => { if (first) { first = false; rej(new Error("no connection")); } }, 12000);
      this.unsubs.push(F.onSnapshot(this.ref, snap => {
        if (!snap.exists()) {
          if (snap.metadata.fromCache) return;
          if (first) { first = false; rej(new Error("missing")); } else this.emit("gone");
          return;
        }
        const d = snap.data();
        if (this.isHost && d.host !== this.mid) { this.isHost = false; this.role = this.me.role = "viewer"; }
        this.doc = d;
        this.st = d.st;
        this.wall = d.w || {};
        this.emit("state", this.st);
        this.emit("wall", this.wall);
        if (first) { first = false; res(); }
      }, err => { if (first) { first = false; rej(err); } }));
    });
    this.unsubs.push(F.onSnapshot(F.collection(this.ref, "m"), qs => {
      const m = new Map();
      qs.forEach(d => m.set(d.id, d.data()));
      this.members = m;
      this.emit("members", m);
    }, () => {}));
    this.me.role = this.role;
    await this.beat(true);
    this.timer = setInterval(() => this.loop(), 500);
    this.onHide = () => this.leave(true);
    window.addEventListener("pagehide", this.onHide);
    // אם אין שרת זמן זמין - מודדים מול Firestore עצמו
    clock.first?.then(() => { if (clock.error() > 150) this.fsClock(); });
  }

  // ---------- ציר הזמן ----------
  /** מה צריך להיות על המסך ברגע now (שעון משותף) */
  target(now = clock.now()) {
    const st = this.st;
    if (!st || st.end) return null;
    if (!st.play) return { abs: st.a0, play: false, hold: st.hold || null, rate: st.r || 1 };
    const dt = now - st.t0;
    if (dt < 0) return { abs: st.a0, play: false, startAt: st.t0, rate: st.r || 1 };
    return { abs: st.a0 + dt * (st.r || 1), play: true, rate: st.r || 1 };
  }

  /** שינוי של יוצר הקישור: מגיע לכולם */
  control({ play, abs, rate }) {
    if (!this.isHost || !this.st) return;
    const cur = this.st, now = clock.now();
    const r = rate ?? cur.r ?? 1;
    const st = { v: (cur.v || 0) + 1, play: !!play, t0: play ? now + 450 : now, a0: abs, r, hold: null, end: false };
    this.st = st;
    this.emit("state", st);
    this.F.updateDoc(this.ref, { st }).catch(e => console.warn("room control", e));
  }

  /** נתקעתי - עוצרים את כולם בנקודה שבה אני עומד */
  async requestHold(abs) {
    const seen = this.st;
    if (!seen || !seen.play || seen.end) return false;
    const F = this.F, now = clock.now();
    try {
      return await F.runTransaction(F.db, async tx => {
        const s = await tx.get(this.ref);
        const cur = s.data()?.st;
        if (!cur || !cur.play || cur.v !== seen.v || cur.end) return false;
        tx.update(this.ref, { st: { ...cur, v: cur.v + 1, play: false, a0: abs, t0: now, hold: { by: this.mid, n: this.me.n || "", at: now } } });
        return true;
      });
    } catch (e) { return false; }
  }

  async resume() {
    const seen = this.st, F = this.F;
    if (!seen?.hold) return;
    try {
      await F.runTransaction(F.db, async tx => {
        const s = await tx.get(this.ref);
        const cur = s.data()?.st;
        if (!cur || cur.v !== seen.v || !cur.hold || cur.play) return;
        tx.update(this.ref, { st: { ...cur, v: cur.v + 1, play: true, t0: clock.now() + START_LEAD_MS, hold: null } });
      });
    } catch (e) {}
  }

  /** יוצר הקישור סוגר את החדר - כולם ממשיכים לבד */
  end() {
    if (!this.isHost || !this.st) return;
    this.F.updateDoc(this.ref, { "st.end": true }).catch(() => {});
  }

  // ---------- משתתפים ----------
  fresh(m) { return m && clock.now() - (m.seen || 0) < FRESH_MS; }
  active() {
    return [...this.members.entries()].filter(([, m]) => this.fresh(m) && ["play", "ready", "wait"].includes(m.st));
  }
  /** מי מחליט על המשך אחרי המתנה: יוצר הקישור, ואם הוא לא מחובר - המשתתף עם המזהה הקטן */
  coordinator() {
    if (this.isHost) return true;
    const host = this.members.get(this.doc?.host);
    if (this.fresh(host)) return false;
    const ids = [...this.members.entries()].filter(([, m]) => this.fresh(m)).map(([id]) => id).sort();
    return ids[0] === this.mid;
  }

  loop() {
    if (Date.now() - this.lastBeat > BEAT_MS || (this.dirty && Date.now() - this.lastBeat > 250)) this.beat();
    const st = this.st;
    if (!st || st.play || !st.hold || st.end || !this.coordinator()) return;
    const waited = clock.now() - st.hold.at;
    const act = this.active();
    const ready = act.length > 0 && act.every(([, m]) => m.rd === st.v);
    if ((ready && waited > 500) || waited > HOLD_MAX_MS) this.resume();
  }

  /** עדכון הסטטוס שלי. שינוי במצב נשלח מיד, מספרים (סטייה וכו') - עם הדופק הבא */
  report(patch, urgent) {
    let changed = false;
    for (const k in patch) if (this.me[k] !== patch[k] && JSON.stringify(this.me[k]) !== JSON.stringify(patch[k])) { this.me[k] = patch[k]; changed = true; }
    if (changed && urgent !== false) this.dirty = true;
  }
  async beat() {
    if (!this.mref || this.left) return;
    this.lastBeat = Date.now();
    this.dirty = false;
    const data = { ...this.me, seen: Math.round(clock.now()), ce: Math.round(Math.min(clock.error(), 99999)) };
    for (const k in data) if (data[k] === undefined) delete data[k];
    try { await this.F.setDoc(this.mref, data, { merge: true }); } catch (e) {}
  }

  async fsClock() {
    const F = this.F;
    for (let i = 0; i < 5; i++) {
      try {
        const a = performance.now();
        await F.setDoc(this.mref, { sn: F.serverTimestamp() }, { merge: true });
        const b = performance.now();
        let s; try { s = await F.getDocFromCache(this.mref); } catch (e) { s = await F.getDoc(this.mref); }
        const t = s.data()?.sn;
        if (t?.seconds != null) clock.add(t.seconds * 1000 + t.nanoseconds / 1e6, a, b, "firestore");
      } catch (e) { return; }
      await new Promise(r => setTimeout(r, 200));
    }
  }

  // ---------- מסך ענק ----------
  /** עדכון שדות של המסך הענק. patch: { "scr.<mid>": {...}, fr: {...}, ph: "..." } */
  setWall(patch) {
    const up = {};
    for (const k in patch) up["w." + k] = patch[k] === undefined ? this.F.deleteField() : patch[k];
    // החלה מקומית מיידית
    for (const k in patch) {
      const path = k.split("."); let o = this.wall;
      for (let i = 0; i < path.length - 1; i++) o = o[path[i]] ||= {};
      if (patch[k] === undefined) delete o[path.at(-1)]; else o[path.at(-1)] = patch[k];
    }
    this.emit("wall", this.wall);
    return this.F.updateDoc(this.ref, up).catch(e => console.warn("wall", e));
  }
  kick(mid) { return this.F.deleteDoc(this.F.doc(this.ref, "m", mid)).catch(() => {}); }

  leave(quiet) {
    if (this.left) return;
    this.left = true;
    clearInterval(this.timer);
    this.unsubs.forEach(u => u());
    window.removeEventListener("pagehide", this.onHide);
    if (this.mref) this.F.deleteDoc(this.mref).catch(() => {});
    if (!quiet) this.emit("left");
  }
}
