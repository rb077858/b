// =====================================================================
//  כרטיס - האפליקציה: תנועות, קטגוריות, דמי כיס, ייבוא/ייצוא וקבלה
//  Firestore: cd_users/{uid} (הגדרות), cd_users/{uid}/tx/{id} (תנועות), cd_users/{uid}/months/{YYYY-MM}
// =====================================================================
import { db, FS, $, esc, signIn, watchAuth, logout, authError, toast, sheet, confirmSheet, toggleTheme, download, GOOGLE_SVG, buzz, pushNav, onNavPop } from "./common.js?v=5";
import * as C from "./core.js?v=5";
import { parseFile } from "./importers.js?v=5";
import { receiptHTML, receiptNumber, receiptPNG, receiptPDF, shareFile } from "./receipt.js?v=5";

const { doc, collection, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, getDoc, getDocs, FieldPath, deleteField } = FS;
const { EXPENSE, INCOME, money, money2 } = C;

const S = {
  user: null, settings: null, txs: [], months: {}, ym: C.monthOf(C.todayStr()),
  tab: "home", filter: "all", q: "", unsub: [], loaded: { s: false, t: false }, rcInfo: false
};
const userRef = () => doc(db, "cd_users", S.user.uid);
const txCol = () => collection(db, "cd_users", S.user.uid, "tx");
const monthRef = ym => doc(db, "cd_users", S.user.uid, "months", ym);
const cats = type => (S.settings?.cats || C.DEFAULT_CATS).filter(c => !type || c.type === type);
const cat = id => C.catById(S.settings, id);
const al = () => S.settings?.allowance || {};
const refundMode = () => al().enabled && al().mode === "expenses";
const fail = e => {
  console.error(e); toast(authError(e), 4000);
  // אם עוד לא נטען כלום - במקום ספינר אינסופי מציגים את השגיאה וכפתור לנסות שוב
  if (S.user && (!S.loaded.s || !S.loaded.t)) $("view").innerHTML = `<div class="card hero-empty"><div class="he-ic">⚠️</div><h2>לא הצלחתי לטעון את הנתונים</h2><p>${esc(authError(e))}</p><button class="btn pri" onclick="location.reload()">לנסות שוב</button></div>`;
};

// ---------------------------------------------------------------------
//  התחברות וטעינה
// ---------------------------------------------------------------------
$("loginBtn").innerHTML = `${GOOGLE_SVG}<span>כניסה עם Google</span>`;
$("loginBtn").onclick = () => signIn().catch(e => ($("loginErr").textContent = authError(e)));
$("themeBtn").onclick = toggleTheme;
$("tabs").onclick = e => {
  if (e.target.closest("#fab")) { buzz(); return editTx(null); }
  const b = e.target.closest("[data-tab]"); if (b) go(b.dataset.tab);
};
onNavPop(st => go(st.tab || "home", true));

watchAuth(async user => {
  S.unsub.forEach(u => u()); S.unsub = [];
  S.user = user; S.txs = []; S.settings = null; S.months = {}; S.loaded = { s: false, t: false };
  $("boot").classList.add("hidden"); clearTimeout(window.__cdBootTimer);
  if (!user) { $("login").classList.remove("hidden"); $("app").classList.add("hidden"); return; }
  $("login").classList.add("hidden"); $("app").classList.remove("hidden");
  $("view").innerHTML = `<div class="boot inline"><div class="spin"></div></div>`;
  // אם הנתונים לא הגיעו תוך 15 שניות - מסבירים ומציעים לנסות שוב (במקום ספינר אינסופי)
  clearTimeout(S.loadTimer);
  S.loadTimer = setTimeout(() => {
    if (S.user === user && (!S.loaded.s || !S.loaded.t)) $("view").innerHTML = `<div class="card hero-empty"><div class="he-ic">🐢</div><h2>הטעינה לוקחת יותר מדי זמן</h2>
      <p>בדקו שיש חיבור לאינטרנט. אם זה חוזר, "טעינה נקייה" מוחקת את הקבצים השמורים בטלפון (הנתונים שלכם שמורים בענן ולא נמחקים).</p>
      <div class="btns"><button class="btn pri grow" onclick="location.reload()">לנסות שוב</button><button class="btn grow" id="cleanReload">טעינה נקייה</button></div></div>`;
    const cr = $("cleanReload");
    if (cr) cr.onclick = async () => {
      try { (await navigator.serviceWorker.getRegistrations()).forEach(r => r.unregister()); } catch (e) {}
      try { (await caches.keys()).forEach(k => caches.delete(k)); } catch (e) {}
      location.replace(location.pathname + "?r=" + Date.now());
    };
  }, 15000);
  let creating = false;
  const ensureUser = async () => {
    if (creating) return; creating = true;
    try {
      const first = (user.displayName || "").split(" ")[0];
      await setDoc(userRef(), { ...C.defaultSettings(first), email: user.email || "", created: Date.now() });
    } catch (e) { fail(e); } finally { creating = false; }
  };
  S.unsub.push(onSnapshot(userRef(), s => {
    if (!s.exists()) { if (!s.metadata.fromCache) ensureUser(); return; }
    S.settings = { ...C.defaultSettings(), ...s.data() };
    S.loaded.s = true; render();
  }, fail));
  S.unsub.push(onSnapshot(txCol(), qs => {
    S.txs = qs.docs.map(d => ({ id: d.id, ...d.data() }));
    S.loaded.t = true; render();
  }, fail));
  S.unsub.push(onSnapshot(collection(db, "cd_users", user.uid, "months"), qs => {
    S.months = {}; qs.forEach(d => (S.months[d.id] = d.data())); render();
  }, fail));
}, e => ($("loginErr").textContent = authError(e)));

// החלקה ימינה/שמאלה מחליפה חודש (בית, תנועות, קבלה)
(() => {
  let x0 = null, y0 = 0, t0 = 0;
  const v = $("view");
  v.addEventListener("touchstart", e => {
    if (S.tab === "more" || e.touches.length > 1 || e.target.closest(".hscroll, .chips, input, textarea, select, .rc-preview")) { x0 = null; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now();
  }, { passive: true });
  v.addEventListener("touchend", e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6 || Date.now() - t0 > 600) return;
    // בעברית החודש הבא "נכנס" משמאל: החלקה ימינה = הבא
    const next = C.addMonths(S.ym, dx > 0 ? 1 : -1);
    if (next > C.monthOf(C.todayStr())) return;
    S.ym = next; buzz(5); render();
    v.classList.remove("slide-l", "slide-r"); void v.offsetWidth; v.classList.add(dx > 0 ? "slide-r" : "slide-l");
  }, { passive: true });
  v.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches(".tx[data-act=edit]")) e.target.click(); });
})();

// התקנה כאפליקציה
let installEvt = null;
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; if (S.tab === "more") render(); });
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
async function installApp() {
  if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice; if (r.outcome === "accepted") { installEvt = null; toast("הותקן 🎉"); render(); } return; }
  sheet(`<h2>התקנה במסך הבית</h2>
    ${isIOS() ? `<ol class="steps"><li>לוחצים על כפתור השיתוף <b>⎙</b> בתחתית Safari</li><li>בוחרים <b>"הוספה למסך הבית"</b></li><li>לוחצים <b>"הוסף"</b></li></ol>`
      : `<ol class="steps"><li>פותחים את התפריט של הדפדפן <b>⋮</b></li><li>בוחרים <b>"התקנת האפליקציה"</b> או <b>"הוספה למסך הבית"</b></li></ol>`}
    <p class="sub">האפליקציה תיפתח במסך מלא כמו כל אפליקציה אחרת.</p>
    <div class="btns"><button class="btn pri grow" data-act="close">הבנתי</button></div>`);
}

