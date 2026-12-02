// =====================================================================
//  הגרלה - reembir.com/b/hagrala
//  משותף לכל הדפים: Firebase, התחברות אנונימית, ערכות צבע, פרסים, קונפטי
// =====================================================================
import { app, db, SDK } from "../firebase/config.js?v=20261101h";

const { getAuth, signInAnonymously, onAuthStateChanged } = await import(`${SDK}/firebase-auth.js`);
export const fs = await import(`${SDK}/firebase-firestore.js`);
export { db };
export const auth = getAuth(app);

// כל מכשיר מקבל משתמש אנונימי קבוע (נשמר בדפדפן). בלי הרשמה
export function ensureAuth(ms = 15000) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => { off(); rej(new Error("auth-timeout")); }, ms);
    const off = onAuthStateChanged(auth, u => {
      if (u) { clearTimeout(t); off(); res(u); }
    });
    if (!auth.currentUser) signInAnonymously(auth).catch(e => { clearTimeout(t); off(); rej(e); });
  });
}

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
export function rid(n = 10, abc = ABC) {
  const a = crypto.getRandomValues(new Uint32Array(n));
  return [...a].map(x => abc[x % abc.length]).join("");
}
// מספר אקראי הוגן בטווח [0, n)
export function randInt(n) {
  const lim = Math.floor(0x100000000 / n) * n;
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}

export const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
// ההגרלות שיצרתי (רק בדפדפן הזה)
export function myRaffles() { return store.get("hg_mine", []); }
export function rememberRaffle(id, key, t) {
  const l = myRaffles().filter(x => x.id !== id);
  l.unshift({ id, key, t, at: Date.now() });
  store.set("hg_mine", l.slice(0, 50));
}
export function forgetRaffle(id) { store.set("hg_mine", myRaffles().filter(x => x.id !== id)); }

const base = new URL(".", import.meta.url).href;
export const joinUrl = id => `${base}r.html?i=${id}`;
export const manageUrl = (id, key) => `${base}m.html?i=${id}#${key}`;

// ---------------------------------------------------------------------
//  מצבים
// ---------------------------------------------------------------------
export const MODES = {
  first: { e: "⚡", n: "מי שמגיע ראשון", s: "הראשונים שנכנסים זוכים מיד. מהיר, מלחיץ, כיף." },
  draw: { e: "🎲", n: "הגרלה בין כולם", s: "כולם נרשמים, ובסוף מגרילים זוכים בשידור חי." },
  nth: { e: "🎯", n: "כל נכנס N זוכה", s: "כל עשירי (או כל מספר שתבחרו) זוכה מיד." }
};

export const THEMES = {
  party: { n: "מסיבה", a: "#ff3d8b", b: "#7b2ff7", c: "#ffd23f" },
  ocean: { n: "אוקיינוס", a: "#00c6ff", b: "#0057ff", c: "#7dffd9" },
  sunset: { n: "שקיעה", a: "#ff8a00", b: "#e52e71", c: "#ffe66d" },
  mint: { n: "מנטה", a: "#00e1a1", b: "#008f7a", c: "#d4ff5c" },
  gold: { n: "זהב", a: "#f7c948", b: "#b8860b", c: "#fff3c4" },
  galaxy: { n: "גלקסיה", a: "#8e2de2", b: "#1a0b5e", c: "#4ef0ff" },
  fire: { n: "אש", a: "#ff2e2e", b: "#ff7b00", c: "#ffde59" },
  candy: { n: "סוכריה", a: "#ff9ad5", b: "#7f7fd5", c: "#91eae4" }
};
export function applyTheme(key, el = document.documentElement) {
  const t = THEMES[key] || THEMES.party;
  el.style.setProperty("--a", t.a);
  el.style.setProperty("--b", t.b);
  el.style.setProperty("--c", t.c);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t.b);
}

export const FIELD_TYPES = {
  name: { l: "שם מלא", it: "text", ac: "name", ph: "ישראל ישראלי" },
  phone: { l: "טלפון", it: "tel", ac: "tel", ph: "050-1234567" },
  email: { l: "אימייל", it: "email", ac: "email", ph: "name@mail.com" },
  city: { l: "עיר", it: "text", ac: "address-level2", ph: "" },
  age: { l: "גיל", it: "number", ac: "off", ph: "" },
  text: { l: "שאלה משלכם", it: "text", ac: "off", ph: "" }
};

