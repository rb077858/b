// =====================================================================
//  כרטיס - ייבוא קבצים. כל מנתח מחזיר פריטים בצורה אחידה:
//  { type, amount (אגורות), date (YYYY-MM-DD), desc, cat?, branch?, refund?, key, src, srcName }
//  הספריות (pdf.js, sql.js, fflate, SheetJS) נטענות רק כשצריך. בבדיקות ב-node מזריקים אותן.
// =====================================================================
import { EXPENSE, INCOME, parseDate, toAgorot, importKey, autoCategory, normDesc } from "./core.js?v=4";

const CDN = "https://cdn.jsdelivr.net/npm";
const libs = {};
export function setLibs(l) { Object.assign(libs, l); }

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = () => rej(new Error("טעינת ספרייה נכשלה: " + src));
    document.head.appendChild(s);
  });
}
async function lib(name) {
  if (libs[name]) return libs[name];
  if (name === "fflate") libs.fflate = await import(`${CDN}/fflate@0.8.2/esm/browser.js`);
  if (name === "pdfjs") {
    const p = await import(`${CDN}/pdfjs-dist@4.10.38/build/pdf.min.mjs`);
    p.GlobalWorkerOptions.workerSrc = `${CDN}/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs`;
    libs.pdfjs = p;
  }
  if (name === "SQL") {
    if (!window.initSqlJs) await loadScript(`${CDN}/sql.js@1.12.0/dist/sql-wasm.js`);
    libs.SQL = await window.initSqlJs({ locateFile: f => `${CDN}/sql.js@1.12.0/dist/${f}` });
  }
  if (name === "XLSX") {
    if (!window.XLSX) await loadScript(`${CDN}/xlsx@0.18.5/dist/xlsx.full.min.js`);
    libs.XLSX = window.XLSX;
  }
  return libs[name];
}

const dec = b => new TextDecoder("utf-8").decode(b);
const ext = n => (String(n).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
const isZip = b => b[0] === 0x50 && b[1] === 0x4b;
// קובץ ZIP שיש לפניו בתים נוספים (כמו גיבוי של Money Manager)
function zipStart(b) {
  for (let i = 0; i < Math.min(b.length - 4, 4096); i++) if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 3 && b[i + 3] === 4) return i;
  return -1;
}
async function unzip(b) {
  const { unzipSync } = await lib("fflate");
  const s = zipStart(b);
  return unzipSync(s > 0 ? b.subarray(s) : b);
}

