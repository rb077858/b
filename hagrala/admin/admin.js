// =====================================================================
//  ניהול על - reembir.com/b/hagrala/admin
//  כניסה עם Google (רק rb077858@gmail.com; נאכף גם בחוקי Firestore - isAdmin).
//  צפייה בכל ההגרלות, כניסה לדף הניהול המלא של כל אחת, סגירה/פתיחה,
//  פסילה וכרטיסים למשתתפים, ייצוא, ומחיקה.
//  אפליקציית Firebase נפרדת ("hgadmin"), כדי שההתחברות עם Google לא תחליף
//  את המשתמש האנונימי של הדפדפן בדפי ההגרלה הרגילים.
// =====================================================================
import * as cfg from "../../firebase/config.js?v=20261101h";
import { esc, fs, MODES, THEMES, statusOf, fmtTime, flatPrizes, prizeOf, ticketsOf, manageUrl, joinUrl, toast, copy, bgBlobs }
  from "../common.js?v=20261203a";

const { firebaseConfig, SDK, ADMIN_EMAIL } = cfg;
const { initializeApp } = await import(`${SDK}/firebase-app.js`);
const { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut } =
  await import(`${SDK}/firebase-auth.js`);
const app = initializeApp(firebaseConfig, "hgadmin");
const auth = getAuth(app);
const db = fs.getFirestore(app);
cfg.useEmulators?.(app);   // only in local tests
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ login_hint: ADMIN_EMAIL, prompt: "select_account" });

window.__adReady = true;
bgBlobs();
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const APP = $("#app");

let raffles = [], q = "", filt = "all", sort = "new", offList = null;
let cur = null, curEnts = [], offCur = null, offEnts = null, keyCache = new Map();

// ---------------------------------------------------------------------
//  כניסה
// ---------------------------------------------------------------------
const G = `<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>`;

function loginView(msg = "") {
  $("#me").classList.add("hidden");
  APP.innerHTML = `<div class="card login">
    <span class="shield">🛡️</span>
    <h1>ניהול על</h1>
    <p class="sub">כל ההגרלות באתר במקום אחד. הכניסה רק לחשבון המנהל.</p>
    <button class="gbtn" id="login">${G} כניסה עם Google</button>
    <p class="err-t mt" id="lerr">${msg}</p></div>`;
  $("#login").onclick = async () => {
    $("#lerr").textContent = "";
    try { await signInWithPopup(auth, provider); }
    catch (e) {
      if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") return signInWithRedirect(auth, provider);
      if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return;
      $("#lerr").textContent = "ההתחברות נכשלה (" + (e.code || e.message) + ")";
    }
  };
}
getRedirectResult(auth).catch(e => loginView("ההתחברות נכשלה (" + (e.code || e.message) + ")"));
$("#logout").onclick = () => signOut(auth);