function go(tab, fromPop) {
  if (!fromPop && tab !== S.tab) pushNav({ tab });
  S.tab = tab;
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  render(); window.scrollTo({ top: 0 });
}

// ---------------------------------------------------------------------
//  ציור
// ---------------------------------------------------------------------
function render() {
  if (!S.loaded.s || !S.loaded.t) return;
  clearTimeout(S.loadTimer);
  const u = S.user;
  $("hello").textContent = `שלום${S.settings.name ? ", " + S.settings.name : ""}`;
  $("helloSub").textContent = C.monthName(C.monthOf(C.todayStr()));
  $("avatar").innerHTML = u.photoURL ? `<img src="${esc(u.photoURL)}" alt="" referrerpolicy="no-referrer">` : esc((S.settings.name || u.email || "?")[0]);
  const v = $("view");
  if (S.tab === "home") v.innerHTML = homeHTML();
  else if (S.tab === "tx") v.innerHTML = txHTML();
  else if (S.tab === "receipt") v.innerHTML = receiptTabHTML();
  else v.innerHTML = moreHTML();
  bindView();
}

const monthNav = () => `<div class="mnav">
  <button class="icon-btn" data-act="m-" aria-label="חודש קודם">›</button>
  <button class="mn" data-act="mNow">${C.monthName(S.ym)}${S.ym !== C.monthOf(C.todayStr()) ? `<small>חזרה לחודש הנוכחי</small>` : ""}</button>
  <button class="icon-btn" data-act="m+" aria-label="חודש הבא" ${S.ym >= C.monthOf(C.todayStr()) ? "disabled" : ""}>‹</button></div>`;

function txRow(t) {
  const c = cat(t.cat);
  const items = (t.items || []).filter(i => i.name);
  return `<div class="tx" role="button" tabindex="0" data-act="edit" data-id="${t.id}">
    <span class="tx-ic" style="--c:${c.color}">${c.icon}</span>
    <span class="tx-main"><span class="tx-d">${esc(t.desc || c.name)}</span>
      <span class="tx-s">${esc(c.name)}${items.length ? ` · ${items.length} מוצרים` : ""}${t.note ? " · 📝" : ""}</span></span>
    <span class="tx-r"><span class="tx-a ${t.type}">${t.type === INCOME ? "+" : "-"}${money(t.amount)}</span>
      ${t.type === EXPENSE && refundMode() ? `<button class="rf ${t.refund ? "on" : ""}" data-act="rf" data-id="${t.id}" aria-label="מגיע החזר">${t.refund ? "✓ להחזר" : "עליי"}</button>` : ""}</span>
  </div>`;
}
function groupByDay(list) {
  const out = []; let last = null;
  for (const t of C.sortTx(list)) {
    if (t.date !== last) { out.push(`<div class="day">${C.dayLabel(t.date)}</div>`); last = t.date; }
    out.push(txRow(t));
  }
  return out.join("");
}

function homeHTML() {
  const bal = C.balance(S.txs);
  const mtx = C.monthTx(S.txs, S.ym);
  const tot = C.totals(mtx);
  const bc = C.byCategory(mtx, EXPENSE);
  const max = bc[0]?.sum || 1;
  const recent = C.sortTx(S.txs).slice(0, 6);
  let allowCard = "";
  if (al().enabled) {
    const r = C.receiptFor(S.txs, S.settings, S.ym);
    const paid = S.months[S.ym]?.paid || 0;
    const due = Math.max(0, r.due - paid);
    allowCard = `<button class="card allow" data-act="toReceipt">
      <div><div class="lbl">${al().mode === "expenses" ? "החזר הוצאות" : "דמי כיס"} · ${C.monthName(S.ym)}</div>
      <div class="big">${money(due)}</div>
      <div class="sub2">${due ? `${al().mode === "expenses" ? `${r.count} הוצאות להחזר` : "סכום חודשי קבוע"}${paid ? ` · כבר הועבר ${money(paid)}` : ""}` : (r.due ? "הכל הועבר ✓" : "אין כרגע מה להחזיר")}</div></div>
      <span class="go">לקבלה ←</span></button>`;
  }
  return `
  <div class="card balance ${bal < 0 ? "minus" : ""}">
    <div class="lbl">היתרה שלי</div>
    <div class="bal">${money(bal)}</div>
    <div class="cc-deco"></div>
  </div>
  ${allowCard}
  ${monthNav()}
  <div class="kpis">
    <div class="kpi in"><span>הכנסות</span><b>${money(tot.inc)}</b></div>
    <div class="kpi out"><span>הוצאות</span><b>${money(tot.exp)}</b></div>
    <div class="kpi"><span>נשאר</span><b class="${tot.net < 0 ? "neg" : ""}">${money(tot.net)}</b></div>
  </div>
  <div class="card">
    <div class="ch"><h3>לאן הלך הכסף</h3><span class="muted">${bc.length ? money(tot.exp) : ""}</span></div>
    ${bc.length ? `<div class="bars">${bc.map(x => { const c = cat(x.cat); return `<button class="bar" data-act="catFilter" data-cat="${esc(x.cat)}">
      <span class="bl"><span class="bi">${c.icon}</span>${esc(c.name)}</span>
      <span class="bt"><span style="width:${Math.max(4, Math.round(x.sum / max * 100))}%;background:${c.color}"></span></span>
      <span class="bv">${money(x.sum)}</span></button>`; }).join("")}</div>` : `<div class="empty-s">עוד אין הוצאות ב${C.monthName(S.ym)}</div>`}
  </div>
  <div class="card">
    <div class="ch"><h3>אחרונות</h3><button class="link" data-act="toTx">הכל</button></div>
    ${recent.length ? `<div class="list">${recent.map(txRow).join("")}</div>` : `<div class="empty-s">עוד אין תנועות. לחצו על + כדי להוסיף, או <button class="link" data-act="import">ייבאו קובץ</button></div>`}
  </div>`;
}

function txHTML() {
  let list = C.monthTx(S.txs, S.ym);
  const tot = C.totals(list);
  if (S.filter === EXPENSE || S.filter === INCOME) list = list.filter(t => t.type === S.filter);
  if (S.filter === "refund") list = list.filter(t => t.type === EXPENSE && t.refund);
  if (S.filter.startsWith("cat:")) list = list.filter(t => t.cat === S.filter.slice(4));
  const q = S.q.trim().toLowerCase();
  if (q) list = C.sortTx(S.txs).filter(t => (t.desc || "").toLowerCase().includes(q) || (t.note || "").toLowerCase().includes(q) || cat(t.cat).name.includes(q) || (t.items || []).some(i => (i.name || "").toLowerCase().includes(q)) || String(t.amount / 100).includes(q));
  const chips = [["all", "הכל"], [EXPENSE, "הוצאות"], [INCOME, "הכנסות"]];
  if (refundMode()) chips.push(["refund", "להחזר"]);
  if (S.filter.startsWith("cat:")) chips.push([S.filter, cat(S.filter.slice(4)).icon + " " + cat(S.filter.slice(4)).name]);
  return `
  ${q ? "" : monthNav()}
  <div class="search"><input id="q" type="search" placeholder="חיפוש בכל התנועות…" value="${esc(S.q)}" autocomplete="off"></div>
  ${q ? `<div class="muted pad">נמצאו ${list.length} תנועות</div>` : `<div class="chips">${chips.map(([k, l]) => `<button class="chip-btn ${S.filter === k ? "on" : ""}" data-act="filter" data-f="${esc(k)}">${esc(l)}</button>`).join("")}</div>
  <div class="mini-tot"><span class="in">+${money(tot.inc)}</span><span class="out">-${money(tot.exp)}</span></div>`}
  <div class="list">${list.length ? groupByDay(list) : `<div class="empty-s">אין תנועות להצגה</div>`}</div>`;
}