// ---------------------------------------------------------------------
//  נקודת הכניסה: מזהה את סוג הקובץ ומחזיר { items, kind, warnings }
// ---------------------------------------------------------------------
export async function parseFile(name, bytes, opts = {}) {
  const e = ext(name);
  const head = dec(bytes.subarray(0, 2000));
  // גיבוי של Money Manager (או כל ZIP עם MyFinance.db)
  if (e === "mmbackup" || e === "zip" || (zipStart(bytes) >= 0 && !["xlsx", "xls", "ods", "docx"].includes(e))) {
    {
      const files = await unzip(bytes);
      const names = Object.keys(files);
      const db = names.find(n => /\.(db|sqlite)$/i.test(n));
      if (db) return parseMoneyManager(files[db], opts);
      // ZIP של ייצוא הודעות או כמה קבצים: מנתחים כל קובץ ומאחדים (כפילויות לפי מפתח)
      const out = { kind: "zip", items: [], warnings: [] };
      const seenKeys = new Set();
      // JSON קודם (מדויק יותר), אחר כך כל השאר
      for (const n of names.sort((a, b) => (/\.json$/i.test(b) ? 1 : 0) - (/\.json$/i.test(a) ? 1 : 0))) {
        if (/manifest\.json$|\/$/.test(n)) continue;
        try {
          const r = await parseFile(n.split("/").pop(), files[n], opts);
          out.kind = out.kind === "zip" ? r.kind : out.kind;
          for (const it of r.items) if (!seenKeys.has(it.key)) { seenKeys.add(it.key); out.items.push(it); }
          out.warnings.push(...r.warnings);
          if (r.lastBalance != null) out.lastBalance = r.lastBalance;
        } catch (err) { /* קובץ לא מוכר בתוך ה-ZIP */ }
      }
      if (!out.items.length) throw new Error("לא מצאתי תנועות בתוך קובץ ה-ZIP");
      return out;
    }
  }
  if (e === "pdf" || head.startsWith("%PDF")) return parsePdf(bytes, opts);
  if (e === "xlsx" || e === "xls" || e === "ods") return parseSheet(bytes, opts);
  if (e === "db" || e === "sqlite" || head.startsWith("SQLite format 3")) return parseMoneyManager(bytes, opts);
  const text = dec(bytes).replace(/^﻿/, "");
  if (e === "json" || /^\s*[\[{]/.test(text)) {
    let j; try { j = JSON.parse(text); } catch (err) { j = null; }
    if (j && j.app === "card") return parseOwnBackup(j, opts);
    if (j) {
      // ייצוא הודעות: מערך של הודעות. לוקחים מכל הודעה את הגוף פעם אחת (יש ייצואים עם body וגם text)
      const arr = Array.isArray(j) ? j : (j.messages || j.sms || j.data || null);
      const txt = Array.isArray(arr)
        ? arr.map(o => (o && typeof o === "object") ? (o.body ?? o.text ?? o.message ?? o.content ?? "") : String(o)).join("\n\n")
        : JSON.stringify(j);
      return parseSmsText(txt, opts, "json");
    }
  }
  if (/בכרטיס.*שלך (?:בוצעה עסקה|נטען)|בוצעה עסקה|אושרה עסקה|חויב.*בכרטיס/.test(text)) return parseSmsText(text, opts, "txt");
  if (e === "csv" || e === "tsv" || e === "txt" || /[,;\t].*\n.*[,;\t]/.test(text.slice(0, 2000))) return parseCsv(text, opts);
  throw new Error("לא הצלחתי לזהות את סוג הקובץ. אפשר לייבא: דפי חיוב PDF של כאל, ייצוא הודעות SMS, גיבוי של Money Manager, קובץ Excel/CSV, או גיבוי של האפליקציה.");
}

function finish(items, src, srcName, opts) {
  const counts = {};
  for (const it of items) {
    it.src = src; it.srcName = srcName;
    const base = importKey(src, it.date, it.amount, it.desc);
    counts[base] = (counts[base] || 0) + 1;
    it.key = it.key || importKey(src, it.date, it.amount, it.desc, counts[base] - 1);
    if (!it.cat) it.cat = autoCategory(it.desc, { branch: it.branch, type: it.type, rules: opts.rules, cats: opts.cats });
  }
  return items;
}

// ---------------------------------------------------------------------
//  PDF: דף חיוב חודשי של כאל (ופענוח כללי לדפי חיוב דומים)
// ---------------------------------------------------------------------
const HEB = /[֐-׿]/;
// טקסט בסדר חזותי (משמאל לימין) -> סדר לוגי. רצפים של אנגלית/מספרים נשמרים כמו שהם
export function visualToLogical(vis) {
  const toks = vis.split(/\s+/).filter(Boolean);
  const groups = []; let cur = [];
  for (const t of toks) {
    if (HEB.test(t)) { if (cur.length) { groups.push(cur); cur = []; } groups.push([[...t].reverse().join("").replace(/[()[\]{}<>]/g, c => ({ "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<" }[c]))]); }
    else cur.push(t);
  }
  if (cur.length) groups.push(cur);
  return groups.reverse().map(g => g.join(" ")).join(" ");
}
// מחלץ שורות מ-pdf.js כטקסט חזותי (כמו שהן נראות בדף)
async function pdfLines(bytes) {
  const pdfjs = await lib("pdfjs");
  const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const rows = new Map();
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const y = Math.round(it.transform[5]);
      const key = [...rows.keys()].find(k => Math.abs(k - y) <= 1) ?? y;
      if (!rows.has(key)) rows.set(key, []);
      // pdf.js מחזיר רצף עברי בסדר לוגי: הופכים לחזותי כדי שכל השורה תהיה אחידה
      const str = it.dir === "rtl" && it.str.length > 1 ? [...it.str].reverse().join("") : it.str;
      rows.get(key).push({ x: it.transform[4], w: it.width || 0, s: str });
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      const r = rows.get(y).sort((a, b) => a.x - b.x);
      let out = "", lastEnd = null, minX = r[0].x;
      for (const c of r) {
        if (lastEnd !== null && c.x - lastEnd > 1.2) out += " ";
        out += c.s; lastEnd = c.x + c.w;
      }
      lines.push({ text: out.replace(/\s+/g, " ").trim(), minX, page: p, y, items: r });
    }
  }
  return lines;
}
const CAL_BRANCHES = ["מזון ומשקא", "מזון מהיר", "מסעדות", "פנאי בילוי", "ריהוט ובית", "מחשבים", "כלי עבודה", "ציוד ומשרד", "תיירות", "שירותי ייע", "הלבשה", "הנעלה", "תחבורה", "דלק", "רפואה", "ספרים", "תקשורת", "חשמל", "ביטוח", "שירותים", "תרבות", "ספורט", "קוסמטיקה", "פארם", "מוסדות", "אופטיקה", "ממשלתי", "צעצועים"];
export async function parsePdf(bytes, opts = {}) {
  const lines = await pdfLines(bytes);
  const all = lines.map(l => l.text).join("\n");
  const isCal = /כאל|cal-online|My Cal/i.test(visualToLogical(all)) || /לאכ|cal-online/i.test(all);
  const items = [];
  // שורת עסקה: "₪ 20.00 ₪ 20.00 <טקסט> 02/08/2026" (חזותי). העמודה השמאלית = סכום חיוב, הבאה = סכום עסקה
  const rx = /(-?₪\s?-?[\d,]+\.\d\d)\s+(-?₪\s?-?[\d,]+\.\d\d)\s+(.*?)\s*(\d{1,2}\/\d{1,2}\/\d{4})\s*$/;
  const rx1 = /(-?₪\s?-?[\d,]+\.\d\d)\s+(.*?)\s*(\d{1,2}\/\d{1,2}\/\d{4})\s*$/;
  for (const l of lines) {
    // מסננים את הפרסומות בצד הדף
    const text = cleanLine(l) || l.text;
    let m = text.match(rx), charge, deal, mid, date;
    if (m) { charge = m[1]; deal = m[2]; mid = m[3]; date = m[4]; }
    else {
      m = text.match(rx1);
      if (!m) continue;
      charge = m[1]; mid = m[2]; date = m[3];
      if (/-/.test(charge)) continue; // שורת "חיוב My Cal" שמקזזת
    }
    const amt = toAgorot(deal || charge);
    if (!amt || isNaN(amt)) continue;
    const logical = visualToLogical(mid);
    if (/My Cal/.test(logical) && /חיוב/.test(logical)) continue; // הקיזוז של My Cal
    const d = parseDate(date);
    if (!d) continue;
    let desc = logical, branch = "";
    let cut = -1;
    for (const b of CAL_BRANCHES) { const i = logical.indexOf(" " + b); if (i > 0 && (cut < 0 || i < cut)) { cut = i; branch = b; } }
    if (cut > 0) desc = logical.slice(0, cut);
    desc = desc.replace(/\s*מזהה כרטיס.*$/, "").replace(/\s+לא$/, "").trim();
    const isRefund = amt < 0 || /זיכוי/.test(logical);
    items.push({ type: isRefund ? INCOME : EXPENSE, amount: Math.abs(amt), date: d, desc: desc || "עסקה", branch: isRefund ? "" : branch, cat: isRefund ? "other_in" : undefined });
  }
  if (!items.length) throw new Error("לא מצאתי עסקאות בקובץ ה-PDF. כרגע נתמכים דפי חיוב של כאל.");
  const period = (visualToLogical(all).match(/(\d\d\/\d\d\/\d{4})\s*-\s*(\d\d\/\d\d\/\d{4})/) || []);
  return { kind: isCal ? "cal-pdf" : "pdf", items: finish(items, isCal ? "cal" : "pdf", "דף חיוב", opts), warnings: [], period: period[0] || "" };
}
function cleanLine(l) {
  const r = l.items.filter(i => i.x > 120);
  let out = "", lastEnd = null;
  for (const c of r) { if (lastEnd !== null && c.x - lastEnd > 1.2) out += " "; out += c.s; lastEnd = c.x + c.w; }
  return out.replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------
//  הודעות SMS של כאל / מקס / ישראכרט (ייצוא כ-TXT או JSON)
// ---------------------------------------------------------------------
export function parseSmsText(text, opts = {}, kind = "txt") {
  // ב-JSON מתוך JSON.stringify יש \n מוברחים
  const t = text.replace(/\\n/g, "\n").replace(/\\"/g, '"');
  const items = [];
  const num = "₪?\\s?([\\d,]+(?:\\.\\d+)?)\\s?₪?";
  const reBuy = new RegExp(`בוצעה עסקה בסכום של:?\\s*${num}\\s*,?\\s*בתאריך\\s*(\\d{1,2}\\/\\d{1,2}\\/\\d{2,4})\\s*,?\\s*בבית העסק:?\\s*([^\\n]+?)\\.\\s*(?:היתרה|יתרת|$)`, "g");
  const reLoad = new RegExp(`נטען סכום של:?\\s*${num}\\s*,?\\s*בתאריך\\s*(\\d{1,2}\\/\\d{1,2}\\/\\d{2,4})`, "g");
  const reGeneric = new RegExp(`(?:אושרה עסקה|בוצעה עסקה|חויב)[^\\n]*?${num}[^\\n]*?(?:ב-?|בבית העסק:?\\s*)([^\\n,.]{2,40})[^\\n]*?(\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?)`, "g");
  // כדי ששתי הודעות זהות (שתי קניות אמיתיות) לא ייחשבו אחת - כל הודעה נספרת. מפתחים לפי סדר
  let m;
  const found = [];
  while ((m = reBuy.exec(t))) found.push({ i: m.index, type: EXPENSE, amount: toAgorot(m[1]), date: parseDate(m[2]), desc: m[3].trim() });
  while ((m = reLoad.exec(t))) found.push({ i: m.index, type: INCOME, amount: toAgorot(m[1]), date: parseDate(m[2]), desc: "טעינת כרטיס", cat: "load" });
  if (!found.length) {
    const year = new Date().getFullYear();
    while ((m = reGeneric.exec(t))) {
      let d = m[3]; if (d.split("/").length === 2) d += "/" + year;
      found.push({ i: m.index, type: EXPENSE, amount: toAgorot(m[1]), date: parseDate(d), desc: m[2].trim() });
    }
  }
  found.sort((a, b) => a.i - b.i);
  for (const f of found) { delete f.i; if (f.date && f.amount > 0) items.push(f); }
  if (!items.length) throw new Error("לא מצאתי הודעות על עסקאות או טעינות בקובץ");
  // יתרה אחרונה (אם יש) - מוצגת למשתמש להשוואה
  const bals = [...t.matchAll(/היתרה בכרטיס:?\s*₪?\s?([\d,]+(?:\.\d+)?)/g)];
  const lastBalance = bals.length ? toAgorot(bals[bals.length - 1][1]) : null;
  return { kind: "sms", items: finish(items, "sms", "הודעות SMS", opts), warnings: [], lastBalance };
}

// ---------------------------------------------------------------------
//  גיבוי של Money Manager (.mmbackup = ZIP עם MyFinance.db)
// ---------------------------------------------------------------------
const MM_CATS = { DefaultCafe: "eat", DefaultProducts: "groceries", DefaultEducation: "school", DefaultLeisure: "fun", DefaultTransport: "transport", DefaultHealth: "health", DefaultSport: "sport", DefaultPresents: "gifts", DefaultHome: "other", DefaultFamily: "other", other_expense: "other", DefaultSalary: "allowance", DefaultPresent: "gift_in", DefaultPercents: "other_in", other_income: "other_in" };
const MM_ICONS = { sweets: "snacks", cafe: "eat", products: "groceries", education: "school", purse: "fun", transport: "transport", heart: "health", sport: "sport", present: "gifts", home: "other", family: "other", prepaid: "allowance", bank: "other_in" };
export async function parseMoneyManager(dbBytes, opts = {}) {
  const SQL = await lib("SQL");
  const db = new SQL.Database(dbBytes);
  const q = (sql, p = []) => { const st = db.prepare(sql); st.bind(p); const out = []; while (st.step()) out.push(st.getAsObject()); st.free(); return out; };
  const cats = {}; for (const c of q("select uid,title,type,icon from category")) cats[c.uid] = c;
  const tags = {}; try { for (const t of q("select uid,name from tag where isRemoved=0")) tags[t.uid] = t.name; } catch (e) {}
  const links = {};
  for (const l of q("select entityUid,otherType,otherUid from sync_link where isRemoved=0 and entityType='Transaction'")) (links[l.entityUid] ||= []).push(l);
  const myCats = opts.cats || [];
  const items = [];
  for (const t of q("select uid,type,amountInDefaultCurrency a,date,comment from \"transaction\" where isRemoved=0 order by date")) {
    const ls = links[t.uid] || [];
    const cl = ls.find(l => l.otherType === "Category");
    const c = cl && cats[cl.otherUid];
    const type = t.type === "Income" ? INCOME : EXPENSE;
    let cat = c && (MM_CATS[c.uid] || MM_ICONS[c.icon]);
    if (c && c.title) {
      const byName = myCats.find(x => x.type === type && normDesc(x.name) === normDesc(c.title));
      if (byName) cat = byName.id;
      else if (/snack|ממתק|חטיף|sweet/i.test(c.title)) cat = "snacks";
    }
    if (cat && myCats.length && !myCats.some(x => x.id === cat)) cat = undefined;
    const tagNames = ls.filter(l => l.otherType === "Tag").map(l => tags[l.otherUid] || "");
    const refund = tagNames.some(n => /החזר|refund/i.test(n));
    const desc = String(t.comment || "").trim() || (c && c.title) || "";
    items.push({ type, amount: Math.abs(Number(t.a) || 0), date: t.date, desc, cat, refund: type === EXPENSE ? refund : undefined, mmTagged: refund });
  }
  db.close();
  const ok = items.filter(i => i.amount > 0 && parseDate(i.date));
  if (!ok.length) throw new Error("לא נמצאו תנועות בגיבוי");
  return { kind: "mmbackup", items: finish(ok, "mm", "Money Manager", opts), warnings: [] };
}

// ---------------------------------------------------------------------
//  Excel / CSV כללי: מזהה עמודות של תאריך, סכום, תיאור, קטגוריה, סוג
// ---------------------------------------------------------------------
export async function parseSheet(bytes, opts = {}) {
  const XLSX = await lib("XLSX");
  const wb = XLSX.read(bytes, { type: "array", cellDates: true });
  let best = null;
  for (const n of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" });
    try { const r = rowsToItems(rows, opts); if (!best || r.length > best.length) best = r; } catch (e) {}
  }
  if (!best || !best.length) throw new Error("לא מצאתי טבלה עם תאריך וסכום בקובץ");
  return { kind: "sheet", items: finish(best, "sheet", "קובץ Excel", opts), warnings: [] };
}
export function parseCsv(text, opts = {}) {
  const first = text.split(/\r?\n/).slice(0, 5).join("\n");
  const delim = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const items = rowsToItems(rows, opts);
  if (!items.length) throw new Error("לא מצאתי שורות עם תאריך וסכום בקובץ");
  return { kind: "csv", items: finish(items, "csv", "קובץ CSV", opts), warnings: [] };
}
const H = {
  date: /^(תאריך( עסקה| רכישה| פעולה| ערך)?|date|transaction date|יום)$/i,
  desc: /(שם בית ה?עסק|בית עסק|תיאור|פירוט|description|merchant|payee|שם|פרטים|הערה|comment|note)/i,
  amount: /(סכום( עסקה| חיוב| בש"ח| בשח)?|amount|sum|סה"כ|₪)/i,
  charge: /(סכום חיוב|חיוב בש"ח|charged)/i,
  debit: /(חובה|הוצאה|debit|expense|withdrawal)/i,
  credit: /(זכות|הכנסה|credit|income|deposit)/i,
  type: /^(סוג|type|kind|סוג תנועה)$/i,
  cat: /(קטגוריה|category|ענף|סיווג)/i,
  refund: /(החזר|refund)/i
};
export function rowsToItems(rows, opts = {}) {
  // מוצאים שורת כותרת: שורה עם עמודת תאריך ועמודת סכום
  let hi = -1, col = {};
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const r = rows[i].map(c => String(c ?? "").trim());
    const c = {};
    r.forEach((h, j) => {
      if (!h) return;
      if (c.date === undefined && H.date.test(h)) c.date = j;
      else if (c.type === undefined && H.type.test(h)) c.type = j;
      else if (c.cat === undefined && H.cat.test(h)) c.cat = j;
      else if (c.refund === undefined && H.refund.test(h) && !H.amount.test(h)) c.refund = j;
      else if (c.charge === undefined && H.charge.test(h)) c.charge = j;
      else if (c.debit === undefined && H.debit.test(h) && !H.desc.test(h)) c.debit = j;
      else if (c.credit === undefined && H.credit.test(h) && !H.desc.test(h)) c.credit = j;
      else if (c.amount === undefined && H.amount.test(h)) c.amount = j;
      else if (c.desc === undefined && H.desc.test(h)) c.desc = j;
    });
    if (c.date !== undefined && (c.amount !== undefined || c.charge !== undefined || c.debit !== undefined || c.credit !== undefined)) { hi = i; col = c; break; }
  }
  if (hi < 0) throw new Error("לא מצאתי עמודות של תאריך וסכום");
  const amtCol = col.charge ?? col.amount;
  const out = [];
  const data = rows.slice(hi + 1);
  let neg = 0, pos = 0;
  for (const r of data) { const a = toAgorot(r[amtCol]); if (a < 0) neg++; else if (a > 0) pos++; }
  const isStatement = /בית עסק|חיוב/.test(rows[hi].join(" "));
  for (const r of data) {
    const date = parseDate(r[col.date]);
    if (!date) continue;
    let type, amount;
    if (col.debit !== undefined || col.credit !== undefined) {
      const d = toAgorot(r[col.debit]), c = toAgorot(r[col.credit]);
      if (d && !isNaN(d)) { type = EXPENSE; amount = Math.abs(d); }
      else if (c && !isNaN(c)) { type = INCOME; amount = Math.abs(c); }
    }
    if (!type) {
      let a = toAgorot(r[amtCol]);
      if (isNaN(a) && col.amount !== undefined) a = toAgorot(r[col.amount]);
      if (!a || isNaN(a)) continue;
      const ts = col.type !== undefined ? String(r[col.type]) : "";
      if (/הכנס|income|זכות|credit/i.test(ts)) type = INCOME;
      else if (/הוצא|expense|חובה|debit/i.test(ts)) type = EXPENSE;
      else if (isStatement || !neg) type = a < 0 ? INCOME : EXPENSE;
      else type = a < 0 ? EXPENSE : INCOME;
      amount = Math.abs(a);
    }
    const desc = String(col.desc !== undefined ? r[col.desc] : "").trim();
    const catTxt = col.cat !== undefined ? String(r[col.cat] || "").trim() : "";
    let cat;
    if (catTxt && opts.cats) { const f = opts.cats.find(x => x.type === type && normDesc(x.name) === normDesc(catTxt)); if (f) cat = f.id; }
    const refund = col.refund !== undefined ? /^(כן|yes|true|1|v|✓)$/i.test(String(r[col.refund]).trim()) : undefined;
    out.push({ type, amount, date, desc: desc || catTxt || "תנועה", branch: catTxt, cat, refund });
  }
  return out;
}

// ---------------------------------------------------------------------
//  גיבוי של האפליקציה עצמה (JSON)
// ---------------------------------------------------------------------
export function parseOwnBackup(j, opts = {}) {
  const items = (j.tx || []).map(t => ({
    type: t.type === INCOME ? INCOME : EXPENSE, amount: Math.abs(Math.round(t.amount)), date: t.date, desc: t.desc || "",
    cat: t.cat, refund: t.refund, note: t.note, items: t.items, key: t.key || ("card|" + t.id)
  })).filter(t => t.amount > 0 && parseDate(t.date));
  return { kind: "card", items: finish(items, "card", "גיבוי", opts), warnings: [], settings: j.settings || null };
}
