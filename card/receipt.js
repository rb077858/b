// =====================================================================
//  כרטיס - הקבלה החודשית לאבא: תצוגה, הורדה כתמונה / PDF ושיתוף
// =====================================================================
import { EXPENSE, INCOME, money2, monthName, fmtDate, catById, byCategory, todayStr, receiptFor, totals, balance } from "./core.js?v=5";

const CDN = "https://cdn.jsdelivr.net/npm";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function receiptNumber(ym, n) { return `${ym.replace("-", "")}-${String(n || 1).padStart(3, "0")}`; }

// data: { settings, txs, ym, paid, includeInfo, user }
export function receiptHTML({ settings, txs, ym, paid = 0, includeInfo = false, number }) {
  const r = receiptFor(txs, settings, ym, { includeInfo });
  const name = settings.name || "";
  const parent = settings.parent || "אבא";
  const due = Math.max(0, r.due - (paid || 0));
  const item = (t, i) => {
    const c = catById(settings, t.cat);
    const items = (t.items || []).filter(x => x.name);
    return `<tr>
      <td class="n">${i + 1}</td>
      <td class="d">${fmtDate(t.date)}</td>
      <td class="desc"><b>${esc(t.desc || c.name)}</b>${items.length ? `<ul>${items.map(x => `<li><span>${esc(x.name)}${x.qty > 1 ? ` <i>×${x.qty}</i>` : ""}</span>${x.price ? `<em>${money2(x.price * (x.qty || 1))}</em>` : ""}</li>`).join("")}</ul>` : ""}${t.note ? `<div class="note">${esc(t.note)}</div>` : ""}</td>
      <td class="c"><span class="chip" style="--c:${c.color}">${c.icon} ${esc(c.name)}</span></td>
      <td class="a">${money2(t.amount)}</td></tr>`;
  };
  let body;
  if (r.mode === "fixed") {
    body = `<table class="lines"><thead><tr><th>#</th><th>תקופה</th><th>פירוט</th><th></th><th>סכום</th></tr></thead><tbody>
      <tr><td class="n">1</td><td class="d">${monthName(ym)}</td><td class="desc"><b>דמי כיס חודשיים</b><div class="note">סכום קבוע לחודש</div></td><td></td><td class="a">${money2(r.due)}</td></tr></tbody></table>`;
  } else {
    body = r.lines.length
      ? `<table class="lines"><thead><tr><th>#</th><th>תאריך</th><th>פירוט</th><th>קטגוריה</th><th>סכום</th></tr></thead><tbody>${r.lines.map(item).join("")}</tbody></table>`
      : `<div class="empty">אין החודש הוצאות שמגיע עליהן החזר</div>`;
  }
  const cats = byCategory(r.info, EXPENSE);
  const infoTotal = r.info.reduce((s, t) => s + t.amount, 0);
  const info = includeInfo && r.info.length ? `
    <section class="info">
      <h3>לידיעה: ${r.mode === "fixed" ? "ההוצאות שלי החודש" : "הוצאות נוספות ששילמתי בעצמי"}</h3>
      <div class="bars">${cats.map(x => { const c = catById(settings, x.cat); return `<div class="bar"><span class="bl">${c.icon} ${esc(c.name)}</span><span class="bt"><span style="width:${Math.max(3, Math.round(x.sum / infoTotal * 100))}%;background:${c.color}"></span></span><span class="bv">${money2(x.sum)}</span></div>`; }).join("")}</div>
      <table class="mini"><tbody>${r.info.map(t => `<tr><td>${fmtDate(t.date)}</td><td>${esc(t.desc || catById(settings, t.cat).name)}</td><td>${money2(t.amount)}</td></tr>`).join("")}</tbody>
      <tfoot><tr><td colspan="2">סה"כ לידיעה</td><td>${money2(infoTotal)}</td></tr></tfoot></table>
    </section>` : "";
  const bal = balance(txs);
  const bonus = txs.filter(t => t.type === INCOME && t.src === "bonus" && t.date.slice(0, 7) === ym).reduce((s, t) => s + t.amount, 0);
  return `<div class="rc" dir="rtl">
    <div class="rc-top">
      <div class="brand"><div class="logo">₪</div><div><div class="bn">כרטיס</div><div class="bs">דמי כיס והוצאות</div></div></div>
      <div class="doc"><div class="dt">${r.mode === "fixed" ? "דרישת דמי כיס" : "בקשת החזר הוצאות"}</div><div class="dn">מס' ${esc(number || receiptNumber(ym, 1))}</div></div>
    </div>
    <div class="rc-meta">
      <div><span>לכבוד</span><b>${esc(parent)}</b></div>
      <div><span>מאת</span><b>${esc(name || "—")}</b></div>
      <div><span>חודש</span><b>${monthName(ym)}</b></div>
      <div><span>תאריך הפקה</span><b>${fmtDate(todayStr())}</b></div>
    </div>
    ${body}
    <div class="rc-sum">
      <div class="rows">
        ${r.mode === "expenses" ? `<div><span>מספר הוצאות</span><b>${r.lines.length}</b></div>` : ""}
        <div><span>סכום ${r.mode === "fixed" ? "דמי הכיס" : "ההוצאות להחזר"}</span><b>${money2(r.due)}</b></div>
        ${paid ? `<div><span>כבר הועבר</span><b>-${money2(paid)}</b></div>` : ""}
      </div>
      <div class="due ${due ? "" : "zero"}"><span>${due ? "לטעינה בכרטיס" : "הכל הוחזר, תודה!"}</span><b>${money2(due)}</b></div>
    </div>
    <div class="rc-stats">
      <div><span>הכנסות בחודש</span><b>${money2(r.totals.inc)}</b></div>
      <div><span>הוצאות בחודש</span><b>${money2(r.totals.exp)}</b></div>
      <div><span>יתרה בכרטיס כעת</span><b class="${bal < 0 ? "neg" : ""}">${money2(bal)}</b></div>
    </div>
    ${bonus ? `<div class="rc-bonus">⭐ ותודה מיוחדת על הבונוס של ${money2(bonus)} החודש!</div>` : ""}
    ${info}
    <div class="rc-foot">
      <div class="sig"><div class="line"></div><span>חתימת ${esc(parent)}</span></div>
      <div class="thanks">תודה ${esc(parent)}! 💙</div>
      <div class="sig"><div class="line"></div><span>חתימת ${esc(name || "המבקש")}</span></div>
    </div>
    <div class="rc-gen">הופק באפליקציית "כרטיס" · reembir.com/b/card</div>
  </div>`;
}