function receiptTabHTML() {
  if (!al().enabled) return `
    <div class="card hero-empty">
      <div class="he-ic">🧾</div>
      <h2>קבלה חודשית לאבא</h2>
      <p>הפעילו דמי כיס חודשיים כדי להפיק קבלה מסודרת עם הסכום לטעינה בכרטיס. אפשר לבחור סכום קבוע, או החזר לפי ההוצאות שסימנתם.</p>
      <button class="btn pri" data-act="allowance">הפעלת דמי כיס</button>
    </div>`;
  const m = S.months[S.ym] || {};
  const r = C.receiptFor(S.txs, S.settings, S.ym);
  const paid = m.paid || 0;
  const bonuses = C.monthTx(S.txs, S.ym).filter(t => t.type === INCOME && t.src === "bonus");
  const due = Math.max(0, r.due - paid);
  const html = receiptHTML({ settings: S.settings, txs: S.txs, ym: S.ym, paid, includeInfo: S.rcInfo, number: m.no ? receiptNumber(S.ym, m.no) : receiptNumber(S.ym, (S.settings.receiptNo || 0) + 1) });
  return `
  ${monthNav()}
  <div class="rc-actions sticky-act">
    <button class="btn pri grow" data-act="rcShare">📤 שיתוף לאבא</button>
    <button class="btn" data-act="rcPdf">PDF</button>
    <button class="btn" data-act="rcPng">תמונה</button>
  </div>
  <label class="switch-row"><span>להוסיף פירוט ${al().mode === "fixed" ? "של ההוצאות שלי" : "של הוצאות שלא להחזר"} (לידיעה)</span><input type="checkbox" id="rcInfo" ${S.rcInfo ? "checked" : ""}><i></i></label>
  ${refundMode() ? `<button class="btn ghost block" data-act="pickRefunds">סימון הוצאות להחזר (${r.count}/${C.monthTx(S.txs, S.ym).filter(t => t.type === EXPENSE).length})</button>` : ""}
  <div class="card paid-card">
    <div class="pc-row">
    ${due > 0 ? `<div class="grow"><b>${esc(S.settings.parent || "אבא")} טען לך?</b><div class="muted">נוסיף הכנסה של ${money(due)} ונסמן שהחודש שולם</div></div>
      <button class="btn ok" data-act="markPaid">✓ שולם</button>`
      : paid ? `<div class="grow"><b>שולם ✓</b><div class="muted">הועברו ${money(paid)} עבור ${C.monthName(S.ym)}</div></div><button class="btn" data-act="unpay">ביטול</button>`
        : `<div class="grow muted">אין סכום לטעינה בחודש הזה</div>`}
    </div>
    <div class="pc-row bonus-row">
      <div class="grow"><b>⭐ בונוס</b><div class="muted">${bonuses.length ? `החודש: ${bonuses.map(b => money(b.amount)).join(" + ")}` : `${esc(S.settings.parent || "אבא")} הוסיף משהו מעבר?`}</div></div>
      <button class="btn bonus" data-act="bonus">+ שילם בונוס</button>
    </div>
  </div>
  <div class="rc-preview"><div class="rc-scale">${html}</div></div>`;
}

function moreHTML() {
  const s = S.settings;
  return `
  ${isStandalone() ? "" : `<button class="card install-card" data-act="install"><span class="ii">📲</span><span class="grow"><b>התקנה במסך הבית</b><small>פתיחה בלחיצה אחת, במסך מלא</small></span><span class="go">←</span></button>`}
  <div class="card">
    <h3>פרטים</h3>
    <label class="fld"><span>השם שלי (מופיע בקבלה)</span><input id="setName" value="${esc(s.name)}" maxlength="40"></label>
    <label class="fld"><span>הקבלה נשלחת אל</span><input id="setParent" value="${esc(s.parent)}" maxlength="30" placeholder="אבא"></label>
  </div>
  <div class="card">
    <div class="ch"><h3>דמי כיס חודשיים</h3><span class="tag ${al().enabled ? "on" : ""}">${al().enabled ? (al().mode === "expenses" ? "לפי הוצאות" : "קבוע " + money(al().amount)) : "כבוי"}</span></div>
    <p class="muted">${al().enabled ? (al().mode === "expenses" ? "בכל הוצאה מסמנים אם מגיע עליה החזר, ובסוף החודש הקבלה מסכמת אותן." : "בכל חודש מגיע סכום קבוע, והקבלה מבקשת אותו.") : "כבוי. הפעילו כדי לקבל קבלה חודשית לאבא."}</p>
    <button class="btn block" data-act="allowance">הגדרות דמי כיס</button>
  </div>
  <div class="card">
    <h3>קטגוריות</h3>
    <div class="cat-grid">${cats().map(c => `<span class="cat-pill" style="--c:${c.color}">${c.icon} ${esc(c.name)}</span>`).join("")}</div>
    <button class="btn block" data-act="cats">עריכת קטגוריות</button>
  </div>
  <div class="card">
    <h3>ייבוא וייצוא</h3>
    <p class="muted">אפשר לייבא דפי חיוב PDF של כאל, ייצוא הודעות SMS מהבנק או מחברת האשראי, גיבוי של Money Manager, קבצי Excel/CSV, או גיבוי של האפליקציה. לפני הייבוא תראו את כל התנועות ותבחרו מה להכניס, וכפילויות יסומנו.</p>
    <button class="btn pri block" data-act="import">📥 ייבוא קובץ</button>
    <div class="btns"><button class="btn grow" data-act="expCsv">ייצוא ל-Excel (CSV)</button><button class="btn grow" data-act="expJson">גיבוי מלא (JSON)</button></div>
  </div>
  <div class="card">
    <h3>חשבון</h3>
    <div class="muted">${esc(S.user.email || "")} · ${S.txs.length} תנועות</div>
    <div class="btns"><button class="btn grow" data-act="logout">התנתקות</button><button class="btn danger grow" data-act="wipe">מחיקת כל הנתונים</button></div>
  </div>
  <div class="foot muted">כרטיס · הנתונים שמורים בחשבון שלך ורק את/ה רואה אותם</div>`;
}

// ---------------------------------------------------------------------
//  אירועים
// ---------------------------------------------------------------------
function bindView() {
  const v = $("view");
  v.onclick = async e => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const a = el.dataset.act;
    if (a === "m+") { S.ym = C.addMonths(S.ym, 1); render(); }
    else if (a === "m-") { S.ym = C.addMonths(S.ym, -1); render(); }
    else if (a === "mNow") { S.ym = C.monthOf(C.todayStr()); render(); }
    else if (a === "rf") {
      const t = S.txs.find(x => x.id === el.dataset.id); if (!t) return;
      buzz(); el.classList.toggle("on"); el.textContent = t.refund ? "עליי" : "✓ להחזר";
      updateDoc(doc(txCol(), t.id), { refund: !t.refund, u: Date.now() }).catch(fail);
    }
    else if (a === "install") installApp();
    else if (a === "edit") editTx(S.txs.find(t => t.id === el.dataset.id));
    else if (a === "toTx") { S.filter = "all"; go("tx"); }
    else if (a === "toReceipt") go("receipt");
    else if (a === "catFilter") { S.filter = "cat:" + el.dataset.cat; go("tx"); }
    else if (a === "filter") { S.filter = el.dataset.f; render(); }
    else if (a === "import") $("fileIn").click();
    else if (a === "allowance") allowanceSheet();
    else if (a === "cats") catsSheet();
    else if (a === "expCsv") download(new Blob([C.toCSV(S.txs, S.settings)], { type: "text/csv;charset=utf-8" }), `card-${C.todayStr()}.csv`);
    else if (a === "expJson") exportJson();
    else if (a === "logout") logout();
    else if (a === "wipe") wipe();
    else if (a === "rcShare" || a === "rcPdf" || a === "rcPng") exportReceipt(a, el);
    else if (a === "markPaid") markPaid();
    else if (a === "unpay") unpay();
    else if (a === "bonus") bonusSheet();
    else if (a === "pickRefunds") pickRefunds();
  };
  const q = $("q");
  if (q) {
    q.oninput = () => { S.q = q.value; const pos = q.selectionStart; render(); const n = $("q"); n.focus(); n.setSelectionRange(pos, pos); };
  }
  const rcInfo = $("rcInfo");
  if (rcInfo) rcInfo.onchange = () => { S.rcInfo = rcInfo.checked; render(); };
  const sn = $("setName"), sp = $("setParent");
  if (sn) sn.onchange = () => updateDoc(userRef(), { name: sn.value.trim().slice(0, 40) }).then(() => toast("נשמר")).catch(fail);
  if (sp) sp.onchange = () => updateDoc(userRef(), { parent: sp.value.trim().slice(0, 30) || "אבא" }).then(() => toast("נשמר")).catch(fail);
}