onAuthStateChanged(auth, async user => {
  offList?.(); offList = null; closeSheet();
  if (!user) return loginView();
  if (user.email !== ADMIN_EMAIL || !user.emailVerified) {
    await signOut(auth);
    return loginView(`החשבון <b>${esc(user.email)}</b> לא מורשה.`);
  }
  $("#me").classList.remove("hidden");
  $("#me-img").src = user.photoURL || `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#7b2ff7"/><text x="20" y="27" font-size="20" text-anchor="middle" fill="#fff" font-family="sans-serif">${(user.email || "?")[0].toUpperCase()}</text></svg>`)}`;
  $("#me-img").title = user.email;
  start();
});

// ---------------------------------------------------------------------
//  רשימת כל ההגרלות (בזמן אמת)
// ---------------------------------------------------------------------
function start() {
  APP.innerHTML = `<div id="stats"></div>
    <div class="ad-bar">
      <div class="ad-search"><input class="in" id="q" type="search" placeholder="חיפוש לפי שם, פרס או מזהה..." autocomplete="off"></div>
      <div class="chips" id="filt"></div>
    </div>
    <div class="ad-list" id="list">${'<div class="skel"></div>'.repeat(6)}</div>`;
  $("#q").oninput = e => { q = e.target.value.trim().toLowerCase(); renderList(); };
  offList = fs.onSnapshot(fs.query(fs.collection(db, "hg_raffles"), fs.orderBy("c", "desc")), snap => {
    raffles = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderStats(); renderList();
    if (cur) { const n = raffles.find(r => r.id === cur.id); if (n) { cur = n; renderSheet(); } else closeSheet(); }
  }, e => {
    console.error(e);
    $("#list").innerHTML = `<div class="empty"><span class="big">⛔</span>אין הרשאה (${esc(e.code)}).<br>צריך להתחבר עם חשבון המנהל.</div>`;
  });
}

const theme = r => THEMES[r.th?.c] || THEMES.party;
const tvars = r => `--ta:${theme(r).a};--tb:${theme(r).b}`;
const stOf = r => statusOf({ ...r, n: r.n || 0 });
const live = r => ["open"].includes(stOf(r).k);
const today = ts => ts && Date.now() - ts.toMillis() < 86400000;

const FILTERS = [
  ["all", "הכל", () => true],
  ["open", "🟢 פתוחות", live],
  ["draw", "🎲 ממתינות להגרלה", r => r.mode === "draw" && r.st !== "drawn" && r.n > 0],
  ["drawn", "🏆 הוגרלו", r => r.st === "drawn"],
  ["closed", "⏸ סגורות", r => !live(r) && r.st !== "drawn"],
  ["new", "✨ מהיום", r => today(r.c)],
  ["empty", "👻 בלי משתתפים", r => !r.n]
];

function renderStats() {
  const tot = raffles.reduce((s, r) => s + (r.n || 0), 0);
  const st = (v, l, g) => `<div class="ad-stat" style="--g:${g}"><b>${v.toLocaleString("he-IL")}</b><span>${l}</span></div>`;
  $("#stats").innerHTML = `<div class="ad-stats">
    ${st(raffles.length, "הגרלות", "#7b2ff7")}${st(tot, "משתתפים", "#ff3d8b")}
    ${st(raffles.filter(live).length, "פתוחות עכשיו", "#34e89e")}${st(raffles.filter(r => today(r.c)).length, "נוצרו היום", "#ffd23f")}</div>`;
  $("#filt").innerHTML = FILTERS.map(([k, l, f]) => `<button class="chip ${filt === k ? "on" : ""}" data-f="${k}">${l}<i>${raffles.filter(f).length}</i></button>`).join("")
    + `<button class="chip" id="sort">${sort === "new" ? "↓ חדשות" : "↓ הכי גדולות"}</button>`;
  $$("[data-f]").forEach(b => b.onclick = () => { filt = b.dataset.f; renderStats(); renderList(); });
  $("#sort").onclick = () => { sort = sort === "new" ? "big" : "new"; renderStats(); renderList(); };
}

function renderList() {
  const f = FILTERS.find(x => x[0] === filt)[2];
  let l = raffles.filter(f).filter(r => !q || [r.t, r.id, r.d, ...r.pz.map(p => p.n)].join(" ").toLowerCase().includes(q));
  if (sort === "big") l = [...l].sort((a, b) => (b.n || 0) - (a.n || 0));
  $("#list").innerHTML = l.length ? l.map(r => {
    const s = stOf(r);
    return `<button class="rc" data-id="${r.id}" style="${tvars(r)}">
      <span class="em">${esc(r.th?.e || "🎁")}</span>
      <span class="bd"><div class="tt">${esc(r.t)}</div>
        <div class="mt2"><span class="st ${s.k}">${s.t}</span><span>${MODES[r.mode]?.e || ""} ${esc(MODES[r.mode]?.n || "")}</span><span>${fmtTime(r.c).split(",")[0]}</span></div></span>
      <span class="cnt"><b>${r.n || 0}</b><span>משתתפים</span></span></button>`;
  }).join("") : `<div class="empty" style="grid-column:1/-1"><span class="big">🔍</span>${raffles.length ? "אין הגרלות שמתאימות" : "עוד לא נוצרו הגרלות"}</div>`;
  $$(".rc").forEach(b => b.onclick = () => openSheet(b.dataset.id));
}

// ---------------------------------------------------------------------
//  גיליון הגרלה: פעולות, פרטים, משתתפים
// ---------------------------------------------------------------------
async function keyOf(id) {
  if (!keyCache.has(id)) {
    const s = await fs.getDoc(fs.doc(db, "hg_keys", id));
    keyCache.set(id, s.exists() ? s.data().key : null);
  }
  return keyCache.get(id);
}

function openSheet(id) {
  cur = raffles.find(r => r.id === id);
  if (!cur) return;
  curEnts = null;
  offEnts?.();
  offEnts = fs.onSnapshot(fs.query(fs.collection(db, "hg_raffles", id, "e"), fs.orderBy("no")), s => {
    curEnts = s.docs.map(d => ({ id: d.id, ...d.data() }));
    renderEnts();
  }, e => { console.error(e); $("#ents") && ($("#ents").innerHTML = `<p class="hint">שגיאה: ${esc(e.code)}</p>`); });
  $("#sheet").classList.remove("hidden");
  document.body.style.overflow = "hidden";
  history.pushState({ sheet: 1 }, "");
  renderSheet();
  keyOf(id).then(() => cur?.id === id && renderLinks());
}
function closeSheet() {
  offEnts?.(); offEnts = null; cur = null;
  $("#sheet").classList.add("hidden");
  document.body.style.overflow = "";
}
// כפתור "חזרה" בטלפון סוגר את הגיליון
addEventListener("popstate", () => { if (cur) closeSheet(); });
$("#sheet").onclick = e => { if (e.target.id === "sheet") history.back(); };

const nameOf = (r, e) => {
  const nf = r.fl.find(f => f.t === "name");
  return (nf && e.f?.[nf.id]) || Object.values(e.f || {})[0] || `כרטיס ${e.code}`;
};

function renderSheet() {
  const r = cur, s = stOf(r), fp = flatPrizes(r);
  const canToggle = r.st !== "drawn";
  $("#sheet-in").style.cssText = tvars(r);
  $("#sheet-in").innerHTML = `
    <div class="sh-head"><div class="grab"></div>
      <div class="row spread" style="flex-wrap:nowrap"><div style="min-width:0">
        <div style="font-size:34px;line-height:1">${esc(r.th?.e || "🎁")}</div><h2>${esc(r.t)}</h2>
        <div class="row mt2" style="gap:8px;margin-top:6px"><span class="st ${s.k}" style="background:rgba(0,0,0,.25)">${s.t}</span>
          <span class="hint" style="color:#fff">${r.n || 0} משתתפים · ${MODES[r.mode]?.e} ${esc(MODES[r.mode]?.n)}</span></div></div>
        <button class="x" id="sh-x" aria-label="סגירה">✕</button></div></div>
    <div class="sh-body">
      <div class="acts">
        <a class="act main" id="a-manage" target="_blank" rel="noopener">🛠️ כניסה לניהול המלא</a>
        <a class="act" href="${joinUrl(r.id)}" target="_blank" rel="noopener"><span class="i">👀</span>דף ההגרלה</a>
        <button class="act" id="a-copy"><span class="i">🔗</span>קישור ניהול</button>
        <button class="act" id="a-share"><span class="i">📤</span>שיתוף</button>
        ${canToggle ? `<button class="act" id="a-tog"><span class="i">${r.st === "open" ? "⏸️" : "▶️"}</span>${r.st === "open" ? "סגירת הרשמה" : "פתיחת הרשמה"}</button>` : `<button class="act" id="a-reopen"><span class="i">↩️</span>ביטול ההגרלה</button>`}
        <button class="act" id="a-csv"><span class="i">📊</span>ייצוא CSV</button>
        <button class="act bad" id="a-del"><span class="i">🗑️</span>מחיקה</button>
      </div>
      <div id="links"></div>

      ${r.st === "drawn" || r.mode !== "draw" ? `<div class="sh-sec"><h3>🏆 זוכים</h3><div id="wins" class="ents"></div></div>` : ""}

      <div class="sh-sec"><h3>📋 פרטים</h3><dl class="kv">
        <dt>פרסים</dt><dd>${r.pz.map(p => `${esc(p.n)}${p.q > 1 ? ` ×${p.q}` : ""}`).join(" · ")}</dd>
        ${r.mode === "nth" ? `<dt>כל</dt><dd>נכנס ${r.k}</dd>` : ""}
        <dt>שדות</dt><dd>${r.fl.map(f => esc(f.l)).join(", ") || "-"}${r.uq ? ` · ייחודי: ${esc(r.fl.find(f => f.id === r.uq)?.l || r.uq)}` : ""}</dd>
        <dt>תקרה</dt><dd>${r.cap ? r.cap : "ללא"}</dd>
        ${r.end ? `<dt>סגירה</dt><dd>${fmtTime(r.end)}</dd>` : ""}
        <dt>נוצרה</dt><dd>${fmtTime(r.c)}</dd>
        ${r.dt ? `<dt>הוגרלה</dt><dd>${fmtTime(r.dt)}${r.ds ? ` · ${r.ds === "last" ? "🏝️ האחרון שנשאר" : "🥇 הראשון שיוצא"}` : ""}</dd>` : ""}
        <dt>מזהה</dt><dd style="direction:ltr;text-align:right;font-family:ui-monospace,monospace">${r.id}</dd>
        ${fp.length ? `<dt>זכיות</dt><dd>${r.mode === "draw" ? (r.w?.length || 0) : Math.min(r.n || 0, fp.length)} / ${fp.length}</dd>` : ""}
      </dl></div>

      <div class="sh-sec"><div class="row spread"><h3>👥 משתתפים</h3><input class="in" id="eq" type="search" placeholder="חיפוש..." style="max-width:180px;padding:9px 12px"></div>
        <div id="ents" class="ents"><div class="skel"></div></div></div>
    </div>`;
  $("#sh-x").onclick = () => history.back();
  $("#eq").oninput = renderEnts;
  $("#a-copy").onclick = async () => { const k = await keyOf(r.id); k ? copy(manageUrl(r.id, k), "קישור הניהול הועתק ✓") : toast("אין מפתח ניהול 😕"); };
  $("#a-share").onclick = () => navigator.share ? navigator.share({ title: r.t, url: joinUrl(r.id) }).catch(() => {}) : copy(joinUrl(r.id), "קישור ההגרלה הועתק ✓");
  $("#a-csv").onclick = csv;
  $("#a-del").onclick = del;
  if ($("#a-tog")) $("#a-tog").onclick = () => upd({ st: r.st === "open" ? "closed" : "open" }, r.st === "open" ? "ההרשמה נסגרה ⏸️" : "ההרשמה נפתחה ▶️");
  if ($("#a-reopen")) $("#a-reopen").onclick = () => confirm("לבטל את תוצאות ההגרלה ולהחזיר אותה למצב סגור? (אפשר להגריל מחדש מדף הניהול)")
    && upd({ st: "closed", w: [], wl: [], el: [], dt: null }, "התוצאות בוטלו");
  renderLinks();
  renderEnts();
}

function renderLinks() {
  const r = cur; if (!r) return;
  const k = keyCache.get(r.id);
  const a = $("#a-manage");
  if (k) { a.href = manageUrl(r.id, k); a.style.opacity = ""; a.onclick = null; }
  else { a.removeAttribute("href"); a.style.opacity = k === null ? ".4" : ".7"; a.onclick = () => k === null && toast("לא נמצא מפתח ניהול"); }
  $("#links").innerHTML = k ? `<div class="lk"><input class="in" readonly value="${esc(manageUrl(r.id, k))}" onclick="this.select()"></div>` : "";
}

const winOf = (r, e) => {
  if (r.mode === "draw") { const i = (r.w || []).indexOf(e.no); return i < 0 ? null : { i, prize: flatPrizes(r)[i] }; }
  const p = prizeOf(r, e.no); return p ? { prize: p } : null;
};

function renderEnts() {
  const r = cur; if (!r || !$("#ents")) return;
  if (!curEnts) return;
  const qq = ($("#eq")?.value || "").trim().toLowerCase();
  const tickets = r.mode === "draw";
  const list = curEnts.filter(e => !qq || [e.no, e.code, ...Object.values(e.f || {})].join(" ").toLowerCase().includes(qq));
  const row = e => {
    const w = winOf(r, e);
    const extra = r.fl.filter(f => f.t !== "name").map(f => e.f?.[f.id]).filter(Boolean).join(" · ");
    return `<div class="ent ${e.x ? "off" : ""} ${w ? "win" : ""}">
      <span class="no">${e.no}</span>
      <span class="bd"><div class="nm">${w ? "🏆 " : ""}${esc(nameOf(r, e))}${e.man ? ' <span class="hint">· ידני</span>' : ""}</div>
        <div class="fx">${esc(extra)}${extra ? " · " : ""}${fmtTime(e.at)}${w?.prize ? ` · 🎁 ${esc(w.prize)}` : ""}</div></span>
      ${tickets ? `<span class="tk"><button data-tm="${e.id}" aria-label="פחות">−</button><b>${ticketsOf(r, e)}</b><button data-tp="${e.id}" aria-label="יותר">+</button></span>` : ""}
      <button class="ib" data-x="${e.id}" title="${e.x ? "החזרה" : "פסילה"}">${e.x ? "↩️" : "🚫"}</button></div>`;
  };
  $("#ents").innerHTML = list.length ? list.map(row).join("") : `<p class="hint center">${curEnts.length ? "לא נמצא" : "עוד אין משתתפים"}</p>`;
  if ($("#wins")) {
    const ws = r.mode === "draw" ? (r.w || []).map(no => curEnts.find(e => e.no === no)).filter(Boolean) : curEnts.filter(e => winOf(r, e));
    $("#wins").innerHTML = ws.length ? ws.map(row).join("") : `<p class="hint">עוד אין זוכים</p>`;
  }
  const ent = id => curEnts.find(e => e.id === id);
  const setT = (id, d) => { const e = ent(id); const t = Math.max(1, Math.min(10000, ticketsOf(r, e) + d)); entUpd(id, { t }); };
  $$("[data-tm]").forEach(b => b.onclick = () => setT(b.dataset.tm, -1));
  $$("[data-tp]").forEach(b => b.onclick = () => setT(b.dataset.tp, 1));
  $$("[data-x]").forEach(b => b.onclick = () => entUpd(b.dataset.x, { x: !ent(b.dataset.x).x }));
}

async function upd(data, msg) {
  try { await fs.updateDoc(fs.doc(db, "hg_raffles", cur.id), data); msg && toast(msg); }
  catch (e) { console.error(e); toast("השמירה נכשלה: " + (e.code || e.message)); }
}
async function entUpd(id, data) {
  try { await fs.updateDoc(fs.doc(db, "hg_raffles", cur.id, "e", id), data); }
  catch (e) { console.error(e); toast("השמירה נכשלה: " + (e.code || e.message)); }
}

function csv() {
  const r = cur; if (!curEnts) return;
  const head = ["מספר", "זמן", ...r.fl.map(f => f.l), "קוד", "כרטיסים", "פרס", "נפסל", "ידני"];
  const rows = curEnts.map(e => [e.no, fmtTime(e.at), ...r.fl.map(f => e.f?.[f.id] || ""), e.code, ticketsOf(r, e), winOf(r, e)?.prize || "", e.x ? "כן" : "", e.man ? "כן" : ""]);
  const qv = v => `"${String(v).replace(/"/g, '""')}"`;
  const blob = new Blob(["﻿" + [head, ...rows].map(x => x.map(qv).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${r.t.replace(/[\\/:*?"<>|]/g, "")} - משתתפים.csv`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function del() {
  const r = cur;
  if (!confirm(`למחוק לגמרי את "${r.t}" עם ${r.n || 0} המשתתפים? אי אפשר לבטל.`)) return;
  try {
    const paths = [];
    for (const sub of ["e", "u", "mg"]) {
      const s = await fs.getDocs(fs.collection(db, "hg_raffles", r.id, sub));
      s.docs.forEach(d => paths.push(d.ref));
    }
    paths.push(fs.doc(db, "hg_keys", r.id), fs.doc(db, "hg_raffles", r.id));
    for (let i = 0; i < paths.length; i += 400) {
      const b = fs.writeBatch(db);
      paths.slice(i, i + 400).forEach(p => b.delete(p));
      await b.commit();
    }
    keyCache.delete(r.id);
    history.back();
    toast("ההגרלה נמחקה 🗑️");
  } catch (e) { console.error(e); toast("המחיקה נכשלה: " + (e.code || e.message)); }
}
