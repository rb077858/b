// =====================================================================
//  כרטיס - לוגיקה טהורה (בלי DOM ובלי Firebase), כדי שאפשר לבדוק ב-node
//  סכומים נשמרים תמיד באגורות (מספר שלם)
// =====================================================================

export const EXPENSE = "expense", INCOME = "income";

// ---------- קטגוריות ברירת מחדל ----------
export const DEFAULT_CATS = [
  { id: "eat", name: "אוכל בחוץ", icon: "🍔", type: EXPENSE, color: "#e0662f" },
  { id: "snacks", name: "ממתקים ושתייה", icon: "🍫", type: EXPENSE, color: "#b04a8a" },
  { id: "groceries", name: "סופר ומכולת", icon: "🛒", type: EXPENSE, color: "#2f8a5c" },
  { id: "transport", name: "תחבורה", icon: "🚌", type: EXPENSE, color: "#2f6fb0" },
  { id: "fun", name: "בילויים ופנאי", icon: "🎬", type: EXPENSE, color: "#7b4fc9" },
  { id: "school", name: "לימודים וציוד", icon: "✏️", type: EXPENSE, color: "#c9932b" },
  { id: "clothes", name: "בגדים", icon: "👕", type: EXPENSE, color: "#d1495b" },
  { id: "tech", name: "אפליקציות ואינטרנט", icon: "📱", type: EXPENSE, color: "#3a8fa3" },
  { id: "gifts", name: "מתנות", icon: "🎁", type: EXPENSE, color: "#c2552f" },
  { id: "sport", name: "ספורט", icon: "⚽", type: EXPENSE, color: "#4f8a2f" },
  { id: "health", name: "בריאות", icon: "💊", type: EXPENSE, color: "#2d9c9c" },
  { id: "other", name: "אחר", icon: "📦", type: EXPENSE, color: "#7a7468" },
  { id: "allowance", name: "דמי כיס", icon: "💰", type: INCOME, color: "#2f8a5c" },
  { id: "refund", name: "החזר מההורים", icon: "↩️", type: INCOME, color: "#2f6fb0" },
  { id: "load", name: "טעינת כרטיס", icon: "💳", type: INCOME, color: "#7b4fc9" },
  { id: "bonus", name: "בונוס", icon: "⭐", type: INCOME, color: "#d4a017" },
  { id: "work", name: "עבודה", icon: "💼", type: INCOME, color: "#c9932b" },
  { id: "gift_in", name: "מתנה", icon: "🎁", type: INCOME, color: "#c2552f" },
  { id: "other_in", name: "אחר", icon: "➕", type: INCOME, color: "#7a7468" }
];
export const CAT_ICONS = ["🍔", "🍕", "🌯", "☕", "🍫", "🍬", "🥤", "🍦", "🛒", "🥖", "🚌", "🚕", "🚲", "⛽", "🎬", "🎮", "🎳", "🎟️", "✏️", "📚", "🎒", "👕", "👟", "📱", "💻", "🎧", "🎁", "⚽", "🏀", "🏊", "💊", "💇", "🎹", "🎸", "🐶", "✈️", "🏕️", "🎂", "📦", "💰", "↩️", "💳", "💼", "🪙", "➕", "⭐"];
export const CAT_COLORS = ["#e0662f", "#b04a8a", "#2f8a5c", "#2f6fb0", "#7b4fc9", "#c9932b", "#d1495b", "#3a8fa3", "#c2552f", "#4f8a2f", "#2d9c9c", "#7a7468"];

export function defaultSettings(name = "") {
  return {
    name: String(name || "").slice(0, 40),
    parent: "אבא",
    cats: DEFAULT_CATS.map(c => ({ ...c })),
    allowance: { enabled: false, mode: "fixed", amount: 0, refundDefault: true },
    rules: {},
    receiptNo: 0
  };
}

