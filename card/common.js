// =====================================================================
//  כרטיס - Firebase, התחברות עם Google ועזרי ממשק משותפים
// =====================================================================
import { SDK, firebaseConfig } from "../firebase/config.js";
const { initializeApp, getApps } = await import(`${SDK}/firebase-app.js`);
const AUTH = await import(`${SDK}/firebase-auth.js`);
export const FS = await import(`${SDK}/firebase-firestore.js`);
const { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut } = AUTH;

// אפליקציית Firebase נפרדת בשם "card": אותו פרויקט, אבל ההתחברות נשמרת בנפרד מאתרים אחרים בדומיין
export const app = getApps().find(a => a.name === "card") || initializeApp(firebaseConfig, "card");
let db;
try {
  db = FS.initializeFirestore(app, { localCache: FS.persistentLocalCache({ tabManager: FS.persistentMultipleTabManager() }) });
} catch (e) { db = FS.getFirestore(app); }
export { db };
export const auth = getAuth(app);

// בדיקות מקומיות בלבד: http://localhost:.../card/?emu (אמולטורים). לא פעיל באתר האמיתי
const EMU = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && (new URLSearchParams(location.search).has("emu") || sessionStorage.getItem("cd-emu"));
if (EMU) {
  sessionStorage.setItem("cd-emu", "1");
  FS.connectFirestoreEmulator(db, "127.0.0.1", 8089);
  AUTH.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  window.__emuLogin = (email, name = "בודק") => AUTH.signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true, name })));
}

export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function authError(e) {
  const map = {
    "auth/unauthorized-domain": "הדומיין הזה לא מאושר ב-Firebase.",
    "auth/operation-not-allowed": "כניסה עם Google לא הופעלה ב-Firebase.",
    "auth/network-request-failed": "בעיית רשת. נסו שוב.",
    "auth/too-many-requests": "יותר מדי ניסיונות. נסו שוב בעוד רגע.",
    "permission-denied": "אין הרשאה לפעולה הזו (ייתכן שחוקי Firestore עוד לא עודכנו).",
    "unavailable": "אין חיבור לאינטרנט. השינוי יישמר כשהחיבור יחזור."
  };
  return map[e && e.code] || `שגיאה: ${(e && (e.code || e.message)) || e}`;
}
export async function signIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try { await signInWithPopup(auth, provider); }
  catch (e) {
    if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") return signInWithRedirect(auth, provider);
    if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return;
    throw e;
  }
}
export function watchAuth(cb, onErr) {
  getRedirectResult(auth).catch(e => onErr && onErr(e));
  return onAuthStateChanged(auth, cb);
}
export const logout = () => signOut(auth);

// ---------- ערכת נושא ----------
export function toggleTheme() {
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("cd-theme", t); } catch (e) {}
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.content = t === "dark" ? "#14161c" : "#f6f4ef";
}

// ---------- הודעה קופצת ----------
let toastTimer;
export function toast(msg, ms = 2200, action) {
  document.querySelectorAll(".toast").forEach(t => t.remove());
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action.label)}</button>` : ""}`;
  if (action) el.querySelector("button").onclick = () => { el.remove(); action.run(); };
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), action ? Math.max(ms, 5000) : ms);
}

