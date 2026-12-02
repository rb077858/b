// =====================================================================
//  עורך ההגדרות של הגרלה. משמש את אשף היצירה (index.html) ואת דף הניהול (m.html)
// =====================================================================
import { $, $$, esc, MODES, THEMES, FIELD_TYPES, flatPrizes, totalOf, capOf, prizesLeft, fs, bonusText, liveBonuses } from "./common.js?v=20261202d";

export const EMOJIS = ["🎁", "🏆", "🎉", "🍕", "🎮", "🎧", "📱", "💸", "🎟️", "🍦", "⚽", "👟", "🌴", "🍩", "💎", "🚗", "📚", "☕", "🎂", "🦄"];

export function defaults() {
  return {
    mode: "first", t: "", d: "", img: "", e: "🎁",
    pz: [{ n: "", q: 1 }],
    fl: [{ id: "name", t: "name", l: "שם מלא", r: true }, { id: "phone", t: "phone", l: "טלפון", r: true }],
    uq: "phone", k: 10, cap: 0, end: null, terms: "", th: "party", pub: true, cnt: true, bt: []
  };
}
// מסמך Firestore -> טיוטה
export function fromDoc(r) {
  return {
    mode: r.mode, t: r.t, d: r.d || "", img: r.img || "", e: r.th?.e || "🎁",
    pz: r.pz.map(p => ({ ...p })), fl: r.fl.map(f => ({ ...f })), uq: r.uq, k: r.k,
    cap: r.mode === "draw" ? r.cap : 0, end: r.end ? r.end.toDate() : null, terms: r.terms || "",
    th: r.th?.c || "party", pub: r.pub !== false, cnt: r.cnt !== false,
    bt: (r.bt || []).map(b => ({ ...b, at: b.at ? b.at.toDate() : null }))
  };
}
// טיוטה -> שדות למסמך (בלי n/owner/c/st/w)
export function toDoc(s) {
  const pz = s.pz.map(p => ({ n: p.n.trim().slice(0, 80), q: Math.max(1, Math.min(500, Math.floor(+p.q) || 1)) })).filter(p => p.n);
  const tot = totalOf(pz);
  const k = s.mode === "nth" ? Math.max(2, Math.min(10000, Math.floor(+s.k) || 2)) : 1;
  const fl = s.fl.map(f => ({ id: f.id, t: f.t, l: (f.l || FIELD_TYPES[f.t].l).trim().slice(0, 60), r: !!f.r }));
  const uq = fl.some(f => f.id === s.uq) ? s.uq : "";
  if (uq) fl.find(f => f.id === uq).r = true;
  return {
    v: 1, t: s.t.trim().slice(0, 80), d: s.d.trim().slice(0, 1000), mode: s.mode, k, pz, tot,
    cap: capOf(s.mode, tot, k, Math.max(0, Math.floor(+s.cap) || 0)),
    fl, fk: fl.map(f => f.id), uq,
    end: s.end ? fs.Timestamp.fromDate(s.end) : null,
    th: { c: s.th, e: s.e }, pub: !!s.pub, cnt: !!s.cnt,
    bt: s.mode !== "draw" ? [] : s.bt.slice(0, 10).map(b => {
      const t = Math.max(2, Math.min(10000, Math.floor(+b.t) || 2));
      if (b.k === "first") return { k: "first", n: Math.max(1, Math.min(1000000, Math.floor(+b.n) || 1)), t };
      return b.at instanceof Date && !isNaN(b.at) ? { k: "before", at: fs.Timestamp.fromDate(b.at), t } : null;
    }).filter(Boolean),
    terms: s.terms.trim().slice(0, 2000), img: /^https:\/\/\S+$/.test(s.img.trim()) ? s.img.trim().slice(0, 600) : ""
  };
}
export function problems(s) {
  const p = [];
  if (!s.t.trim()) p.push(["basics", "תנו שם להגרלה"]);
  if (!s.pz.some(x => x.n.trim())) p.push(["basics", "הוסיפו לפחות פרס אחד"]);
  if (s.end && s.end <= new Date()) p.push(["rules", "שעת הסיום כבר עברה"]);
  if (s.fl.some(f => f.t === "text" && !f.l.trim())) p.push(["fields", "יש שאלה בלי כותרת"]);
  if (s.mode === "draw" && s.bt.some(b => b.k === "before" && !(b.at instanceof Date && !isNaN(b.at)))) p.push(["rules", "בבונוס לפי שעה - בחרו שעה"]);
  return p;
}