// ---------------------------------------------------------------------
//  הוספה / עריכה של תנועה
// ---------------------------------------------------------------------
function editTx(t) {
  const isNew = !t;
  const d = t ? { ...t, items: (t.items || []).map(i => ({ ...i })) } : {
    type: EXPENSE, amount: 0, date: C.todayStr(),
    cat: "", desc: "", note: "", refund: !!al().refundDefault, items: []
  };
  let catTouched = !isNew;
  const descs = [...new Set(C.sortTx(S.txs).map(x => x.desc).filter(Boolean))].slice(0, 200);
  const yest = (() => { const x = new Date(); x.setDate(x.getDate() - 1); return C.ymd(x); })();
  const s = sheet(`
    <div class="sheet-head">
      <button class="icon-btn sm x" data-act="close" aria-label="סגירה">✕</button>
      <div class="seg" id="tType"><button data-act="type" data-v="expense" class="${d.type === EXPENSE ? "on" : ""}">הוצאה</button><button data-act="type" data-v="income" class="${d.type === INCOME ? "on" : ""}">הכנסה</button></div>
    </div>
    <div class="amt"><span>₪</span><input id="tAmt" inputmode="decimal" enterkeyhint="next" placeholder="0" value="${d.amount ? (d.amount / 100) : ""}" ${isNew ? "autofocus" : ""} autocomplete="off"></div>
    ${isNew ? `<div class="hscroll quick" id="tQuick"></div>` : ""}
    <div class="fld"><input id="tDesc" list="descList" value="${esc(d.desc)}" maxlength="120" placeholder="על מה? (למשל: פלאפל עם החבר'ה)" enterkeyhint="done" autocomplete="off"></div>
    <datalist id="descList">${descs.map(x => `<option value="${esc(x)}">`).join("")}</datalist>
    <div class="hscroll cat-row-pick" id="tCats"></div>
    <div class="date-chips" id="tDates">
      <button data-act="dt" data-v="${C.todayStr()}">היום</button>
      <button data-act="dt" data-v="${yest}">אתמול</button>
      <label class="dt-other"><span id="tDateLbl">📅 תאריך</span><input id="tDate" type="date" value="${d.date}"></label>
    </div>
    <label class="switch-row ${d.type === EXPENSE && refundMode() ? "" : "hidden"}" id="tRefundRow"><span>מגיע לי החזר על זה</span><input type="checkbox" id="tRefund" ${d.refund ? "checked" : ""}><i></i></label>
    <details class="items" id="tItemsBox" ${d.items.length ? "open" : ""}><summary>🧾 פירוט מוצרים <span class="muted" id="tItemsSum"></span></summary>
      <div id="tItems"></div>
      <div class="btns"><button class="btn sm" data-act="addItem">+ מוצר</button><button class="btn sm ghost hidden" id="useSum" data-act="useSum">להשתמש בסכום הפירוט</button></div>
    </details>
    <details class="items" ${d.note ? "open" : ""}><summary>📝 הערה</summary><textarea id="tNote" rows="2" maxlength="500" placeholder="לא חובה">${esc(d.note || "")}</textarea></details>
    <div class="btns sticky">
      <button class="btn pri grow big" data-act="save">${isNew ? "הוספה" : "שמירה"}</button>
      ${isNew ? "" : `<button class="btn danger" data-act="del" aria-label="מחיקה">🗑</button>`}
    </div>`, async (act, el, root, close) => {
    if (act === "type") {
      d.type = el.dataset.v;
      root.querySelectorAll("#tType button").forEach(b => b.classList.toggle("on", b.dataset.v === d.type));
      if (!cats(d.type).some(c => c.id === d.cat)) { d.cat = ""; catTouched = false; autoCat(); }
      drawCats();
      root.querySelector("#tRefundRow").classList.toggle("hidden", !(d.type === EXPENSE && refundMode()));
      drawQuick();
    } else if (act === "cat") { d.cat = el.dataset.id; catTouched = true; buzz(5); drawCats(); }
    else if (act === "dt") { root.querySelector("#tDate").value = el.dataset.v; drawDates(); }
    else if (act === "quick") {
      const q = quick[Number(el.dataset.i)]; if (!q) return;
      buzz();
      root.querySelector("#tDesc").value = q.desc; d.cat = q.cat; catTouched = true;
      if (!C.toAgorot(root.querySelector("#tAmt").value)) { root.querySelector("#tAmt").value = q.amount / 100; amtW(); }
      if (q.type === EXPENSE && refundMode()) root.querySelector("#tRefund").checked = q.refund;
      drawCats();
    }
    else if (act === "addItem") { readItems(); d.items.push({ name: "", qty: 1, price: 0 }); drawItems(true); }
    else if (act === "delItem") { readItems(); d.items.splice(Number(el.dataset.i), 1); drawItems(); }
    else if (act === "useSum") { readItems(); const sum = itemsSum(); if (sum) root.querySelector("#tAmt").value = sum / 100; }
    else if (act === "save") {
      readItems();
      const amount = C.toAgorot(root.querySelector("#tAmt").value);
      const desc = root.querySelector("#tDesc").value.trim();
      const date = root.querySelector("#tDate").value;
      if (!amount || isNaN(amount) || amount <= 0) return toast("צריך סכום");
      if (amount > 10000000) return toast("הסכום גדול מדי");
      if (!C.validDate(date)) return toast("תאריך לא תקין");
      if (!d.cat) d.cat = C.autoCategory(desc, { type: d.type, rules: S.settings.rules, cats: cats() });
      const items = d.items.filter(i => i.name.trim()).map(i => ({ name: i.name.trim().slice(0, 80), qty: Math.max(1, Math.min(999, Math.round(i.qty || 1))), price: Math.max(0, Math.round(i.price || 0)) })).slice(0, 50);
      const data = {
        type: d.type, amount, date, cat: d.cat, desc: desc.slice(0, 120), note: root.querySelector("#tNote").value.trim().slice(0, 500),
        refund: d.type === EXPENSE ? root.querySelector("#tRefund").checked : false, items, u: Date.now()
      };
      const ref = isNew ? doc(txCol()) : doc(txCol(), t.id);
      if (isNew) { data.t = Date.now(); data.src = "manual"; }
      close(); buzz(12);
      try {
        if (isNew) await setDoc(ref, data); else await updateDoc(ref, data);
        // לומדים: התיאור הזה שייך לקטגוריה הזו
        const auto = C.autoCategory(desc, { type: d.type, cats: cats() });
        const key = C.normDesc(desc);
        if (desc && catTouched && auto !== d.cat && S.settings.rules?.[key] !== d.cat && Object.keys(S.settings.rules || {}).length < 400)
          updateDoc(userRef(), new FieldPath("rules", key), d.cat).catch(() => {});
        if (date.slice(0, 7) !== S.ym) { S.ym = date.slice(0, 7); render(); }
        toast(isNew ? "נוסף" : "נשמר");
      } catch (e) { fail(e); }
    } else if (act === "del") {
      close();
      try {
        await deleteDoc(doc(txCol(), t.id));
        const { id, ...rest } = t;
        toast("נמחק", 5000, { label: "ביטול", run: () => setDoc(doc(txCol(), id), rest).catch(fail) });
      } catch (e) { fail(e); }
    }
  });
  const root = s.root;
  function autoCat() {
    if (catTouched) return;
    const desc = root.querySelector("#tDesc").value;
    d.cat = desc.trim() ? C.autoCategory(desc, { type: d.type, rules: S.settings.rules, cats: cats() }) : "";
    if (d.cat === "other" || d.cat === "other_in") d.cat = desc.trim().length > 2 ? d.cat : "";
    drawCats();
  }
  function drawCats() {
    const box = root.querySelector("#tCats");
    box.innerHTML = cats(d.type).map(c => `<button data-act="cat" data-id="${esc(c.id)}" class="${d.cat === c.id ? "on" : ""}" style="--c:${c.color}"><span>${c.icon}</span>${esc(c.name)}</button>`).join("");
    const on = box.querySelector(".on");
    if (on) on.scrollIntoView({ block: "nearest", inline: "center" });
  }
  function drawDates() {
    const v = root.querySelector("#tDate").value;
    let other = true;
    root.querySelectorAll("#tDates [data-act=dt]").forEach(b => { const m = b.dataset.v === v; b.classList.toggle("on", m); if (m) other = false; });
    root.querySelector(".dt-other").classList.toggle("on", other);
    root.querySelector("#tDateLbl").textContent = other && v ? "📅 " + C.fmtDateShort(v) : "📅 תאריך";
  }
  // קיצורים: מה שהכי הרבה חוזר ב-90 הימים האחרונים
  const quick = [];
  function drawQuick() {
    const box = root.querySelector("#tQuick"); if (!box) return;
    const since = (() => { const x = new Date(); x.setDate(x.getDate() - 90); return C.ymd(x); })();
    const m = new Map();
    for (const t of C.sortTx(S.txs)) {
      if (t.type !== d.type || !t.desc || t.date < since || t.src === "adjust") continue;
      const k = C.normDesc(t.desc);
      const e = m.get(k) || { n: 0, desc: t.desc, cat: t.cat, amount: t.amount, refund: !!t.refund, type: t.type };
      e.n++; m.set(k, e);
    }
    quick.length = 0; quick.push(...[...m.values()].sort((a, b) => b.n - a.n).slice(0, 10));
    box.innerHTML = quick.map((q, i) => `<button data-act="quick" data-i="${i}"><span>${cat(q.cat).icon}</span>${esc(q.desc.length > 18 ? q.desc.slice(0, 17) + "…" : q.desc)} <b>${money(q.amount)}</b></button>`).join("");
    box.classList.toggle("hidden", !quick.length);
  }
  const itemsSum = () => d.items.reduce((s, i) => s + (i.price || 0) * (i.qty || 1), 0);
  function readItems() {
    root.querySelectorAll(".item-row").forEach((r, i) => {
      if (!d.items[i]) return;
      d.items[i].name = r.querySelector(".it-n").value;
      d.items[i].qty = Number(r.querySelector(".it-q").value) || 1;
      const p = C.toAgorot(r.querySelector(".it-p").value); d.items[i].price = isNaN(p) ? 0 : p;
    });
  }
  function drawItems(focusLast) {
    root.querySelector("#tItems").innerHTML = d.items.map((i, k) => `<div class="item-row">
      <input class="it-n" placeholder="מוצר" value="${esc(i.name)}" maxlength="80">
      <input class="it-q" type="number" min="1" max="999" value="${i.qty || 1}" aria-label="כמות">
      <input class="it-p" inputmode="decimal" placeholder="מחיר" value="${i.price ? i.price / 100 : ""}" aria-label="מחיר ליחידה">
      <button class="icon-btn sm" data-act="delItem" data-i="${k}" aria-label="הסרה">✕</button></div>`).join("");
    sumLabel();
    if (focusLast) { const ins = root.querySelectorAll(".item-row .it-n"); ins[ins.length - 1]?.focus(); }
  }
  function sumLabel() {
    readItems();
    const sum = itemsSum();
    root.querySelector("#tItemsSum").textContent = d.items.length ? `(${d.items.length}${sum ? " · " + money(sum) : ""})` : "";
    root.querySelector("#useSum").classList.toggle("hidden", !sum || sum === C.toAgorot(root.querySelector("#tAmt").value));
  }
  root.querySelector("#tItems").addEventListener("input", sumLabel);
  const amtW = () => { const a = root.querySelector("#tAmt"); a.style.width = Math.max(1.6, (a.value || a.placeholder).length * 0.62 + 0.6) + "em"; };
  root.querySelector("#tAmt").addEventListener("input", () => { sumLabel(); amtW(); });
  amtW();
  root.querySelector("#tDesc").addEventListener("input", autoCat);
  root.querySelector("#tAmt").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); root.querySelector("#tDesc").focus(); } });
  root.querySelector("#tDesc").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
  root.querySelector("#tDate").addEventListener("change", drawDates);
  drawCats(); drawItems(); drawDates(); drawQuick();
}

