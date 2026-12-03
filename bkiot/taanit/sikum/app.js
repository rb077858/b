/* סיכומי בקיאות: בחירת מסכת וטווח דפים, והרכבת הסיכום */
(function () {
  "use strict";

  const SEVEN = 7; // "שבעה דפים": דף ההתחלה ועוד שישה אחריו
  const $ = (id) => document.getElementById(id);
  const books = window.SIKUM.books;
  let book = null;

  /* ---------- מספרים עבריים ---------- */
  function heNum(n) {
    const ones = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"];
    const tens = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"];
    const hund = ["", "ק", "ר", "ש", "ת"];
    let s = "";
    if (n >= 100) { s += hund[Math.floor(n / 100)] || ""; n %= 100; }
    if (n === 15) s += "טו";
    else if (n === 16) s += "טז";
    else s += tens[Math.floor(n / 10)] + ones[n % 10];
    return s;
  }
  // עם גרש/גרשיים: ב' , כ"ב
  function heDaf(n) {
    const s = heNum(n);
    return s.length === 1 ? s + "'" : s.slice(0, -1) + '"' + s.slice(-1);
  }
  const amudA = (n) => heNum(n) + ".";
  const amudB = (n) => heNum(n) + ":";

  function amudCount(b, from, to) {
    let c = (to - from + 1) * 2;
    if (b.lastOnlyA && to === b.last) c -= 1;
    return c;
  }
  function dafRangeLabel(b, d) {
    return b.lastOnlyA && d === b.last ? amudA(d) : amudA(d) + " – " + amudB(d);
  }
  function perakimIn(b, from, to) {
    return b.perakim.filter((p) => p.to >= from && p.from <= to);
  }
  function perekOf(b, d) {
    // הפרק שבו הדף מתחיל
    let res = b.perakim[0];
    b.perakim.forEach((p) => { if (p.from <= d) res = p; });
    // אם פרק חדש מתחיל באמצע הדף, הדף מתחיל עדיין בפרק הקודם
    const starts = b.perakim.find((p) => p.from === d && p.n > 1);
    if (starts && d !== b.first) res = b.perakim[starts.n - 2];
    return res;
  }

  /* ---------- בחירת מסכת ---------- */
  function renderMasechtot() {
    const list = $("masList");
    list.innerHTML = "";
    Object.values(books).forEach((b) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mas";
      btn.dataset.id = b.id;
      btn.innerHTML = `<span class="mas-name">${b.name}</span><span class="mas-meta">${b.seder} · ${heDaf(b.first)}–${heDaf(b.last)} · ${b.perakim.length} פרקים</span>`;
      btn.addEventListener("click", () => selectBook(b.id));
      list.appendChild(btn);
    });
  }

  function selectBook(id, from, to) {
    book = books[id];
    document.querySelectorAll(".mas").forEach((el) => el.classList.toggle("on", el.dataset.id === id));
    $("openerWord").textContent = book.name;
    $("runMasechet").textContent = "מסכת " + book.name;
    $("runR").textContent = book.seder;
    $("runL").textContent = amudA(book.first) + " – " + (book.lastOnlyA ? amudA(book.last) : amudB(book.last));
    $("rangeStep").hidden = false;
    fillSelect($("selFrom"), book.first, book.last, from || book.first);
    fillTo(to || Math.min((from || book.first) + SEVEN - 1, book.last));
    renderQuick();
    renderStats();
    updateInfo();
  }

  function fillSelect(sel, a, b, val) {
    sel.innerHTML = "";
    for (let d = a; d <= b; d++) {
      const o = document.createElement("option");
      o.value = d;
      o.textContent = "דף " + heDaf(d);
      sel.appendChild(o);
    }
    sel.value = val;
  }
  function fillTo(val) {
    const from = +$("selFrom").value;
    fillSelect($("selTo"), from, book.last, Math.max(val, from));
  }

  function renderQuick() {
    const q = $("quick");
    q.innerHTML = "";
    const all = document.createElement("button");
    all.type = "button";
    all.className = "chip";
    all.textContent = "כל המסכת";
    all.addEventListener("click", () => setRange(book.first, book.last));
    q.appendChild(all);
    book.perakim.forEach((p) => {
      const c = document.createElement("button");
      c.type = "button";
      c.className = "chip";
      c.innerHTML = `פרק ${p.he} <small>${p.name}</small>`;
      c.title = `דף ${heDaf(p.from)} – ${heDaf(p.to)}`;
      c.addEventListener("click", () => setRange(p.from, p.to));
      q.appendChild(c);
    });
  }

  function setRange(from, to) {
    $("selFrom").value = from;
    fillTo(to);
    updateInfo();
    flash($("rangeInfo"));
  }

  function renderStats() {
    const n = book.last - book.first + 1;
    $("stats").innerHTML = `<div><b>${n}</b> דפים</div><div><b>${amudCount(book, book.first, book.last)}</b> עמודים</div><div><b>${book.perakim.length}</b> פרקים</div>`;
  }

  function updateInfo(note) {
    const from = +$("selFrom").value, to = +$("selTo").value;
    const n = to - from + 1;
    const per = perakimIn(book, from, to).map((p) => "פרק " + p.he).join(" · ");
    $("rangeInfo").innerHTML =
      `<b>${amudA(from)}</b> עד <b>${book.lastOnlyA && to === book.last ? amudA(to) : amudB(to)}</b>` +
      ` · ${n === 1 ? "דף אחד" : n + " דפים"} · ${amudCount(book, from, to)} עמודים` +
      `<br><small>${per}</small>` + (note ? `<div class="warn">${note}</div>` : "");
    $("tbRange").textContent = `מסכת ${book.name} · ${heDaf(from)}–${heDaf(to)}`;
  }

  function flash(el) {
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
  }

  /* ---------- הרכבת הסיכום ---------- */
  function perekBanner(p, cont) {
    return `<div class="perek-banner${cont ? " cont" : ""}">` +
      `<span class="pb-n">פרק ${p.he}</span><span class="pb-name">${p.name}</span>` +
      `${cont ? '<span class="pb-cont">(המשך)</span>' : ""}</div>`;
  }

  function build(id, from, to) {
    const b = books[id];
    const doc = $("doc");
    const pers = perakimIn(b, from, to);
    const toLabel = b.lastOnlyA && to === b.last ? amudA(to) : amudB(to);
    let html = `<header class="doc-head">
      <div class="dh-word">${b.name}</div>
      <div class="dh-mid">
        <div class="dh-title">סיכום מהלך הגמרא · מסכת ${b.name}</div>
        <div class="dh-range">דף ${heDaf(from)} – דף ${heDaf(to)} <span>(${amudA(from)} – ${toLabel})</span></div>
        <div class="dh-per">${pers.map((p) => `פרק ${p.he}: ${p.name}`).join(" · ")}</div>
      </div>
      <div class="dh-legend"><span class="r">כב.</span> = עמוד א<br><span class="r">כב:</span> = עמוד ב</div>
    </header><div class="doc-body">`;

    for (let d = from; d <= to; d++) {
      let body = b.dafim[d] || `<p class="missing">הסיכום לדף זה עדיין לא נכתב.</p>`;
      // באנר פרק: בתחילת המסכת, או בהמשך פרק כשהבחירה מתחילה באמצעו
      let pre = "";
      if (d === b.first) pre = perekBanner(b.perakim[0], false);
      else if (d === from) pre = perekBanner(perekOf(b, d), true);
      body = body.replace(/<div class="perek-mark" data-perek="(\d+)"><\/div>/g,
        (m, n) => perekBanner(b.perakim[+n - 1], false));
      html += `<section class="daf" id="daf-${d}">
        <div class="daf-h"><span class="daf-n">דף ${heDaf(d)}</span><span class="daf-r">${dafRangeLabel(b, d)}</span></div>
        ${pre}<div class="amud first">ע"א</div>${body}
      </section>`;
    }
    html += `</div><footer class="doc-foot">נוצר בסיכומי בקיאות · מסכת ${b.name} ${heDaf(from)}–${heDaf(to)}</footer>`;
    doc.innerHTML = html;

    $("outTitle").textContent = `מסכת ${b.name} · ${heDaf(from)}–${heDaf(to)}`;
    document.title = `סיכום ${b.name} ${heDaf(from)}–${heDaf(to)}`;
    $("home").hidden = true;
    $("out").hidden = false;
    history.replaceState(null, "", `#${id}/${from}-${to}`);
    window.scrollTo(0, 0);
  }

  /* ---------- אירועים ---------- */
  $("selFrom").addEventListener("change", () => {
    const from = +$("selFrom").value;
    fillTo(Math.max(+$("selTo").value || from, from));
    updateInfo();
  });
  $("selTo").addEventListener("change", () => updateInfo());

  $("btnSeven").addEventListener("click", () => {
    const from = +$("selFrom").value;
    const want = from + SEVEN - 1;
    const to = Math.min(want, book.last);
    fillTo(to);
    updateInfo(want > book.last ? `נשארו רק ${book.last - from + 1} דפים עד סוף המסכת.` : "");
    flash($("selTo").parentElement);
  });

  $("btnGo").addEventListener("click", () => build(book.id, +$("selFrom").value, +$("selTo").value));
  $("btnBack").addEventListener("click", () => {
    $("out").hidden = true;
    $("home").hidden = false;
    history.replaceState(null, "", location.pathname);
    document.title = "סיכומי בקיאות · מסכת תענית";
    window.scrollTo(0, 0);
  });
  $("btnPrint").addEventListener("click", () => window.print());
  $("chkCompact").addEventListener("change", (e) => document.body.classList.toggle("print-roomy", !e.target.checked));
  // שחור-לבן: חל גם על התצוגה, כדי לראות מראש איך זה ייצא בהדפסה
  function setBw(on) {
    document.body.classList.toggle("bw", on);
    $("chkBw").checked = on;
    try { localStorage.setItem("sikum-bw", on ? "1" : "0"); } catch (_) {}
  }
  $("chkBw").addEventListener("change", (e) => setBw(e.target.checked));
  try { if (localStorage.getItem("sikum-bw") === "1") setBw(true); } catch (_) {}
  $("btnLink").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(location.href);
      btn.textContent = "הקישור הועתק ✓";
    } catch (_) {
      btn.textContent = "העתיקו מהשורה למעלה";
    }
    setTimeout(() => (btn.textContent = "העתק קישור"), 1800);
  });

  /* ---------- טעינה ---------- */
  function fromHash() {
    const m = location.hash.match(/^#(\w+)\/(\d+)-(\d+)$/);
    if (!m || !books[m[1]]) return;
    const b = books[m[1]];
    const from = Math.max(b.first, Math.min(+m[2], b.last));
    const to = Math.max(from, Math.min(+m[3], b.last));
    selectBook(b.id, from, to);
    build(b.id, from, to);
  }
  renderMasechtot();
  fromHash();
  window.addEventListener("hashchange", fromHash);
})();