const localDT = d => {
  if (!d) return "";
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4);
  return z.toISOString().slice(0, 16);
};

// ---------------------------------------------------------------------
//  ציור העורך. sections: אילו חלקים להציג. onChange נקרא בכל שינוי
// ---------------------------------------------------------------------
export function mountEditor(root, s, { onChange = () => {}, lock = {} } = {}) {
  const ch = () => { onChange(s); };

  const sec = {
    mode: `
      <div data-sec="mode">
        <div class="modes">${Object.entries(MODES).map(([k, m]) => `
          <button type="button" class="mode" data-mode="${k}" ${lock.mode ? "disabled" : ""}>
            <span class="e">${m.e}</span><b>${m.n}</b><span>${m.s}</span>
          </button>`).join("")}
        </div>
        ${lock.mode ? '<p class="hint mt">אי אפשר לשנות את סוג ההגרלה אחרי שנרשמו משתתפים.</p>' : ""}
      </div>`,
    basics: `
      <div data-sec="basics">
        <label class="f"><span>איך קוראים להגרלה?</span>
          <input class="in" id="ed-t" maxlength="80" placeholder="למשל: הגרלת יום הולדת 🎂"></label>
        <label class="f"><span>כמה מילים (לא חובה)</span>
          <textarea class="in" id="ed-d" maxlength="1000" rows="3" placeholder="מה מגרילים, למי, ואיך מקבלים את הפרס"></textarea></label>
        <span class="hint">הפרסים</span>
        <div id="ed-pz" class="mt"></div>
        <button type="button" class="btn sm" id="ed-pz-add">+ עוד פרס</button>
        <p class="hint" id="ed-pz-sum"></p>
        <div class="mt"><span class="hint">אימוג'י</span>
          <div class="emojis mt" id="ed-e">${EMOJIS.map(e => `<button type="button" data-e="${e}">${e}</button>`).join("")}</div></div>
        <label class="f mt"><span>תמונה של הפרס - קישור (לא חובה)</span>
          <input class="in" id="ed-img" dir="ltr" placeholder="https://..."></label>
      </div>`,
    fields: `
      <div data-sec="fields">
        <p class="sub">לחצו כדי להוסיף. אפשר גם בלי כלום - כל משתתף יקבל מספר כרטיס וקוד.</p>
        <div class="chips" id="ed-fadd">${Object.entries(FIELD_TYPES).map(([k, f]) => `<button type="button" class="chip" data-ft="${k}">${k === "text" ? "+ " : ""}${f.l}</button>`).join("")}</div>
        <div id="ed-fl" class="mt"></div>
        <label class="f mt"><span>למנוע הרשמה כפולה לפי</span>
          <select class="in" id="ed-uq"></select></label>
        <p class="hint">בנוסף, כל מכשיר יכול להירשם פעם אחת בלבד.</p>
        ${lock.fields ? '<p class="hint">אי אפשר לשנות את השדות אחרי שנרשמו משתתפים.</p>' : ""}
      </div>`,
    rules: `
      <div data-sec="rules">
        <div id="ed-k-w"><label class="f"><span>כל נכנס מספר... זוכה</span>
          <input class="in" id="ed-k" type="number" min="2" max="10000" ${lock.mode ? "disabled" : ""}></label></div>
        <div id="ed-cap-w"><label class="f"><span>מקסימום משתתפים (0 = בלי הגבלה)</span>
          <input class="in" id="ed-cap" type="number" min="0"></label></div>
        <label class="f"><span>מתי נסגרת ההרשמה? (לא חובה)</span>
          <div class="row"><input class="in grow" id="ed-end" type="datetime-local">
          <button type="button" class="btn sm" data-q="60">שעה</button><button type="button" class="btn sm" data-q="1440">יום</button><button type="button" class="btn sm" data-q="10080">שבוע</button><button type="button" class="btn sm ghost" data-q="0">בלי</button></div></label>
        <label class="switch"><div>הצגת הזוכים לכולם<small>שם פרטי + אות ראשונה של המשפחה</small></div><input type="checkbox" id="ed-pub"><i class="tg"></i></label>
        <label class="switch"><div>מונה משתתפים חי<small>כולם רואים כמה כבר נרשמו</small></div><input type="checkbox" id="ed-cnt"><i class="tg"></i></label>
        <div id="ed-bt-w" class="mt">
          <span class="hint">🎁 כרטיסי בונוס אוטומטיים - יותר סיכויים למי שמגיע מוקדם</span>
          <div id="ed-bt" class="mt"></div>
          <div class="row"><button type="button" class="btn sm" data-bta="first">+ ⚡ לנרשמים הראשונים</button>
            <button type="button" class="btn sm" data-bta="before">+ ⏰ למי שנרשם עד שעה</button></div>
          <p class="hint">כל כרטיס = עוד סיכוי בהגרלה. אם כמה בונוסים מתאימים - מקבלים את הגבוה. אפשר גם לשנות ידנית לכל משתתף בדף הניהול.</p>
        </div>
        <label class="f mt"><span>תקנון / תנאים (לא חובה - אם תכתבו, המשתתפים יצטרכו לאשר)</span>
          <textarea class="in" id="ed-terms" rows="2" maxlength="2000"></textarea></label>
      </div>`,
    look: `
      <div data-sec="look">
        <div class="themes" id="ed-th">${Object.entries(THEMES).map(([k, t]) => `<button type="button" class="th" data-th="${k}" style="background:linear-gradient(135deg,${t.a},${t.b})">${t.n}</button>`).join("")}</div>
      </div>`
  };
  root.innerHTML = Object.values(sec).join("");

  // --- מצב
  const paintMode = () => {
    $$("[data-mode]", root).forEach(b => b.classList.toggle("on", b.dataset.mode === s.mode));
    $("#ed-k-w", root).classList.toggle("hidden", s.mode !== "nth");
    $("#ed-cap-w", root).classList.toggle("hidden", s.mode !== "draw");
    $("#ed-bt-w", root).classList.toggle("hidden", s.mode !== "draw");
    paintSum();
  };
  $$("[data-mode]", root).forEach(b => b.onclick = () => { s.mode = b.dataset.mode; paintMode(); ch(); });

  // --- בסיס
  const bind = (id, key, map = v => v) => {
    const el = $(id, root);
    el.value = s[key] ?? "";
    el.oninput = () => { s[key] = map(el.value); paintSum(); ch(); };
  };
  bind("#ed-t", "t"); bind("#ed-d", "d"); bind("#ed-img", "img");
  bind("#ed-k", "k", v => +v); bind("#ed-cap", "cap", v => +v);
  bind("#ed-terms", "terms");

  // --- bonus tickets
  const paintBt = () => {
    $("#ed-bt", root).innerHTML = s.bt.map((b, i) => `
      <div class="list-row">
        ${b.k === "first"
          ? `<span class="hint" style="white-space:nowrap">⚡ ה-</span><input class="in q" type="number" min="1" data-btn="${i}" value="${b.n}"><span class="hint" style="white-space:nowrap">הראשונים</span>`
          : `<span class="hint" style="white-space:nowrap">⏰ נרשמו עד</span><input class="in" type="datetime-local" data-btat="${i}" value="${localDT(b.at)}">`}
        <span class="hint" style="white-space:nowrap">מקבלים</span><input class="in q" type="number" min="2" max="10000" data-btt="${i}" value="${b.t}"><span class="hint">🎟️</span>
        <button type="button" class="x" data-btx="${i}" aria-label="הסרה">✕</button>
      </div>`).join("");
    $$("[data-btn]", root).forEach(el => el.oninput = () => { s.bt[el.dataset.btn].n = +el.value; ch(); });
    $$("[data-btat]", root).forEach(el => el.oninput = () => { s.bt[el.dataset.btat].at = el.value ? new Date(el.value) : null; ch(); });
    $$("[data-btt]", root).forEach(el => el.oninput = () => { s.bt[el.dataset.btt].t = +el.value; ch(); });
    $$("[data-btx]", root).forEach(el => el.onclick = () => { s.bt.splice(+el.dataset.btx, 1); paintBt(); ch(); });
  };
  $$("[data-bta]", root).forEach(b => b.onclick = () => {
    if (s.bt.length >= 10) return;
    s.bt.push(b.dataset.bta === "first" ? { k: "first", n: 10, t: 3 } : { k: "before", at: new Date(Math.ceil(Date.now() / 36e5) * 36e5 + 36e5), t: 2 });
    paintBt(); ch();
  });

  const paintPz = () => {
    $("#ed-pz", root).innerHTML = s.pz.map((p, i) => `
      <div class="list-row">
        <input class="in" data-pn="${i}" maxlength="80" placeholder="${i ? "פרס נוסף" : "מה הפרס? למשל: כרטיס זוגי לסרט"}" value="${esc(p.n)}">
        <input class="in q" data-pq="${i}" type="number" min="1" max="500" value="${p.q}" title="כמה יחידות">
        ${s.pz.length > 1 ? `<button type="button" class="x" data-px="${i}" aria-label="הסרה">✕</button>` : ""}
      </div>`).join("");
    $$("[data-pn]", root).forEach(el => el.oninput = () => { s.pz[el.dataset.pn].n = el.value; paintSum(); ch(); });
    $$("[data-pq]", root).forEach(el => el.oninput = () => { s.pz[el.dataset.pq].q = Math.max(1, +el.value || 1); paintSum(); ch(); });
    $$("[data-px]", root).forEach(el => el.onclick = () => { s.pz.splice(+el.dataset.px, 1); paintPz(); paintSum(); ch(); });
  };
  $("#ed-pz-add", root).onclick = () => { if (s.pz.length < 10) { s.pz.push({ n: "", q: 1 }); paintPz(); ch(); $$("[data-pn]", root).at(-1).focus(); } };
  const paintSum = () => {
    const tot = s.pz.reduce((a, p) => a + (+p.q || 0), 0);
    const el = $("#ed-pz-sum", root);
    if (!el) return;
    el.textContent = s.mode === "first" ? `סה"כ ${tot} זוכים - ${tot} הראשונים שנכנסים.`
      : s.mode === "nth" ? `סה"כ ${tot} זוכים - כל נכנס ${Math.max(2, +s.k || 2)}, עד ${tot * Math.max(2, +s.k || 2)} משתתפים.`
      : `סה"כ ${tot} זוכים יוגרלו מכל המשתתפים.${tot > 1 ? " הראשון שיוגרל מקבל את הפרס הראשון ברשימה." : ""}`;
  };

  const paintE = () => $$("[data-e]", root).forEach(b => b.classList.toggle("on", b.dataset.e === s.e));
  $$("[data-e]", root).forEach(b => b.onclick = () => { s.e = b.dataset.e; paintE(); ch(); });

  // --- שדות
  const paintFl = () => {
    $$("[data-ft]", root).forEach(b => {
      const used = b.dataset.ft !== "text" && s.fl.some(f => f.t === b.dataset.ft);
      b.classList.toggle("on", used);
      b.disabled = !!lock.fields;
    });
    $("#ed-fl", root).innerHTML = s.fl.length ? s.fl.map((f, i) => `
      <div class="fieldrow">
        <input class="in" data-fl="${i}" value="${esc(f.l)}" maxlength="60" placeholder="${f.t === "text" ? "מה לשאול? למשל: מה המידה שלך?" : FIELD_TYPES[f.t].l}" ${lock.fields ? "disabled" : ""}>
        <label class="mini"><input type="checkbox" data-fr="${i}" ${f.r ? "checked" : ""} ${lock.fields ? "disabled" : ""}> חובה</label>
        <span class="hint">${FIELD_TYPES[f.t].l}</span>
        ${lock.fields ? "" : `<button type="button" class="x" data-fx="${i}" aria-label="הסרה">✕</button>`}
      </div>`).join("") : '<p class="hint">בלי שדות - כניסה בלחיצה אחת ⚡</p>';
    $$("[data-fl]", root).forEach(el => el.oninput = () => { s.fl[el.dataset.fl].l = el.value; paintUq(); ch(); });
    $$("[data-fr]", root).forEach(el => el.onchange = () => { s.fl[el.dataset.fr].r = el.checked; ch(); });
    $$("[data-fx]", root).forEach(el => el.onclick = () => { s.fl.splice(+el.dataset.fx, 1); paintFl(); ch(); });
    paintUq();
  };
  $$("[data-ft]", root).forEach(b => b.onclick = () => {
    const t = b.dataset.ft;
    const i = s.fl.findIndex(f => f.t === t);
    if (t !== "text" && i >= 0) s.fl.splice(i, 1);
    else if (s.fl.length < 10) {
      let id = t;
      if (t === "text") { let n = 1; while (s.fl.some(f => f.id === "q" + n)) n++; id = "q" + n; }
      s.fl.push({ id, t, l: t === "text" ? "" : FIELD_TYPES[t].l, r: t !== "text" });
    }
    paintFl(); ch();
    if (t === "text") $$("[data-fl]", root).at(-1)?.focus();
  });
  const paintUq = () => {
    const opts = s.fl.filter(f => ["phone", "email", "name"].includes(f.t));
    if (!opts.some(f => f.id === s.uq)) s.uq = (opts.find(f => f.t === "phone") || opts.find(f => f.t === "email") || {}).id || "";
    const el = $("#ed-uq", root);
    el.innerHTML = `<option value="">רק לפי מכשיר</option>` + opts.map(f => `<option value="${f.id}" ${s.uq === f.id ? "selected" : ""}>${esc(f.l || FIELD_TYPES[f.t].l)}</option>`).join("");
    el.disabled = !!lock.fields;
    el.onchange = () => { s.uq = el.value; ch(); };
  };

  // --- חוקים
  const endEl = $("#ed-end", root);
  endEl.value = localDT(s.end);
  endEl.oninput = () => { s.end = endEl.value ? new Date(endEl.value) : null; ch(); };
  $$("[data-q]", root).forEach(b => b.onclick = () => {
    const m = +b.dataset.q;
    s.end = m ? new Date(Date.now() + m * 6e4) : null;
    endEl.value = localDT(s.end); ch();
  });
  for (const k of ["pub", "cnt"]) { const el = $("#ed-" + k, root); el.checked = !!s[k]; el.onchange = () => { s[k] = el.checked; ch(); }; }

  // --- מראה
  const paintTh = () => $$("[data-th]", root).forEach(b => b.classList.toggle("on", b.dataset.th === s.th));
  $$("[data-th]", root).forEach(b => b.onclick = () => { s.th = b.dataset.th; paintTh(); ch(); });

  paintPz(); paintFl(); paintE(); paintTh(); paintBt(); paintMode();
  return { show(names) { $$("[data-sec]", root).forEach(el => el.classList.toggle("hidden", !names.includes(el.dataset.sec))); } };
}