// ---------------------------------------------------------------------
//  דמי כיס
// ---------------------------------------------------------------------
function allowanceSheet() {
  const a = { enabled: false, mode: "fixed", amount: 0, refundDefault: true, ...al() };
  const s = sheet(`
    <h2>דמי כיס חודשיים</h2>
    <label class="switch-row"><span><b>להפעיל דמי כיס</b></span><input type="checkbox" id="aOn" ${a.enabled ? "checked" : ""}><i></i></label>
    <div id="aBody" class="${a.enabled ? "" : "dim"}">
      <div class="opts">
        <button class="opt ${a.mode === "fixed" ? "on" : ""}" data-act="mode" data-v="fixed"><b>💰 סכום קבוע</b><span>כל חודש אותו סכום, לא משנה על מה הוצאתי</span></button>
        <button class="opt ${a.mode === "expenses" ? "on" : ""}" data-act="mode" data-v="expenses"><b>🧾 לפי ההוצאות שלי</b><span>בכל הוצאה מסמנים אם מגיע עליה החזר, ובסוף החודש מקבלים את הסכום שלהן</span></button>
      </div>
      <label class="fld ${a.mode === "fixed" ? "" : "hidden"}" id="aAmtF"><span>סכום חודשי</span><div class="amt sm"><span>₪</span><input id="aAmt" inputmode="decimal" value="${a.amount ? a.amount / 100 : ""}" placeholder="0"></div></label>
      <label class="switch-row ${a.mode === "expenses" ? "" : "hidden"}" id="aDefF"><span>הוצאה חדשה מסומנת כ"מגיע החזר" כברירת מחדל</span><input type="checkbox" id="aDef" ${a.refundDefault ? "checked" : ""}><i></i></label>
    </div>
    <div class="btns"><button class="btn pri grow" data-act="save">שמירה</button><button class="btn" data-act="close">ביטול</button></div>`,
    async (act, el, root, close) => {
      if (act === "mode") {
        a.mode = el.dataset.v;
        root.querySelectorAll(".opt").forEach(b => b.classList.toggle("on", b.dataset.v === a.mode));
        root.querySelector("#aAmtF").classList.toggle("hidden", a.mode !== "fixed");
        root.querySelector("#aDefF").classList.toggle("hidden", a.mode !== "expenses");
      } else if (act === "save") {
        a.enabled = root.querySelector("#aOn").checked;
        const amt = C.toAgorot(root.querySelector("#aAmt").value);
        a.amount = isNaN(amt) ? 0 : Math.max(0, Math.min(amt, 10000000));
        a.refundDefault = root.querySelector("#aDef").checked;
        if (a.enabled && a.mode === "fixed" && !a.amount) return toast("צריך סכום חודשי");
        close();
        updateDoc(userRef(), { allowance: a }).then(() => toast("נשמר")).catch(fail);
      }
    });
  s.root.querySelector("#aOn").onchange = e => s.root.querySelector("#aBody").classList.toggle("dim", !e.target.checked);
}