// ---------- ייצוא ----------
let h2i, jspdf;
async function libs() {
  if (!h2i) {
    if (!window.htmlToImage) await loadScript(`${CDN}/html-to-image@1.11.11/dist/html-to-image.js`);
    h2i = window.htmlToImage;
  }
  if (!jspdf) {
    if (!window.jspdf) await loadScript(`${CDN}/jspdf@2.5.2/dist/jspdf.umd.min.js`);
    jspdf = window.jspdf;
  }
}
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("טעינת ספרייה נכשלה")); document.head.appendChild(s); });
}
// מצייר את הקבלה בגודל קבוע (לא תלוי במסך) ומחזיר canvas
async function renderCanvas(html) {
  await libs();
  const host = document.createElement("div");
  host.className = "rc-host";
  host.innerHTML = html;
  document.body.appendChild(host);
  try {
    await document.fonts.ready;
    const el = host.firstElementChild;
    const opt = { pixelRatio: 2, backgroundColor: "#ffffff", cacheBust: true };
    let canvas;
    try { canvas = await h2i.toCanvas(el, opt); }
    catch (e) { canvas = await h2i.toCanvas(el, { ...opt, skipFonts: true }); }
    return canvas;
  } finally { host.remove(); }
}
export async function receiptPNG(html) {
  const c = await renderCanvas(html);
  return new Promise(r => c.toBlob(r, "image/png"));
}
export async function receiptPDF(html) {
  const c = await renderCanvas(html);
  const { jsPDF } = jspdf;
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  const pw = 210, ph = 297, margin = 8;
  const w = pw - margin * 2;
  const pxPerMm = c.width / w;
  const pageH = Math.floor((ph - margin * 2) * pxPerMm);
  // מחלקים לעמודים אם הקבלה ארוכה
  for (let y = 0, page = 0; y < c.height; y += pageH, page++) {
    const h = Math.min(pageH, c.height - y);
    const part = document.createElement("canvas");
    part.width = c.width; part.height = h;
    const ctx = part.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, part.width, h);
    ctx.drawImage(c, 0, y, c.width, h, 0, 0, c.width, h);
    if (page) pdf.addPage();
    pdf.addImage(part.toDataURL("image/jpeg", 0.92), "JPEG", margin, margin, w, h / pxPerMm);
  }
  return pdf.output("blob");
}
export async function shareFile(blob, name, text) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name, text }); return true; }
    catch (e) { if (e.name === "AbortError") return true; }
  }
  return false;
}