// ---------------------------------------------------------------------
//  החלק העליון של דף ההגרלה (גם בתצוגה מקדימה)
// ---------------------------------------------------------------------
// אימוג'י בכותרת עם גרדיאנט נצבע כריבוע - עוטפים אותם כדי שיצוירו רגיל
const emo = s => s.replace(/(\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic})*)/gu, '<span class="emo">$1</span>');
export function heroHtml(r, { status = null, left = "" } = {}) {
  const fp = r.pz.filter(p => p.n);
  const m = MODES[r.mode];
  const rule = r.mode === "first" ? `${flatPrizes(r).length || 1} הראשונים זוכים`
    : r.mode === "nth" ? `כל נכנס ${r.k} זוכה` : "הגרלה בין כל המשתתפים";
  return `
    <div class="hero">
      ${status ? `<span class="pill ${status.k}">${status.t}</span>` : `<span class="pill open">פתוח</span>`}
      <div class="mt"><span class="big-e">${esc(r.th?.e || "🎁")}</span></div>
      <h1>${emo(esc(r.t || "שם ההגרלה"))}</h1>
      ${r.d ? `<p class="desc">${esc(r.d)}</p>` : ""}
      ${r.img ? `<img class="prize-img" src="${esc(r.img)}" alt="" onerror="this.remove()">` : ""}
      <div class="prizes">${(fp.length ? fp : [{ n: "הפרס", q: 1 }]).map(p => `<span class="prize">🏆 ${esc(p.n)}${p.q > 1 ? ` <em>×${p.q}</em>` : ""}</span>`).join("")}</div>
      <p class="hint">${m.e} ${rule}${left ? ` · ${left}` : ""}</p>
      ${liveBonuses(r).map(b => `<div class="bonus">🎁 ${esc(bonusText(b))}${b.k === "first" ? ` · נשארו ${b.n - (r.n || 0)}` : ""}</div>`).join("")}
    </div>`;
}
export { prizesLeft };