// ---------- חלונית תחתונה ----------
// html = תוכן; onClick(act, el, root, close) מקבל כל לחיצה על [data-act]
// בטלפון: כפתור "חזרה" סוגר את החלונית, ואפשר לגרור אותה למטה כדי לסגור
let sheetSeq = 0, pendingBack = 0, queued = [], navCb = null;
export const openSheets = [];
// pushState אחרי history.back() שעוד לא הסתיים היה נמחק - לכן מחכים לו
function pushHist(state) { if (pendingBack) queued.push(state); else history.pushState(state, ""); }
export function pushNav(state) { pushHist({ ...state }); }
export function onNavPop(cb) { navCb = cb; }
export function sheet(html, onClick, { wide = false, cls = "" } = {}) {
  const id = ++sheetSeq;
  const bg = document.createElement("div");
  bg.className = "sheet-bg";
  bg.innerHTML = `<div class="sheet ${wide ? "wide" : ""} ${cls}" role="dialog" aria-modal="true"><div class="grip" aria-hidden="true"></div>${html}</div>`;
  const sh = bg.querySelector(".sheet");
  let closed = false;
  const close = (fromPop) => {
    if (closed) return; closed = true;
    const i = openSheets.indexOf(api); if (i >= 0) openSheets.splice(i, 1);
    bg.classList.add("out"); setTimeout(() => bg.remove(), 180);
    document.removeEventListener("keydown", onKey);
    if (fromPop !== true) {
      const qi = queued.findIndex(q => q.cdSheet === id);
      if (qi >= 0) queued.splice(qi, 1);
      else if (history.state && history.state.cdSheet === id) { pendingBack++; history.back(); }
    }
    if (!openSheets.length) document.documentElement.classList.remove("sheet-open");
  };
  const api = { id, close, root: sh };
  const onKey = e => { if (e.key === "Escape" && openSheets[openSheets.length - 1] === api) close(); };
  bg.addEventListener("click", async e => {
    if (e.target === bg) return close();
    const el = e.target.closest("[data-act]");
    if (!el || !bg.contains(el)) return;
    if (el.dataset.act === "close") return close();
    if (onClick) await onClick(el.dataset.act, el, sh, close);
  });
  // גרירה למטה לסגירה (מהידית, או מכל מקום כשהחלונית גלולה למעלה)
  let y0 = null, dy = 0, t0 = 0;
  sh.addEventListener("touchstart", e => {
    const onGrip = e.target.closest(".grip, h2, .sheet-head");
    if (!onGrip && (sh.scrollTop > 0 || e.target.closest("input, textarea, select, .hscroll, .imp-list, .pick-list"))) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0; t0 = Date.now();
  }, { passive: true });
  sh.addEventListener("touchmove", e => {
    if (y0 === null) return;
    dy = e.touches[0].clientY - y0;
    if (dy > 0) { sh.style.transition = "none"; sh.style.transform = `translateY(${dy}px)`; }
  }, { passive: true });
  sh.addEventListener("touchend", () => {
    if (y0 === null) return;
    sh.style.transition = ""; y0 = null;
    if (dy > 110 || (dy > 40 && Date.now() - t0 < 220)) close();
    else sh.style.transform = "";
  });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(bg);
  document.documentElement.classList.add("sheet-open");
  openSheets.push(api);
  pushHist({ ...(history.state || {}), cdSheet: id });
  bg._close = close;
  const f = bg.querySelector("[autofocus]");
  if (f) setTimeout(() => f.focus(), 80);
  return api;
}
// כפתור "חזרה" של הטלפון: סוגר את החלונית העליונה
window.addEventListener("popstate", () => {
  if (pendingBack) {
    pendingBack--;
    if (!pendingBack) { const q = queued; queued = []; q.forEach(st => history.pushState(st, "")); }
    return;
  }
  const top = openSheets[openSheets.length - 1];
  if (top) { if (!history.state || history.state.cdSheet !== top.id) top.close(true); return; }
  if (navCb) navCb(history.state || {});
});
// גובה המסך שנשאר כשהמקלדת פתוחה (iOS לא מקטין את הדף)
if (window.visualViewport) {
  const upd = () => document.documentElement.style.setProperty("--vvh", visualViewport.height + "px");
  visualViewport.addEventListener("resize", upd); upd();
}
export const buzz = (ms = 8) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
export function confirmSheet(title, text, okLabel = "אישור", danger = false) {
  return new Promise(res => {
    let done = false;
    const s = sheet(`<h2>${esc(title)}</h2>${text ? `<p class="sub">${esc(text)}</p>` : ""}
      <div class="btns"><button class="btn ${danger ? "danger" : "pri"} grow" data-act="ok">${esc(okLabel)}</button><button class="btn" data-act="close">ביטול</button></div>`,
      (act, el, root, close) => { if (act === "ok") { done = true; close(); res(true); } });
    const obs = new MutationObserver(() => { if (!document.body.contains(s.root)) { obs.disconnect(); if (!done) res(false); } });
    obs.observe(document.body, { childList: true });
  });
}

export function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export const GOOGLE_SVG = `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;