// סימון מהיר של הוצאות החודש: מגיע החזר או לא
function pickRefunds() {
  const list = C.sortTx(C.monthTx(S.txs, S.ym).filter(t => t.type === EXPENSE));
  const sel = new Map(list.map(t => [t.id, !!t.refund]));
  const sum = () => list.filter(t => sel.get(t.id)).reduce((s, t) => s + t.amount, 0);
  const s = sheet(`<h2>מה מגיע לי להחזר? · ${C.monthName(S.ym)}</h2>
    <div class="btns"><button class="btn sm" data-act="all">הכל</button><button class="btn sm" data-act="none">כלום</button><span class="grow"></span><b id="pSum"></b></div>
    <div class="pick-list">${list.map(t => { const c = cat(t.cat); return `<label class="pick"><input type="checkbox" data-id="${t.id}" ${sel.get(t.id) ? "checked" : ""}><span class="tx-ic sm" style="--c:${c.color}">${c.icon}</span><span class="grow"><b>${esc(t.desc || c.name)}</b><small>${C.fmtDateShort(t.date)} · ${esc(c.name)}</small></span><span>${money(t.amount)}</span></label>`; }).join("") || `<div class="empty-s">אין הוצאות בחודש הזה</div>`}</div>
    <div class="btns"><button class="btn pri grow" data-act="save">שמירה</button><button class="btn" data-act="close">ביטול</button></div>`,
    async (act, el, root, close) => {
      if (act === "all" || act === "none") { root.querySelectorAll(".pick input").forEach(i => { i.checked = act === "all"; sel.set(i.dataset.id, i.checked); }); upd(); }
      if (act === "save") {
        close();
        const changed = list.filter(t => !!t.refund !== sel.get(t.id));
        for (let i = 0; i < changed.length; i += 400) {
          const b = writeBatch(db);
          changed.slice(i, i + 400).forEach(t => b.update(doc(txCol(), t.id), { refund: sel.get(t.id), u: Date.now() }));
          await b.commit().catch(fail);
        }
        toast(changed.length ? `עודכנו ${changed.length} הוצאות` : "לא היה שינוי");
      }
    }, { wide: true });
  const upd = () => (s.root.querySelector("#pSum").textContent = "להחזר: " + money(sum()));
  s.root.querySelector(".pick-list").addEventListener("change", e => { if (e.target.dataset.id) { sel.set(e.target.dataset.id, e.target.checked); upd(); } });
  upd();
}