// ---------- כסף ----------
export function toAgorot(v) {
  if (typeof v === "number") return Math.round(v * 100);
  let s = String(v ?? "").replace(/[₪\s,]/g, "").replace(/[^\d.\-]/g, "");
  if (!s || s === "-" || s === ".") return NaN;
  const n = Number(s);
  return isFinite(n) ? Math.round(n * 100) : NaN;
}
export function money(ag, { sign = false, cur = true } = {}) {
  const n = Number(ag) || 0;
  const abs = Math.abs(n) / 100;
  const s = abs.toLocaleString("he-IL", { minimumFractionDigits: abs % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const pre = n < 0 ? "-" : (sign && n > 0 ? "+" : "");
  return cur ? `${pre}₪${s}` : `${pre}${s}`;
}
export const money2 = ag => (Number(ag) < 0 ? "-" : "") + "₪" + (Math.abs(Number(ag) || 0) / 100).toLocaleString("he-IL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ---------- תאריכים ----------
export const pad = n => String(n).padStart(2, "0");
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => ymd(new Date());
export const monthOf = date => String(date).slice(0, 7);
export function addMonths(ym, n) {
  let [y, m] = ym.split("-").map(Number);
  m += n; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1;
  return `${y}-${pad(m)}`;
}
export const HEB_MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
export const monthName = ym => { const [y, m] = ym.split("-").map(Number); return `${HEB_MONTHS[m - 1]} ${y}`; };
export const fmtDate = d => { const [y, m, dd] = String(d).split("-"); return `${dd}/${m}/${y}`; };
export const fmtDateShort = d => { const [, m, dd] = String(d).split("-"); return `${Number(dd)}/${Number(m)}`; };
const WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
export function dayLabel(d) {
  const t = todayStr();
  if (d === t) return "היום";
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (d === ymd(y)) return "אתמול";
  const dt = new Date(d + "T12:00:00");
  return `יום ${WEEKDAYS[dt.getDay()]}, ${fmtDate(d)}`;
}
// תאריך תקין? (YYYY-MM-DD)
export function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T12:00:00");
  return !isNaN(d) && ymd(d) === s;
}
// "13/08/2026", "13.8.26", "2026-08-13", מספר סידורי של Excel
export function parseDate(v) {
  if (v instanceof Date && !isNaN(v)) return ymd(v);
  if (typeof v === "number" && v > 20000 && v < 80000) { // Excel serial
    const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) { const r = `${m[1]}-${pad(m[2])}-${pad(m[3])}`; return validDate(r) ? r : null; }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    let y = Number(m[3]); if (y < 100) y += 2000;
    const r = `${y}-${pad(m[2])}-${pad(m[1])}`; return validDate(r) ? r : null;
  }
  return null;
}

// ---------- חישובים ----------
export const signed = t => (t.type === INCOME ? 1 : -1) * t.amount;
export function balance(txs) { return txs.reduce((s, t) => s + signed(t), 0); }
export function monthTx(txs, ym) { return txs.filter(t => monthOf(t.date) === ym); }
export function totals(txs) {
  let inc = 0, exp = 0;
  for (const t of txs) t.type === INCOME ? (inc += t.amount) : (exp += t.amount);
  return { inc, exp, net: inc - exp };
}
export function byCategory(txs, type = EXPENSE) {
  const m = new Map();
  for (const t of txs) if (t.type === type) m.set(t.cat, (m.get(t.cat) || 0) + t.amount);
  return [...m.entries()].map(([cat, sum]) => ({ cat, sum })).sort((a, b) => b.sum - a.sum);
}
export function sortTx(txs) {
  return [...txs].sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : (b.t || 0) - (a.t || 0)));
}
export function catById(settings, id) {
  const cats = (settings && settings.cats) || DEFAULT_CATS;
  return cats.find(c => c.id === id) || { id, name: id === undefined ? "ללא" : "אחר", icon: "📦", color: "#7a7468", type: EXPENSE };
}