export function normPhone(v) {
  let d = String(v).replace(/\D/g, "");
  if (d.startsWith("972")) d = "0" + d.slice(3);
  return d;
}
export function normField(f, v) {
  v = String(v ?? "").trim();
  if (f.t === "phone") return normPhone(v);
  if (f.t === "email") return v.toLowerCase();
  if (f.t === "name") return v.replace(/[/]/g, "").replace(/\s+/g, " ").slice(0, 120);
  return v.slice(0, 300);
}
export function checkField(f, v) {
  if (!v) return f.r ? "שדה חובה" : "";
  if (f.t === "phone" && !/^0\d{8,9}$/.test(v)) return "מספר טלפון לא תקין";
  if (f.t === "email" && !/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(v)) return "אימייל לא תקין";
  if (f.t === "age" && !(+v > 0 && +v < 130)) return "גיל לא תקין";
  return "";
}

// ---------------------------------------------------------------------
//  פרסים
// ---------------------------------------------------------------------
// רשימה שטוחה: פרס לכל מקום (1, 2, 3...)
export const flatPrizes = r => r.pz.flatMap(p => Array(p.q).fill(p.n));
export const totalOf = pz => pz.reduce((s, p) => s + p.q, 0);
export function capOf(mode, tot, k, cap) {
  if (mode === "first") return tot;
  if (mode === "nth") return tot * k;
  return cap || 0;
}
// מה זכה המספר הזה? (null = לא זכה / עוד לא ידוע)
export function prizeOf(r, no) {
  const fp = flatPrizes(r);
  if (r.mode === "first") return no <= fp.length ? { place: no, prize: fp[no - 1] } : null;
  if (r.mode === "nth") {
    if (no % r.k) return null;
    const i = no / r.k - 1;
    return i < fp.length ? { place: i + 1, prize: fp[i] } : null;
  }
  const i = (r.w || []).indexOf(no);
  return i >= 0 ? { place: i + 1, prize: fp[i] } : null;
}
export function prizesLeft(r) {
  const tot = flatPrizes(r).length;
  if (r.mode === "first") return Math.max(0, tot - r.n);
  if (r.mode === "nth") return Math.max(0, tot - Math.floor(r.n / r.k));
  return tot;
}
// שם מוצג לזוכה ברשימה הציבורית: "יוסי ב."
export function maskName(s) {
  const p = String(s || "").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "";
  return p.length === 1 ? p[0] : `${p[0]} ${p[p.length - 1][0]}.`;
}
export function entryLabel(r, e) {
  const nf = r.fl.find(f => f.t === "name");
  const n = nf ? e.f?.[nf.id] : "";
  return n ? maskName(n) : `כרטיס #${e.no}`;
}

export function isEnded(r) { return r.end && r.end.toMillis() <= Date.now(); }
export function statusOf(r) {
  if (r.st === "drawn") return { k: "drawn", t: "הוגרל 🎉" };
  if (r.st === "closed") return { k: "closed", t: "סגור" };
  if (isEnded(r)) return { k: "ended", t: "הסתיים" };
  if (r.cap && r.n >= r.cap) return { k: "full", t: r.mode === "draw" ? "מלא" : "כל הפרסים חולקו" };
  return { k: "open", t: "פתוח" };
}

export function fmtLeft(ms) {
  if (ms <= 0) return "0:00";
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
  const p = n => String(n).padStart(2, "0");
  if (d) return `${d} ימים ${h}:${p(m)}:${p(ss)}`;
  return h ? `${h}:${p(m)}:${p(ss)}` : `${m}:${p(ss)}`;
}
export const fmtTime = ts => ts ? new Date(ts.toMillis ? ts.toMillis() : ts).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";

// ---------------------------------------------------------------------
//  UI
// ---------------------------------------------------------------------
export function toast(msg, ms = 2600) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.append(t); }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("show"), ms);
}
export async function copy(text, msg = "הועתק ✓") {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.append(ta); ta.select(); document.execCommand("copy"); ta.remove();
  }
  toast(msg);
}