// ---------------------------------------------------------------------
//  קבלה: ייצוא, שיתוף וסימון ששולם
// ---------------------------------------------------------------------
async function receiptNo() {
  const m = S.months[S.ym] || {};
  if (m.no) return m.no;
  const no = (S.settings.receiptNo || 0) + 1;
  const b = writeBatch(db);
  b.set(monthRef(S.ym), { no }, { merge: true });
  b.update(userRef(), { receiptNo: no });
  await b.commit();
  return no;
}
async function exportReceipt(kind, btn) {
  const old = btn.innerHTML;
  btn.disabled = true; btn.innerHTML = `<span class="spin sm"></span>`;
  try {
    const no = await receiptNo().catch(() => (S.settings.receiptNo || 0) + 1);
    const number = receiptNumber(S.ym, no);
    const html = receiptHTML({ settings: S.settings, txs: S.txs, ym: S.ym, paid: S.months[S.ym]?.paid || 0, includeInfo: S.rcInfo, number });
    const base = `קבלה ${C.monthName(S.ym)}${S.settings.name ? " - " + S.settings.name : ""}`.replace(/[\\/:*?"<>|]/g, "");
    if (kind === "rcPng") { download(await receiptPNG(html), base + ".png"); }
    else if (kind === "rcPdf") { download(await receiptPDF(html), base + ".pdf"); }
    else {
      const blob = await receiptPDF(html);
      const due = Math.max(0, C.receiptFor(S.txs, S.settings, S.ym).due - (S.months[S.ym]?.paid || 0));
      const text = `היי ${S.settings.parent || "אבא"}, מצורפת הקבלה ל${C.monthName(S.ym)}. לטעינה בכרטיס: ${money2(due)} 🙏`;
      if (!(await shareFile(blob, base + ".pdf", text))) { download(blob, base + ".pdf"); toast("השיתוף לא נתמך כאן, הקובץ ירד למכשיר"); }
    }
  } catch (e) { console.error(e); toast("לא הצלחתי להפיק את הקבלה: " + (e.message || e), 4000); }
  finally { btn.disabled = false; btn.innerHTML = old; }
}
async function markPaid() {
  const r = C.receiptFor(S.txs, S.settings, S.ym);
  const m = S.months[S.ym] || {};
  const due = Math.max(0, r.due - (m.paid || 0));
  if (!due) return;
  const ok = await confirmSheet(`${S.settings.parent || "אבא"} טען ${money2(due)}?`, `תתווסף הכנסה "${al().mode === "expenses" ? "החזר הוצאות" : "דמי כיס"} ${C.monthName(S.ym)}" עם התאריך של היום.`, "כן, התקבל");
  if (!ok) return;
  const ref = doc(txCol());
  const catId = cats(INCOME).some(c => c.id === (al().mode === "expenses" ? "refund" : "allowance")) ? (al().mode === "expenses" ? "refund" : "allowance") : (cats(INCOME)[0]?.id || "other_in");
  const b = writeBatch(db);
  b.set(ref, { type: INCOME, amount: due, date: C.todayStr(), cat: catId, desc: `${al().mode === "expenses" ? "החזר הוצאות" : "דמי כיס"} ${C.monthName(S.ym)}`, note: "", refund: false, items: [], t: Date.now(), u: Date.now(), src: "paid" });
  b.set(monthRef(S.ym), { paid: (m.paid || 0) + due, paidAt: Date.now(), paidTx: [...(m.paidTx || []), ref.id].slice(-20) }, { merge: true });
  b.commit().then(() => toast("מעולה! סומן ששולם 🎉")).catch(fail);
}
// בונוס מאבא: הכנסה נוספת (לא חלק מדמי הכיס / ההחזר)
function bonusSheet() {
  const parent = S.settings.parent || "אבא";
  const inMonth = S.ym === C.monthOf(C.todayStr());
  sheet(`<div class="sheet-head"><button class="icon-btn sm x" data-act="close" aria-label="סגירה">✕</button><h2 class="grow">⭐ ${esc(parent)} שילם בונוס</h2></div>
    <p class="sub">כמה ${esc(parent)} טען לכרטיס?</p>
    <div class="amt"><span>₪</span><input id="bAmt" inputmode="decimal" placeholder="0" autofocus autocomplete="off" enterkeyhint="done"></div>
    <div class="hscroll quick" id="bQuick">${[20, 50, 100, 200].map(v => `<button data-act="q" data-v="${v}">₪${v}</button>`).join("")}</div>
    <label class="fld"><span>על מה? (לא חובה)</span><input id="bWhy" maxlength="80" placeholder="תעודה, יום הולדת, עזרה בבית…"></label>
    ${inMonth ? "" : `<p class="muted">התאריך יהיה 1 ב${C.monthName(S.ym)}. כדי לרשום להיום, חזרו לחודש הנוכחי.</p>`}
    <div class="btns sticky"><button class="btn pri grow big" data-act="save">הוספת הבונוס</button></div>`,
    async (act, el, root, close) => {
      if (act === "q") { root.querySelector("#bAmt").value = el.dataset.v; buzz(5); }
      if (act !== "save") return;
      const amount = C.toAgorot(root.querySelector("#bAmt").value);
      if (!amount || isNaN(amount) || amount <= 0 || amount > 10000000) return toast("צריך סכום");
      const why = root.querySelector("#bWhy").value.trim();
      close(); buzz(12);
      try {
        // קטגוריית "בונוס" נוספת אוטומטית אם עוד אין כזו
        if (!cats(INCOME).some(c => c.id === "bonus")) {
          const def = C.DEFAULT_CATS.find(c => c.id === "bonus");
          await updateDoc(userRef(), { cats: [...cats(), def] });
        }
        await setDoc(doc(txCol()), {
          type: INCOME, amount, date: inMonth ? C.todayStr() : S.ym + "-01", cat: "bonus",
          desc: `בונוס מ${parent}${why ? ": " + why : ""}`.slice(0, 120), note: "", refund: false, items: [], t: Date.now(), u: Date.now(), src: "bonus"
        });
        toast(`איזה כיף! נוסף בונוס של ${money(amount)} ⭐`);
      } catch (e) { fail(e); }
    });
}
async function unpay() {
  const m = S.months[S.ym] || {};
  const ok = await confirmSheet("לבטל את סימון התשלום?", "גם ההכנסה שנוספה אוטומטית תימחק.", "ביטול הסימון", true);
  if (!ok) return;
  const b = writeBatch(db);
  for (const id of m.paidTx || []) if (S.txs.some(t => t.id === id)) b.delete(doc(txCol(), id));
  b.set(monthRef(S.ym), { paid: 0, paidAt: 0, paidTx: [] }, { merge: true });
  b.commit().then(() => toast("בוטל")).catch(fail);
}

// ---------------------------------------------------------------------
//  קטגוריות
// ---------------------------------------------------------------------
function catsSheet() {
  let type = EXPENSE;
  const s = sheet(`<h2>קטגוריות</h2>
    <div class="seg" id="cType"><button data-act="ct" data-v="expense" class="on">הוצאות</button><button data-act="ct" data-v="income">הכנסות</button></div>
    <div id="cList" class="cat-list"></div>
    <button class="btn block" data-act="add">+ קטגוריה חדשה</button>`,
    async (act, el, root) => {
      if (act === "ct") { type = el.dataset.v; root.querySelectorAll("#cType button").forEach(b => b.classList.toggle("on", b.dataset.v === type)); draw(); }
      else if (act === "add") catEdit(null, type, draw);
      else if (act === "ced") catEdit(cats().find(c => c.id === el.dataset.id), type, draw);
    });
  function draw() {
    const used = id => S.txs.filter(t => t.cat === id).length;
    s.root.querySelector("#cList").innerHTML = cats(type).map(c => `<button class="cat-row" data-act="ced" data-id="${esc(c.id)}"><span class="tx-ic" style="--c:${c.color}">${c.icon}</span><span class="grow">${esc(c.name)}</span><span class="muted">${used(c.id) || ""}</span><span class="muted">✎</span></button>`).join("");
  }
  draw();
}
function catEdit(c, type, after) {
  const isNew = !c;
  const d = c ? { ...c } : { id: "c" + Date.now().toString(36), name: "", icon: "⭐", color: C.CAT_COLORS[cats(type).length % C.CAT_COLORS.length], type };
  const s = sheet(`<h2>${isNew ? "קטגוריה חדשה" : "עריכת קטגוריה"}</h2>
    <label class="fld"><span>שם</span><input id="cName" value="${esc(d.name)}" maxlength="24" autofocus></label>
    <div class="fld"><span>אייקון</span><div class="icon-grid">${C.CAT_ICONS.map(i => `<button data-act="ic" data-v="${i}" class="${i === d.icon ? "on" : ""}">${i}</button>`).join("")}</div></div>
    <div class="fld"><span>צבע</span><div class="color-grid">${C.CAT_COLORS.map(x => `<button data-act="col" data-v="${x}" class="${x === d.color ? "on" : ""}" style="background:${x}" aria-label="צבע"></button>`).join("")}</div></div>
    <div class="btns"><button class="btn pri grow" data-act="save">שמירה</button>${isNew ? "" : `<button class="btn danger" data-act="del">מחיקה</button>`}</div>`,
    async (act, el, root, close) => {
      if (act === "ic") { d.icon = el.dataset.v; root.querySelectorAll(".icon-grid button").forEach(b => b.classList.toggle("on", b.dataset.v === d.icon)); }
      else if (act === "col") { d.color = el.dataset.v; root.querySelectorAll(".color-grid button").forEach(b => b.classList.toggle("on", b.dataset.v === d.color)); }
      else if (act === "save") {
        d.name = root.querySelector("#cName").value.trim().slice(0, 24);
        if (!d.name) return toast("צריך שם");
        const list = cats().map(x => (x.id === d.id ? d : x));
        if (isNew) list.push(d);
        if (list.length > 60) return toast("יותר מדי קטגוריות");
        close();
        await updateDoc(userRef(), { cats: list }).catch(fail);
        setTimeout(after, 50);
      } else if (act === "del") {
        const fallback = cats(d.type).find(x => x.id !== d.id && /^other/.test(x.id)) || cats(d.type).find(x => x.id !== d.id);
        if (!fallback) return toast("צריך להשאיר לפחות קטגוריה אחת");
        const n = S.txs.filter(t => t.cat === d.id);
        if (!(await confirmSheet(`למחוק את "${d.name}"?`, n.length ? `${n.length} תנועות יעברו ל"${fallback.name}".` : "", "מחיקה", true))) return;
        close();
        try {
          for (let i = 0; i < n.length; i += 400) { const b = writeBatch(db); n.slice(i, i + 400).forEach(t => b.update(doc(txCol(), t.id), { cat: fallback.id })); await b.commit(); }
          await updateDoc(userRef(), { cats: cats().filter(x => x.id !== d.id) });
          setTimeout(after, 50);
        } catch (e) { fail(e); }
      }
    });
}

// ---------------------------------------------------------------------
//  ייבוא
// ---------------------------------------------------------------------
$("fileIn").onchange = async e => {
  const files = [...e.target.files]; e.target.value = "";
  if (!files.length) return;
  const wait = sheet(`<div class="loading-box"><div class="spin"></div><div>קורא ${files.length > 1 ? files.length + " קבצים" : "את הקובץ"}…</div></div>`);
  const items = [], errors = [];
  let smsBalance = null;
  for (const f of files) {
    try {
      const r = await parseFile(f.name, new Uint8Array(await f.arrayBuffer()), { cats: cats(), rules: S.settings.rules || {} });
      for (const it of r.items) { it.file = f.name; items.push(it); }
      if (r.lastBalance != null) smsBalance = r.lastBalance;
    } catch (err) { console.error(err); errors.push(`${f.name}: ${err.message || err}`); }
  }
  wait.close();
  if (!items.length) return sheet(`<h2>לא יובא כלום</h2><p class="sub">${errors.map(esc).join("<br>")}</p><div class="btns"><button class="btn grow" data-act="close">סגירה</button></div>`);
  // מיון לפי תאריך, וסימון כפילויות מול מה שכבר קיים ובין הקבצים
  items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  C.markDups(items, S.txs);
  for (const it of items) {
    it.on = !it.dup;
    if (it.type === EXPENSE && it.refund === undefined) it.refund = !!al().refundDefault;
  }
  importPreview(items, errors, smsBalance);
};
function importPreview(items, errors, smsBalance) {
  const showRefund = refundMode();
  let adj = false;
  const catOpts = type => cats(type).map(c => `<option value="${esc(c.id)}">${c.icon} ${esc(c.name)}</option>`).join("");
  const s = sheet(`<h2>ייבוא ${items.length} תנועות</h2>
    ${errors.length ? `<div class="warn">${errors.map(esc).join("<br>")}</div>` : ""}
    <div class="imp-sum" id="iSum"></div>
    <div class="btns"><button class="btn sm" data-act="all">סימון הכל</button><button class="btn sm" data-act="none">ביטול הכל</button><button class="btn sm" data-act="nodup">בלי כפולים</button></div>
    <div class="imp-list">${items.map((it, i) => `<div class="imp ${it.dup ? "is-dup" : ""}" data-i="${i}">
      <input type="checkbox" class="ion" ${it.on ? "checked" : ""} aria-label="לייבא">
      <div class="grow">
        <div class="imp-t"><b>${esc(it.desc || "—")}</b><span class="tx-a ${it.type}">${it.type === INCOME ? "+" : "-"}${money(it.amount)}</span></div>
        <div class="imp-m"><span>${C.fmtDate(it.date)}</span><span class="src">${esc(it.srcName || "")}</span>${it.dup ? `<span class="dup">⚠ ${esc(it.dup)}</span>` : ""}</div>
        <div class="imp-c"><select class="icat">${catOpts(it.type)}</select>${showRefund && it.type === EXPENSE ? `<label class="rf-l"><input type="checkbox" class="irf" ${it.refund ? "checked" : ""}> להחזר</label>` : ""}</div>
      </div></div>`).join("")}</div>
    <div class="btns sticky"><button class="btn pri grow" data-act="go" id="iGo">ייבוא</button><button class="btn" data-act="close">ביטול</button></div>`,
    async (act, el, root, close) => {
      if (act === "all" || act === "none" || act === "nodup") {
        items.forEach((it, i) => { it.on = act === "all" || (act === "nodup" && !it.dup); root.querySelector(`.imp[data-i="${i}"] .ion`).checked = it.on; });
        upd();
      } else if (act === "go") {
        const sel = items.filter(it => it.on);
        if (!sel.length) return toast("לא נבחרו תנועות");
        if (adj && smsBalance != null) {
          const diff = smsBalance - (C.balance(S.txs) + C.totals(sel).net);
          if (diff) {
            const dates = sel.map(x => x.date).sort();
            // חסר כסף בהתחלה = טעינות ישנות; עודף = חיובים שלא דווחו
            sel.push(diff > 0
              ? { type: INCOME, amount: diff, date: dates[0], desc: "יתרת פתיחה / טעינות שלא מופיעות בקבצים", cat: cats(INCOME).some(c => c.id === "load") ? "load" : "other_in", src: "adjust", key: "" }
              : { type: EXPENSE, amount: -diff, date: dates[dates.length - 1], desc: "השלמה ליתרת הכרטיס (חיובים שלא דווחו)", cat: "other", refund: false, src: "adjust", key: "" });
          }
        }
        el.disabled = true; el.innerHTML = `<span class="spin sm"></span>`;
        try {
          const now = Date.now();
          for (let i = 0; i < sel.length; i += 400) {
            const b = writeBatch(db);
            sel.slice(i, i + 400).forEach((it, k) => {
              const data = {
                type: it.type, amount: it.amount, date: it.date, cat: it.cat || (it.type === INCOME ? "other_in" : "other"),
                desc: String(it.desc || "").slice(0, 120), note: String(it.note || "").slice(0, 500), refund: it.type === EXPENSE ? !!it.refund : false,
                items: Array.isArray(it.items) ? it.items.slice(0, 50) : [], key: String(it.key || "").slice(0, 120), src: String(it.src || "import").slice(0, 20), t: now + i + k, u: now
              };
              b.set(doc(txCol()), data);
            });
            await b.commit();
          }
          close();
          toast(`יובאו ${sel.length} תנועות ✓`);
          const last = sel.map(x => x.date).sort().pop().slice(0, 7);
          S.ym = last; go("tx");
        } catch (e) { el.disabled = false; el.textContent = "ייבוא"; fail(e); }
      }
    }, { wide: true, cls: "imp-sheet" });
  const root = s.root;
  root.querySelectorAll(".imp").forEach(row => { const it = items[row.dataset.i]; row.querySelector(".icat").value = cats(it.type).some(c => c.id === it.cat) ? it.cat : cats(it.type).slice(-1)[0]?.id; it.cat = row.querySelector(".icat").value; });
  root.querySelector(".imp-list").addEventListener("change", e => {
    const row = e.target.closest(".imp"); if (!row) return;
    const it = items[row.dataset.i];
    if (e.target.classList.contains("ion")) it.on = e.target.checked;
    if (e.target.classList.contains("icat")) it.cat = e.target.value;
    if (e.target.classList.contains("irf")) it.refund = e.target.checked;
    upd();
  });
  function upd() {
    const sel = items.filter(it => it.on);
    const t = C.totals(sel);
    const after = C.balance(S.txs) + t.net;
    root.querySelector("#iSum").innerHTML = `<div><span>נבחרו</span><b>${sel.length}</b></div><div><span>הכנסות</span><b class="in">${money(t.inc)}</b></div><div><span>הוצאות</span><b class="out">${money(t.exp)}</b></div><div><span>יתרה אחרי</span><b>${money(after)}</b></div>`
      + (smsBalance != null ? `<p class="muted full">לפי ההודעה האחרונה, היתרה בכרטיס היא ${money(smsBalance)}${after !== smsBalance ? `, כלומר הפרש של ${money(smsBalance - after, { sign: true })}. ייתכן שחסרות טעינות מלפני ההודעות הראשונות, או חיובים שלא נשלחה עליהם הודעה.` : " ✓"}</p>
        ${after !== smsBalance ? `<label class="switch-row full"><span>להוסיף תנועת השלמה של ${money(Math.abs(smsBalance - after))} כדי שהיתרה תתאים</span><input type="checkbox" id="iAdj" ${adj ? "checked" : ""}><i></i></label>` : ""}` : "");
    const a = root.querySelector("#iAdj");
    if (a) a.onchange = () => { adj = a.checked; };
    root.querySelector("#iGo").textContent = `ייבוא ${sel.length} תנועות`;
  }
  upd();
}

// ---------------------------------------------------------------------
//  ייצוא ומחיקה
// ---------------------------------------------------------------------
function exportJson() {
  const { email, ...settings } = S.settings;
  const data = { app: "card", v: 1, exportedAt: new Date().toISOString(), settings, months: S.months, tx: C.sortTx(S.txs).reverse() };
  download(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }), `card-backup-${C.todayStr()}.json`);
}
async function wipe() {
  if (!(await confirmSheet("למחוק את כל הנתונים?", `${S.txs.length} תנועות, הקטגוריות וההגדרות יימחקו לצמיתות. כדאי להוריד קודם גיבוי.`, "מחיקה לצמיתות", true))) return;
  try {
    const docs = [...S.txs.map(t => doc(txCol(), t.id)), ...Object.keys(S.months).map(monthRef)];
    for (let i = 0; i < docs.length; i += 400) { const b = writeBatch(db); docs.slice(i, i + 400).forEach(r => b.delete(r)); await b.commit(); }
    await setDoc(userRef(), { ...C.defaultSettings(S.settings.name), email: S.user.email || "", created: Date.now() });
    toast("הכל נמחק");
  } catch (e) { fail(e); }
}