// ---------- דמי כיס וקבלה ----------
// מחזיר את מה שמופיע בקבלה של חודש: שורות, סכום לטעינה, והוצאות לידיעה
export function receiptFor(txs, settings, ym, { includeInfo = false } = {}) {
  const al = (settings && settings.allowance) || {};
  const mtx = sortTx(monthTx(txs, ym)).reverse();
  const exp = mtx.filter(t => t.type === EXPENSE);
  const tot = totals(mtx);
  let lines = [], due = 0;
  if (al.mode === "expenses") {
    lines = exp.filter(t => t.refund);
    due = lines.reduce((s, t) => s + t.amount, 0);
  } else {
    due = Math.max(0, Math.round(al.amount || 0));
  }
  const info = includeInfo ? (al.mode === "expenses" ? exp.filter(t => !t.refund) : exp) : [];
  return { mode: al.mode === "expenses" ? "expenses" : "fixed", lines, info, due, totals: tot, month: ym, count: lines.length };
}

// ---------- סיווג אוטומטי ----------
const RULES = [
  ["transport", /רב[ -]?קו|אגד|\bדן\b|רכבת|מונית|gett|yango|moovit|קווים|אקסטרה|סופרבוס|נתיב|פנגו|מוביט/i],
  ["tech", /google|apple|app\b|itunes|spotify|netflix|steam|playstation|xbox|internic|domain|דומיין|monyx|openai|chatgpt|microsoft|amazon|aliexpress|temu|שיין|shein|סלקום|פרטנר|הוט מובייל|גולן טלקום|019|012/i],
  ["fun", /סינמה|קולנוע|yes planet|פלאנט|באולינג|קיאק|פארק|לונה|כרטיס|tickets|קאנטרי|escape|אסקייפ|מוזיאון|גן חיות|ספארי|פיינטבול|ליזר/i],
  ["school", /מכשירי כתיבה|כתיבה|סטוק|ספרים|צומת ספרים|סטימצקי|office|אופיס|דפוס|הדפס|צילום/i],
  ["clothes", /בגד|קסטרו|fox|פוקס|h&m|zara|זארה|גולף|טרמינל|נייקי|nike|adidas|אדידס|שילב|אמריקן איגל|נעל/i],
  ["sport", /ספורט|sport|דקאטלון|decathlon|כושר|בריכה ציבורית|מגרש/i],
  ["health", /סופר[ -]?פארם|super-?pharm|פארם|מרקחת|רופא|קופת חולים|מכבי|כללית|לאומית|מאוחדת|אופטיקה/i],
  ["snacks", /ממתק|קנדי|candy|פיצוחי|קליית|יוגו|חטיפ|מכונות אוטומ|קיוסק|גלידה|גלידר|ברד|שתייה|שוקולד/i],
  ["eat", /אוכל|פלאפל|פיצ|חומוס|קפה|cafe|coffee|המבורג|בורגר|burger|שווארמ|סושי|מסעד|מזנון|קצפת|מנגל|ריבר|רי באר|\bרי\b|מאפה|לחם משה|מקדונלד|mcdonald|ארומה|גרג|לנדוור|בייגל|סנדוויץ|טוסט|קרפ|דומינו|פונדק|bbb|ג'ירף|נאפיס|פסטה/i],
  ["groceries", /סופר|מרקט|market|מכולת|אושר עד|שופרסל|רמי לוי|יוחננוף|ויקטורי|יינות ביתן|מגה|טיב טעם|דיל בשפע|הכל כאן|טלקייק|קרפור|am:pm|ampm|פרש|מינימרקט|חצי חינם|אלונית|ירקות|פירות/i],
  ["gifts", /מתנ|gift|פרחים|צעצוע|toys/i]
];
const BRANCH = [
  [/מסעדות|מזון מהיר/, "eat"], [/מזון ומשקא/, "groceries"], [/פנאי|בילוי|תיירות|תרבות/, "fun"],
  [/ציוד ומשרד|ספרים|חינוך/, "school"], [/מחשבים|כלי עבודה|תקשורת|שירותי ייע/, "tech"],
  [/תחבורה|רכב|דלק|חניה/, "transport"], [/הלבשה|הנעלה|אופנה/, "clothes"], [/רפואה|פארם|בריאות/, "health"],
  [/ספורט/, "sport"]
];
export const normDesc = s => String(s || "").replace(/\s+/g, " ").replace(/[״"׳']/g, "").trim().toLowerCase();
export function autoCategory(desc, { branch = "", type = EXPENSE, rules = {}, cats } = {}) {
  const have = id => !cats || cats.some(c => c.id === id);
  const learned = rules[normDesc(desc)];
  if (learned && have(learned)) return learned;
  if (type === INCOME) {
    if (/טעינ|נטען|load/i.test(desc) && have("load")) return "load";
    if (/בונוס|bonus/i.test(desc) && have("bonus")) return "bonus";
    if (/החזר|refund/i.test(desc) && have("refund")) return "refund";
    if (/דמי כיס|allowance/i.test(desc) && have("allowance")) return "allowance";
    if (/משכורת|עבודה|שכר/i.test(desc) && have("work")) return "work";
    if (/מתנ/i.test(desc) && have("gift_in")) return "gift_in";
    return have("other_in") ? "other_in" : "other";
  }
  for (const [id, re] of RULES) if (re.test(desc) && have(id)) return id;
  for (const [re, id] of BRANCH) if (re.test(branch) && have(id)) return id;
  return "other";
}

// ---------- כפילויות ----------
// האם תנועה מיובאת נראית כמו תנועה שכבר קיימת (אותו סוג וסכום, עד יום הפרש)
export function findDup(item, existing, used = new Set()) {
  const d0 = new Date(item.date + "T12:00:00").getTime();
  let best = null, bestDiff = 99;
  for (const t of existing) {
    if (used.has(t)) continue;
    if (t.type !== item.type || t.amount !== item.amount) continue;
    if (item.key && t.key && item.key === t.key) return t;
    const diff = Math.abs(new Date(t.date + "T12:00:00").getTime() - d0) / 864e5;
    if (diff <= 1 && diff < bestDiff) { best = t; bestDiff = diff; }
  }
  return best;
}
// מסמן כפילויות בתוך רשימת ייבוא ומול הקיים. מחזיר את אותם פריטים עם dup = תיאור הכפילות
export function markDups(items, existing) {
  const used = new Set();
  const keys = new Set(existing.map(t => t.key).filter(Boolean));
  const seen = [];
  for (const it of items) {
    it.dup = null;
    if (it.key && keys.has(it.key)) { it.dup = "כבר יובא בעבר"; continue; }
    const d = findDup(it, existing, used);
    if (d) { used.add(d); it.dup = `כבר קיים: ${d.desc || ""} (${fmtDateShort(d.date)})`; continue; }
    // אותה תנועה משני מקורות באותו ייבוא (למשל SMS + דף חיוב)
    const d2 = seen.find(s => s.src !== it.src && s.type === it.type && s.amount === it.amount && !s._paired
      && Math.abs(new Date(s.date) - new Date(it.date)) <= 864e5);
    if (d2) { d2._paired = true; it.dup = `מופיע גם ב${d2.srcName || "קובץ אחר"}`; continue; }
    seen.push(it);
  }
  for (const s of seen) delete s._paired;
  return items;
}

// ---------- ייצוא CSV ----------
export function toCSV(txs, settings) {
  const q = v => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["תאריך", "סוג", "קטגוריה", "תיאור", "סכום", "מגיע החזר", "פירוט", "הערה"];
  const rows = sortTx(txs).reverse().map(t => [
    fmtDate(t.date), t.type === INCOME ? "הכנסה" : "הוצאה", catById(settings, t.cat).name, t.desc || "",
    ((t.type === INCOME ? 1 : -1) * t.amount / 100).toFixed(2), t.type === EXPENSE ? (t.refund ? "כן" : "לא") : "",
    (t.items || []).map(i => `${i.name}${i.qty > 1 ? " ×" + i.qty : ""}${i.price ? " " + (i.price / 100).toFixed(2) : ""}`).join("; "), t.note || ""
  ]);
  return "﻿" + [head, ...rows].map(r => r.map(q).join(",")).join("\r\n");
}

// מפתח יציב לתנועה מיובאת (כדי לא לייבא פעמיים את אותו קובץ)
export function importKey(src, date, amount, desc, n = 0) {
  return `${src}|${date}|${amount}|${normDesc(desc).slice(0, 40)}|${n}`.slice(0, 120);
}