// קונפטי על קנבס, בלי ספריות
export function confetti(ms = 3500) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cv = document.createElement("canvas");
  cv.className = "confetti";
  document.body.append(cv);
  const ctx = cv.getContext("2d"), dpr = devicePixelRatio || 1;
  const fit = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; };
  fit(); addEventListener("resize", fit);
  const cs = getComputedStyle(document.documentElement);
  const cols = ["--a", "--b", "--c"].map(v => cs.getPropertyValue(v).trim()).concat(["#ffffff", "#ffe066", "#4ef0ff"]);
  const P = Array.from({ length: 220 }, () => ({
    x: innerWidth * (0.2 + Math.random() * 0.6), y: innerHeight * 0.55,
    vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 20 - 8,
    s: 5 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
    c: cols[Math.floor(Math.random() * cols.length)], shape: Math.random() < 0.3 ? 1 : 0
  }));
  const t0 = performance.now();
  (function frame(t) {
    const el = t - t0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of P) {
      p.vy += 0.45; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.globalAlpha = Math.max(0, 1 - el / ms);
      ctx.fillStyle = p.c;
      if (p.shape) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 7); ctx.fill(); }
      else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (el < ms) requestAnimationFrame(frame);
    else { cv.remove(); removeEventListener("resize", fit); }
  })(t0);
}

let qrLib = null;
export async function qrSvg(text) {
  if (!qrLib) qrLib = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js";
    s.onload = () => res(window.qrcode); s.onerror = rej;
    document.head.append(s);
  });
  const q = (await qrLib)(0, "M");
  q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}

// רקע: בועות צבע שזזות לאט
export function bgBlobs() {
  const b = document.createElement("div");
  b.className = "bg";
  b.innerHTML = '<i></i><i></i><i></i><div class="grain"></div>';
  document.body.prepend(b);
}

// מכונת מזל: גלגלת שמסתובבת ונעצרת על final. pool = שמות אקראיים לסיבוב
export function spinReel(box, pool, final, ms = 2600) {
  return new Promise(res => {
    const N = 28, items = [];
    for (let i = 0; i < N; i++) items.push(pool.length ? pool[Math.floor(Math.random() * pool.length)] : "🎁");
    items.push(final);
    box.innerHTML = `<div class="strip">${items.map(t => `<div>${esc(t)}</div>`).join("")}</div>`;
    const strip = box.firstChild, h = box.clientHeight || 120;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) ms = 300;
    strip.style.transform = "translateY(0)";
    requestAnimationFrame(() => requestAnimationFrame(() => {
      strip.style.transition = `transform ${ms}ms cubic-bezier(.12,.75,.15,1.02)`;
      strip.style.transform = `translateY(-${N * h}px)`;
    }));
    setTimeout(res, ms + 150);
  });
}

// ---------------------------------------------------------------------
//  Tickets (draw mode only): rules[]: { k: "first", n, t } = the first n get t tickets;
//  { k: "before", at, t } = whoever joined before at gets t. The highest matching rule applies.
//  A number the organizer set by hand (e.t) beats the rules.
// ---------------------------------------------------------------------
const ms = ts => ts ? (ts.toMillis ? ts.toMillis() : +ts) : Date.now();
export function autoTickets(r, e) {
  if (r.mode !== "draw") return 1;
  let t = 1;
  for (const b of r.bt || []) {
    if (b.k === "first" && e.no <= b.n) t = Math.max(t, b.t);
    if (b.k === "before" && b.at && ms(e.at) <= ms(b.at)) t = Math.max(t, b.t);
  }
  return t;
}
export const ticketsOf = (r, e) => r.mode !== "draw" ? 1 : (e.t || autoTickets(r, e));
// a short description of a rule ("10 הראשונים: 5 כרטיסים")
export function bonusText(b) {
  if (b.k === "first") return `${b.n === 1 ? "הראשון" : `${b.n} הראשונים`} מקבלים ${b.t} כרטיסים`;
  if (b.k === "before") return `מי שנרשם עד ${new Date(ms(b.at)).toLocaleString("he-IL", { weekday: "short", hour: "2-digit", minute: "2-digit" })} מקבל ${b.t} כרטיסים`;
  return "";
}
// active bonuses for someone joining now (for the participant page, before joining)
export function liveBonuses(r) {
  if (r.mode !== "draw") return [];
  return (r.bt || []).filter(b => (b.k === "first" && (r.n || 0) < b.n) || (b.k === "before" && b.at && ms(b.at) > Date.now()));
}
