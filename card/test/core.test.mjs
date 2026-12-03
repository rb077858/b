// בדיקות ללוגיקה ולמנתחי הייבוא: node card/test/core.test.mjs
import assert from "node:assert/strict";
import * as C from "../core.js";
import { parseSmsText, rowsToItems, visualToLogical, parseCsv, parseOwnBackup } from "../importers.js";

let n = 0;
const t = (name, f) => { try { f(); n++; console.log("  ok  ", name); } catch (e) { console.log("  FAIL", name, "\n      ", e.message); process.exitCode = 1; } };
const opts = { cats: C.DEFAULT_CATS, rules: {} };

t("toAgorot", () => {
  assert.equal(C.toAgorot("12.5"), 1250); assert.equal(C.toAgorot("₪ 1,234.56"), 123456);
  assert.equal(C.toAgorot(7.24), 724); assert.ok(isNaN(C.toAgorot("abc")));
});
t("money", () => { assert.equal(C.money(1250), "₪12.50"); assert.equal(C.money(-2000), "-₪20"); assert.equal(C.money2(-125716), "-₪1,257.16"); });
t("parseDate", () => {
  assert.equal(C.parseDate("13/08/2026"), "2026-08-13"); assert.equal(C.parseDate("1.9.26"), "2026-09-01");
  assert.equal(C.parseDate("2026-12-02"), "2026-12-02"); assert.equal(C.parseDate(46000), "2025-12-09");
  assert.equal(C.parseDate("31/02/2026"), null);
});
t("addMonths", () => { assert.equal(C.addMonths("2026-12", 1), "2027-01"); assert.equal(C.addMonths("2026-01", -1), "2025-12"); });
t("balance & totals", () => {
  const tx = [{ type: "income", amount: 30000 }, { type: "expense", amount: 1050 }, { type: "expense", amount: 450 }];
  assert.equal(C.balance(tx), 28500); assert.deepEqual(C.totals(tx), { inc: 30000, exp: 1500, net: 28500 });
});
t("receipt: expenses mode sums only refund-flagged", () => {
  const s = { allowance: { enabled: true, mode: "expenses" } };
  const tx = [
    { type: "expense", amount: 2200, date: "2026-11-24", refund: true },
    { type: "expense", amount: 500, date: "2026-11-24", refund: false },
    { type: "expense", amount: 900, date: "2026-10-31", refund: true },
    { type: "income", amount: 25000, date: "2026-11-01" }];
  const r = C.receiptFor(tx, s, "2026-11", { includeInfo: true });
  assert.equal(r.due, 2200); assert.equal(r.lines.length, 1); assert.equal(r.info.length, 1);
});
t("receipt: fixed mode", () => {
  const r = C.receiptFor([], { allowance: { enabled: true, mode: "fixed", amount: 20000 } }, "2026-11");
  assert.equal(r.due, 20000); assert.equal(r.mode, "fixed");
});
t("autoCategory", () => {
  assert.equal(C.autoCategory("שלום פלאפל כפר עציון"), "eat");
  assert.equal(C.autoCategory("רב קו טעינה"), "transport");
  assert.equal(C.autoCategory("מנגלגלים", { branch: "מזון ומשקא" }), "eat");
  assert.equal(C.autoCategory("משהו לא ידוע", { branch: "פנאי בילוי" }), "fun");
  assert.equal(C.autoCategory("טעינת כרטיס", { type: "income" }), "load");
  assert.equal(C.autoCategory("משהו", { rules: { "משהו": "gifts" } }), "gifts");
});
t("visualToLogical", () => {
  assert.equal(visualToLogical("אקשמו ןוזמ השמ םחל"), "לחם משה מזון ומשקא");
  assert.equal(visualToLogical("ןיימוד םשר internic.co.il"), "internic.co.il רשם דומיין");
});
const SMS = `[13 Aug 2026, 18:14] Cal: היי,
בכרטיס My Cal שלך נטען סכום של: ₪300, בתאריך 13/08/2026.
היתרה בכרטיס: ₪368.28
[13 Aug 2026, 18:14] Cal: היי,
בכרטיס My Cal שלך בוצעה עסקה בסכום של: ₪105, בתאריך 13/08/2026, בבית העסק: אוטו אוכל ירושלים. היתרה בכרטיס: ₪263.28. יתרת הקאשבק: ₪0.00
[13 Aug 2026, 18:20] Cal: היי,
בכרטיס My Cal שלך בוצעה עסקה בסכום של: ₪105, בתאריך 13/08/2026, בבית העסק: אוטו אוכל ירושלים. היתרה בכרטיס: ₪158.28. יתרת הקאשבק: ₪0.00
[26 Aug 2026, 15:21] Cal: היי,
בכרטיס My Cal שלך בוצעה עסקה בסכום של: ₪10, בתאריך 26/08/2026, בבית העסק: סנדוויץ' סינמה י-ם בע"מ. היתרה בכרטיס: ₪148.28. יתרת הקאשבק: ₪0.00`;
t("SMS: loads, purchases, identical purchases kept, last balance", () => {
  const r = parseSmsText(SMS, opts);
  assert.equal(r.items.length, 4);
  assert.equal(r.items[0].type, "income"); assert.equal(r.items[0].cat, "load");
  assert.equal(r.items[1].amount, 10500); assert.notEqual(r.items[1].key, r.items[2].key);
  assert.equal(r.items[3].desc, `סנדוויץ' סינמה י-ם בע"מ`);
  assert.equal(r.lastBalance, 14828);
});
t("markDups: same purchase from SMS and statement + existing", () => {
  const items = [
    { type: "expense", amount: 4100, date: "2026-10-18", src: "cal", srcName: "דף חיוב" },
    { type: "expense", amount: 4100, date: "2026-10-18", src: "sms", srcName: "SMS" },
    { type: "expense", amount: 900, date: "2026-10-13", src: "cal" }];
  C.markDups(items, [{ type: "expense", amount: 900, date: "2026-10-14", desc: "קולה" }]);
  assert.equal(items[0].dup, null); assert.ok(items[1].dup); assert.ok(items[2].dup);
});
t("Excel-like rows: Cal export headers", () => {
  const rows = [["פירוט עסקאות"], [], ["תאריך עסקה", "שם בית העסק", "סכום עסקה", "סכום חיוב", "ענף"], ["05/11/2026", "שופרסל דיל", 45.9, 45.9, "מזון"], ["סה\"כ", "", "", 45.9]];
  const r = rowsToItems(rows, opts);
  assert.equal(r.length, 1); assert.equal(r[0].amount, 4590); assert.equal(r[0].type, "expense");
});
t("CSV round trip of own export", () => {
  const s = { cats: C.DEFAULT_CATS };
  const tx = [{ id: "a", type: "expense", amount: 2200, date: "2026-11-24", cat: "eat", desc: "פיצה, קולה", refund: true, items: [{ name: "פיצה", qty: 2, price: 1100 }] },
    { id: "b", type: "income", amount: 25000, date: "2026-11-01", cat: "allowance", desc: "דמי כיס" }];
  const r = parseCsv(C.toCSV(tx, s), opts);
  assert.equal(r.items.length, 2);
  const e = r.items.find(i => i.type === "expense");
  assert.equal(e.desc, "פיצה, קולה"); assert.equal(e.cat, "eat"); assert.equal(e.refund, true);
  assert.equal(r.items.find(i => i.type === "income").amount, 25000);
});
t("own JSON backup", () => {
  const r = parseOwnBackup({ app: "card", tx: [{ id: "x", type: "expense", amount: 500, date: "2026-01-02", cat: "snacks", desc: "במבה" }] }, opts);
  assert.equal(r.items[0].key, "card|x"); assert.equal(r.items[0].cat, "snacks");
});
console.log(`\n${n} passed`);
