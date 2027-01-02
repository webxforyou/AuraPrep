/* App core: helpers, quiz lock, dashboard, quiz engine, practicals, labs, papers, leaderboard, router. */
(function () {
  "use strict";
  const D = window.AURA_DATA, store = window.AuraStore, cloud = window.AuraCloud, Sync = window.AuraSync;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) =>
    String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  let lang = store.get("lang", "en") === "hi" ? "hi" : "en";
  const t = (o) => (o ? o[lang] || o.en : "");
  const S = (en, hi) => (lang === "hi" ? hi : en); // for textContent
  const T = (en, hi) => esc(S(en, hi)); // for HTML
  const view = $("#view");
  const subject = (id) => D.subjects.find((s) => s.id === id);
  const TYPES = { mcq: ["MCQ", "बहुविकल्पीय"], fill: ["Fill in the blanks", "रिक्त स्थान"], tf: ["True / False", "सही / गलत"], match: ["Match", "मिलान"] };
  const routes = {};
  let cleanups = [];
  const onCleanup = (fn) => cleanups.push(fn);

  /* ---------- quiz lock: nothing redraws the screen under a running quiz or lab ---------- */
  let lock = null, pendingRender = false;
  const setLock = (kind) => {
    lock = kind;
    if (!kind && pendingRender) { pendingRender = false; setTimeout(refresh, 4000); }
  };
  const leaveOk = () =>
    !lock || window.confirm(S("Leave now? This attempt will be lost.", "अभी छोड़ें? यह प्रयास हट जाएगा।"));
  /* background refresh (auth or sync). Student actions call render() directly. */
  function refresh() {
    if (lock) { pendingRender = true; return; }
    if ($("#view input:focus, #view select:focus, #view textarea:focus") || $("#profile[data-dirty]")) return;
    if (/^#\/account\/(signup)?$|^#\/(signup)/.test(location.hash)) return;
    render(true);
  }

  /* ---------- UI helpers ---------- */
  let toastTimer, closeTimer, lastFocus;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }
  function openModal(title, html) {
    const m = $("#modal");
    clearTimeout(closeTimer);
    lastFocus = document.activeElement;
    $("#modalTitle").textContent = title;
    $("#modalBody").innerHTML = html;
    m.hidden = false;
    void m.offsetWidth;
    m.classList.add("open");
    document.body.classList.add("locked");
    $("#modalClose").focus();
  }
  function closeModal() {
    const m = $("#modal");
    if (m.hidden || !m.classList.contains("open")) return false;
    m.classList.remove("open");
    document.body.classList.remove("locked");
    closeTimer = setTimeout(() => { m.hidden = true; }, 220);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    return true;
  }
  const points = (p) =>
    Object.keys(p.best).filter((k) => p.best[k].type === "quiz" && Sync.current(k)).reduce((n, k) => n + p.best[k].points, 0);
  const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  function streak(p) {
    const d = new Date();
    let n = 0;
    if (!p.days.includes(dayKey(d))) d.setDate(d.getDate() - 1);
    while (p.days.includes(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  /* ---------- dashboard ---------- */
  function addMonths(date, n) {
    const d = new Date(date), day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return d;
  }
  function remaining(target, now) {
    if (now >= target) return [0, 0, 0, 0, 0];
    let months = 0;
    while (addMonths(now, months + 1) <= target) months++;
    let ms = target - addMonths(now, months);
    const take = (unit) => { const v = Math.floor(ms / unit); ms -= v * unit; return v; };
    return [months, take(864e5), take(36e5), take(6e4), take(1e3)];
  }
  function timetable() {
    const rows = D.subjects.slice().sort((a, b) => a.examDate.localeCompare(b.examDate))
      .map((s) => `<tr><td>${esc(t(s.name))}</td><td>${esc(new Date(s.examDate + "T00:00:00").toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric" }))}</td></tr>`)
      .join("");
    openModal(S("Exam Timetable 2027", "परीक्षा समय सारणी 2027"),
      `<table><tr><th>${T("Subject", "विषय")}</th><th>${T("Date", "तारीख")}</th></tr>${rows}</table>
      <p class="muted">${T("Confirm dates and timings with your school or", "तारीख और समय स्कूल से या यहाँ जाँचें:")} <a href="https://mpbse.nic.in/" target="_blank" rel="noopener">mpbse.nic.in</a></p>`);
  }
  function dashboard() {
    const p = Sync.read();
    const done = D.practicals.filter((x) => p.done[x.id]).length;
    const units = [S("Months", "महीने"), S("Days", "दिन"), S("Hours", "घंटे"), S("Minutes", "मिनट"), S("Seconds", "सेकंड")];
    const last = store.get("last", "");
    view.innerHTML = `<section class="card"><h1>${T("Board exam countdown", "बोर्ड परीक्षा उलटी गिनती")}</h1>
        <p class="muted">${T("Security (NSQF) paper: 25 February 2027", "सुरक्षा (NSQF) पेपर: 25 फ़रवरी 2027")}</p>
        <div class="count" role="timer">${units.map((u) => `<div><b>0</b><small>${esc(u)}</small></div>`).join("")}</div>
        <button class="btn primary block" id="tt" type="button">📅 ${T("Exam Timetable", "परीक्षा समय सारणी")}</button></section>
      <div class="stats">
        <div class="card"><div class="big">${done}/${D.practicals.length}</div><small>${T("Practicals done", "प्रायोगिक पूर्ण")}</small></div>
        <div class="card"><div class="big">${points(p)}</div><small>${T("Quiz best points", "क्विज़ सर्वश्रेष्ठ अंक")}</small></div>
        <div class="card"><div class="big">${streak(p)}🔥</div><small>${T("Day streak", "लगातार दिन")}</small></div>
      </div>
      ${/^#\/subjects\//.test(last) ? `<a class="btn primary block" href="${esc(last)}">▶ ${T("Resume where you left", "जहाँ छोड़ा था वहीं से")}</a>` : ""}
      <h2>${T("Quick jump", "सीधे जाएँ")}</h2>
      <div class="grid">${[["subjects", "📚", "Subjects & quizzes", "विषय और क्विज़"], ["practicals", "🧪", "Practicals", "प्रायोगिक"], ["labs", "🎮", "Labs & games", "लैब और खेल"], ["papers", "📄", "Papers & books", "प्रश्नपत्र और पुस्तकें"], ["leaderboard", "🏆", "Leaderboard", "लीडरबोर्ड"]]
        .map(([r, i, en, hi]) => `<a class="card" href="#/${r}">${i} <b>${T(en, hi)}</b></a>`).join("")}</div>`;
    $("#tt").onclick = timetable;
    const boxes = $$(".count b"), target = new Date(D.exam.countdownTo);
    const tick = () => remaining(target, new Date()).forEach((v, i) => { boxes[i].textContent = v; });
    tick();
    const id = setInterval(tick, 1000);
    onCleanup(() => clearInterval(id));
  }

  /* ---------- resources ---------- */
  const SAVED = "auraprep-saved-v1";
  function resourceItem(r) {
    const external = /^https?:/.test(r.url);
    const href = r.kind === "note" ? `#/subjects/${r.subject}/notes` : r.url;
    return `<div class="list-item"><a class="btn block" href="${esc(href)}" ${external ? 'target="_blank" rel="noopener"' : ""}>${{ drive: "📁", portal: "🌐", note: "🗒️" }[r.kind] || "🔗"} ${esc(t(r.title))}</a>
      ${r.offline && !cloud.isNative() ? `<button type="button" class="btn block" data-save="${esc(r.id)}">⬇ ${T("Save Offline", "ऑफ़लाइन सेव करें")} (~${r.offline.sizeKB} KB)</button>` : ""}</div>`;
  }
  async function markSaved() {
    try {
      const cache = await caches.open(SAVED);
      for (const b of $$("[data-save]")) {
        if (!(await cache.match(D.resources.find((x) => x.id === b.dataset.save).url))) continue;
        b.dataset.saved = "1";
        b.textContent = "✅ " + S("Saved. Tap to remove", "सेव है। हटाने के लिए दबाएँ");
      }
    } catch (e) { /* Cache Storage unavailable */ }
  }
  async function toggleSave(btn) {
    const r = D.resources.find((x) => x.id === btn.dataset.save);
    btn.disabled = true;
    try {
      const cache = await caches.open(SAVED);
      if (btn.dataset.saved) await cache.delete(r.url);
      else {
        const res = await fetch(r.url, { cache: "reload" });
        if (!res.ok) throw new Error("http");
        if ((await res.clone().blob()).size > 8 * 1024 * 1024) throw new Error("big");
        await cache.put(r.url, res);
      }
      render(true);
    } catch (e) {
      btn.disabled = false;
      toast(e && e.message === "big" ? S("File is larger than 8 MB.", "फ़ाइल 8 MB से बड़ी है।")
        : e && e.name === "QuotaExceededError" ? S("Phone storage is full.", "फ़ोन की स्टोरेज भरी है।")
        : S("Could not save. Check your internet.", "सेव नहीं हुआ। इंटरनेट जाँचें।"));
    }
  }
  function papers() {
    const items = D.resources.filter((r) => r.category === "paper");
    view.innerHTML = `<h1>${T("Papers & books", "प्रश्नपत्र और पुस्तकें")}</h1>
      <section class="card"><h2>${T("Question papers", "प्रश्नपत्र")}</h2>${items.map(resourceItem).join("")}
      ${items.some((r) => r.subject !== "all") ? "" : `<p class="muted">${T("No subject papers added yet. Check the official portal.", "अभी विषयवार प्रश्नपत्र नहीं जोड़े गए। आधिकारिक पोर्टल देखें।")}</p>`}</section>
      <section class="card" style="margin-top:12px"><h2>${T("Books", "पुस्तकें")}</h2>${D.resources.filter((r) => r.category === "book").map(resourceItem).join("")}</section>`;
    markSaved();
  }

  /* ---------- quiz engine ---------- */
  const shuffle = (a) => {
    const x = a.slice();
    for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
    return x;
  };
  const norm = (s) =>
    String(s).normalize("NFC").toLowerCase().replace(/[०-९]/g, (d) => "०१२३४५६७८९".indexOf(d)).replace(/−/g, "-").replace(/\s+/g, "").replace(/[।.]+$/, "");

  /* filter: {strand} or {chapter} makes it practice only (no points) */
  function quizSetup(box, sid, filter) {
    const f = filter || {};
    const pool = D.questions.filter((q) => (sid === "all" || q.subject === sid) && (!f.strand || q.strand === f.strand) && (!f.chapter || q.chapter === f.chapter));
    const practice = !!(f.strand || f.chapter);
    const types = Object.keys(TYPES).filter((k) => pool.some((q) => q.type === k));
    if (!pool.length) { box.innerHTML = `<p class="muted">${T("Questions for this section are coming soon.", "इस भाग के प्रश्न जल्द आएँगे।")}</p>`; return; }
    box.innerHTML = `<h2>${T("Quiz", "क्विज़")} <span class="muted">(${pool.length})</span></h2>
      ${practice ? `<p class="muted">${T("Practice only: no leaderboard points.", "केवल अभ्यास: लीडरबोर्ड अंक नहीं।")}</p>` : ""}
      <label>${T("Question type", "प्रश्न प्रकार")}<select id="qtype"><option value="all">${T("All types", "सभी प्रकार")}</option>${types.map((k) => `<option value="${k}">${T(...TYPES[k])}</option>`).join("")}</select></label>
      <label>${T("Mode", "तरीका")}<select id="qmode"><option value="instant">${T("Instant feedback", "तुरंत उत्तर")}</option><option value="mock">${T("Timed mock test (45 s per question)", "समयबद्ध मॉक टेस्ट (45 से./प्रश्न)")}</option></select></label>
      <button type="button" class="btn primary block" id="start">${T("Start", "शुरू करें")}</button>`;
    $("#start", box).onclick = () => {
      const type = $("#qtype", box).value;
      const list = shuffle(pool.filter((q) => type === "all" || q.type === type));
      runQuiz(box, list, $("#qmode", box).value === "mock", practice, sid, f);
    };
  }

  function runQuiz(box, list, mock, practice, sid, filter) {
    const results = [], end = Date.now() + list.length * 45000, owner = Sync.uid();
    let i = 0, timer = null, over = false;
    const left = () => Math.max(0, Math.ceil((end - Date.now()) / 1000));
    const clock = () => `⏱ ${Math.floor(left() / 60)}:${String(left() % 60).padStart(2, "0")}`;
    setLock(mock ? "mock" : "quiz");
    if (mock) {
      timer = setInterval(() => {
        const el = $("#clock", box);
        if (el) el.textContent = clock();
        if (!left()) finish();
      }, 500);
      onCleanup(() => clearInterval(timer));
    }
    const submit = () => `<button class="btn primary block">${T("Submit", "जमा करें")}</button>`;

    function show() {
      const q = list[i];
      let body;
      if (q.type === "mcq" || q.type === "tf") {
        const opts = q.type === "tf" ? [[true, S("True", "सही")], [false, S("False", "गलत")]] : shuffle(q.options.map((o, n) => [n, t(o)]));
        body = opts.map(([v, label]) => `<button type="button" class="btn opt block" data-v="${v}">${esc(label)}</button>`).join("");
      } else if (q.type === "fill") {
        const numeric = q.accept.every((a) => /^\d+(\.\d+)?$/.test(a));
        body = `<form id="ff" autocomplete="off"><label>${T("Your answer", "आपका उत्तर")}<input id="fill" ${numeric ? 'inputmode="decimal"' : ""} autocapitalize="off" enterkeyhint="done"></label>${submit()}</form>`;
      } else {
        const rights = shuffle(q.pairs.map((_, n) => n));
        body = `<form id="mf">${q.pairs.map((p, n) => `<label>${esc(t(p[0]))}<select data-n="${n}" required><option value="">—</option>${rights.map((r) => `<option value="${r}">${esc(t(q.pairs[r][1]))}</option>`).join("")}</select></label>`).join("")}${submit()}</form>`;
      }
      box.innerHTML = `<div class="row between"><span class="tag">${esc(t(subject(q.subject).name))} · ${T(...TYPES[q.type])}</span><span>${i + 1}/${list.length} ${mock ? `<b id="clock">${clock()}</b>` : ""}</span></div>
        <div class="progress"><i style="transform:scaleX(${(i + 1) / list.length})"></i></div>
        <h3>${esc(t(q.q))}</h3>${body}<div id="fb" aria-live="polite"></div>`;
      $$("[data-v]", box).forEach((b) => { b.onclick = () => answer(q, b.dataset.v === String(q.answer), b); });
      const ff = $("#ff", box), mf = $("#mf", box);
      if (ff) ff.onsubmit = (e) => {
        e.preventDefault();
        const v = $("#fill", box).value;
        if (v.trim()) answer(q, q.accept.some((a) => norm(a) === norm(v)));
      };
      if (mf) mf.onsubmit = (e) => { e.preventDefault(); answer(q, $$("select", mf).every((s) => s.value === s.dataset.n)); };
    }
    function answer(q, ok, btn) {
      if (results[i]) return;
      results[i] = { q, ok };
      if (mock) return advance();
      $$("[data-v],input,select,form button", box).forEach((el) => { el.disabled = true; });
      $$("[data-v]", box).forEach((b) => { if (b.dataset.v === String(q.answer)) b.classList.add("right"); });
      if (btn && !ok) btn.classList.add("wrong");
      const correct = q.type === "fill" ? q.accept[0]
        : q.type === "match" ? q.pairs.map((p) => `${t(p[0])} → ${t(p[1])}`).join("; ")
        : q.type === "tf" ? (q.answer ? S("True", "सही") : S("False", "गलत"))
        : t(q.options[q.answer]);
      $("#fb", box).innerHTML = `<div class="feedback ${ok ? "" : "no"}"><b>${ok ? T("Correct!", "सही!") : T("Answer: ", "उत्तर: ") + esc(correct)}</b><br>${esc(t(q.explain))}</div>
        <button type="button" class="btn primary block" id="next">${i + 1 < list.length ? T("Next", "अगला") : T("See result", "परिणाम देखें")}</button>`;
      $("#next", box).onclick = advance;
    }
    function advance() { i++; if (i < list.length) show(); else finish(); }
    function finish() {
      if (over) return;
      over = true;
      clearInterval(timer);
      setLock(null);
      list.forEach((q, n) => { if (!results[n]) results[n] = { q, ok: false }; });
      const correct = results.filter((r) => r.ok).length;
      if (!practice) {
        // one best score per subject+type, capped at 100 questions (1000 points)
        const sets = {};
        results.forEach((r) => {
          const k = `quiz:${r.q.subject}:${r.q.type}:${D.contentVersion}`;
          const g = sets[k] || (sets[k] = [0, 0]);
          if (r.ok) g[0] = Math.min(1000, g[0] + 10);
          g[1] = Math.min(1000, g[1] + 10);
        });
        Object.keys(sets).forEach((k) => Sync.record(owner, k, "quiz", ...sets[k]));
      }
      const wrong = results.filter((r) => !r.ok).map((r) => r.q);
      box.innerHTML = `<h2>${T("Result", "परिणाम")}</h2><p class="big">${correct}/${list.length}</p>
        <div class="progress"><i style="transform:scaleX(${correct / list.length})"></i></div>
        <p class="muted">${practice ? T("Practice does not change points.", "अभ्यास से अंक नहीं बदलते।") : T("10 points per correct answer. Best score is kept.", "हर सही उत्तर के 10 अंक। सर्वश्रेष्ठ स्कोर रखा जाता है।")}</p>
        ${wrong.length ? `<button type="button" class="btn primary block" id="retry">${T("Retry wrong answers", "गलत प्रश्न दोबारा")} (${wrong.length})</button>` : ""}
        ${mock && wrong.length ? `<details><summary>${T("Review mistakes", "गलतियाँ देखें")}</summary>${wrong.map((q) => `<div class="list-item"><b>${esc(t(q.q))}</b><br>${esc(t(q.explain))}</div>`).join("")}</details>` : ""}
        <button type="button" class="btn block" id="again">${T("New quiz", "नया क्विज़")}</button>`;
      const r = $("#retry", box);
      if (r) r.onclick = () => runQuiz(box, shuffle(wrong), false, true, sid, filter);
      $("#again", box).onclick = () => quizSetup(box, sid, filter);
    }
    show();
  }

  /* ---------- practicals ---------- */
  const listOf = (a, tag) => `<${tag}>${a.map((x) => `<li>${esc(t(x))}</li>`).join("")}</${tag}>`;
  function practicalCards(sid) {
    const p = Sync.read();
    const card = (x) => `<article class="card"><span class="tag">${esc(t(subject(x.subject).name))} · ${esc(t(x.branch))}</span><h2>${p.done[x.id] ? "✅ " : ""}${esc(t(x.title))}</h2>
      <details><summary>${T("Open practical", "प्रायोगिक खोलें")}</summary>
      <h3>${T("Aim", "उद्देश्य")}</h3><p>${esc(t(x.aim))}</p>
      <h3>${T("Apparatus", "सामग्री")}</h3>${listOf(x.apparatus, "ul")}
      <h3>${T("Procedure", "विधि")}</h3>${listOf(x.procedure, "ol")}
      <h3>${T("Observation table", "अवलोकन तालिका")}</h3><table><tr>${x.columns.map((c) => `<th>${esc(t(c))}</th>`).join("")}</tr>
      ${Array.from({ length: x.rows }, (_, r) => `<tr>${x.columns.map((c, n) => `<td><input data-obs="${x.id}|${r}|${n}" value="${esc(p.obs[`${x.id}|${r}|${n}`])}" aria-label="${esc(t(c))} ${r + 1}"></td>`).join("")}</tr>`).join("")}</table>
      <h3>${T("Precautions", "सावधानियाँ")}</h3>${listOf(x.precautions, "ul")}
      <h3>${T("Viva", "मौखिक प्रश्न")}</h3>${x.viva.map(([q, a]) => `<details><summary>${esc(t(q))}</summary><p>${esc(t(a))}</p></details>`).join("")}
      <label class="check"><input type="checkbox" data-done="${x.id}" ${p.done[x.id] ? "checked" : ""}>${T("Mark as completed", "पूर्ण चिह्नित करें")}</label></details></article>`;
    const mine = (x) => !sid || x.subject === sid;
    return D.practicals.filter(mine).map(card).join("") +
      D.checklists.filter(mine).map((c) => `<article class="card"><span class="tag">${esc(t(subject(c.subject).name))}</span><h2>${esc(t(c.title))}</h2>${c.items.map((it, n) => `<label class="check"><input type="checkbox" data-check="${c.id}|${n}" ${p.checks[`${c.id}|${n}`] ? "checked" : ""}>${esc(t(it))}</label>`).join("")}</article>`).join("");
  }
  function practicals() {
    view.innerHTML = `<h1>${T("Practicals", "प्रायोगिक")}</h1><div class="stack">${practicalCards()}</div>`;
  }

  /* ---------- labs and games (shared host) ---------- */
  function labCards(list) {
    const p = Sync.read();
    return `<div class="grid">${list.map((l) => `<a class="card" href="#/labs/${l.id}"><span class="tag">${esc(t(subject(l.subject).name))}</span><h2>${esc(t(l.title))}</h2><span class="muted">${l.game ? (p.done[l.id] ? "✅ " + T("Completed", "पूरा") : T("Practice game", "अभ्यास खेल")) : p.best[l.id] ? T("Best", "सर्वश्रेष्ठ") + `: ${p.best[l.id].points}/${p.best[l.id].max}` : T("Not tried yet", "अभी नहीं किया")}</span></a>`).join("")}</div>`;
  }
  function labsPage(id) {
    const lab = D.labs.find((l) => l.id === id);
    if (!lab) { view.innerHTML = `<h1>${T("Labs & games", "लैब और खेल")}</h1>${labCards(D.labs)}`; return; }
    view.innerHTML = `<a class="btn" href="#/labs">← ${T("All labs", "सभी लैब")}</a>
      <section class="card stack"><span class="tag">${esc(t(subject(lab.subject).name))}</span><h1>${esc(t(lab.title))}</h1><p class="muted">${esc(t(lab.instructions))}</p>
      <div id="lab"></div><p id="score" class="big" aria-live="polite"></p><button type="button" class="btn block" id="reset">↺ ${T("Reset", "रीसेट")}</button></section>`;
    let cleanup;
    const mount = () => {
      if (cleanup) cleanup();
      setLock(null);
      $("#score").textContent = "";
      const host = document.createElement("div");
      $("#lab").replaceChildren(host);
      const fn = window.AuraLabs.get(lab.type);
      if (!fn) { host.textContent = S("This lab could not load.", "लैब लोड नहीं हुई।"); return; }
      const owner = Sync.uid();
      let finished = false;
      host.addEventListener("click", () => { if (!finished) setLock("lab"); }, true);
      try {
        cleanup = fn(host, lab, {
          t, notify: toast,
          complete(got, max) {
            finished = true;
            setLock(null);
            if (lab.game) { Sync.edit("done", lab.id, true); $("#score").textContent = `${S("Completed", "पूरा")} 🎉`; return; }
            const better = Sync.record(owner, lab.id, "lab", got, max);
            $("#score").textContent = `${S("Score", "अंक")}: ${got}/${max}${better ? " 🎉" : ""}`;
          },
        });
      } catch (e) { host.textContent = S("This lab has an error.", "इस लैब में त्रुटि है।"); }
    };
    $("#reset").onclick = mount;
    onCleanup(() => { if (cleanup) cleanup(); });
    mount();
  }

  /* ---------- leaderboard + notifications ---------- */
  function cloudMessage(e) {
    if (!cloud.configured) return S("Offline demo mode: add the Supabase key in js/config.js.", "ऑफ़लाइन डेमो: js/config.js में Supabase key जोड़ें।");
    const m = (e && e.message) || "";
    if (m === "offline" || /fetch|network/i.test(m) || !navigator.onLine) return S("No internet connection. Try again later.", "इंटरनेट नहीं है। बाद में कोशिश करें।");
    return m || S("Something went wrong.", "कुछ गड़बड़ हुई।");
  }
  async function leaderboard() {
    view.innerHTML = `<h1>🏆 ${T("Leaderboard", "लीडरबोर्ड")}</h1><section class="card" id="lb"><p class="muted">${T("Loading…", "लोड हो रहा है…")}</p></section>`;
    const box = $("#lb");
    const local = () => `<p>${T("This phone", "इस फ़ोन पर")}: <b class="big">${points(Sync.read())}</b></p>`;
    const paint = (rows, warning) => {
      if (!box.isConnected) return;
      const me = rows.find((r) => r.user_id === Sync.uid());
      box.innerHTML = (warning ? `<p class="feedback no">${esc(warning)}</p>` : "") + local() +
        (me ? `<p>${T("Cloud total (quizzes and labs)", "क्लाउड कुल (क्विज़ और लैब)")}: <b>${Number(me.total_points)}</b></p>` : "") +
        `<p class="muted">${T("Waiting to sync", "सिंक बाकी")}: ${Sync.pending(Sync.uid()).length}</p>` +
        (rows.length ? rows.map((r, n) => `<div class="list-item row between ${r.user_id === Sync.uid() ? "me" : ""}"><span>${["🥇", "🥈", "🥉"][n] || n + 1 + "."} ${esc(r.display_name)}</span><b>${Number(r.total_points)}</b></div>`).join("")
          : `<p class="muted">${T("No scores to show yet.", "अभी कोई स्कोर नहीं।")}</p>`);
    };
    if (!cloud.configured || !cloud.user) {
      box.innerHTML = local() + `<p class="muted">${cloud.configured ? T("Log in to see the class leaderboard.", "कक्षा लीडरबोर्ड देखने के लिए लॉग इन करें।") : esc(cloudMessage())}</p>${cloud.configured ? `<a class="btn primary block" href="#/account">${T("Log in", "लॉग इन")}</a>` : ""}`;
      return;
    }
    try {
      await Sync.flush();
      const rows = await cloud.leaderboard();
      store.set("board", rows);
      checkRank(rows);
      paint(rows);
    } catch (e) { paint(store.get("board", []), cloudMessage(e)); }
  }
  function checkRank(rows) {
    const top = rows[0];
    if (!top || store.get("rankTop", "") === top.user_id) return;
    store.set("rankTop", top.user_id);
    const list = store.get("rankAlerts", []);
    list.unshift({ key: `rank1:${top.user_id}:${top.total_points}`, name: top.display_name, points: Number(top.total_points) });
    store.set("rankAlerts", list.slice(0, 5));
    badge();
  }
  function notifications() {
    return store.get("rankAlerts", []).map((r) => ({ key: r.key, title: "🥇 " + S("New #1 on the leaderboard", "लीडरबोर्ड पर नया #1"), body: `${r.name}: ${r.points} ${S("points", "अंक")}` }))
      .concat(store.get("announcements", []).map((a) => ({ key: "ann:" + a.id, title: "📢 " + a.title, body: a.body })))
      .concat(D.updates.map((u) => ({ key: "upd:" + u.id, title: "✨ " + t(u.title), body: t(u.body) })));
  }
  const readKeys = () => store.get("reads." + Sync.uid(), []);
  function badge() {
    const read = new Set(readKeys()), n = notifications().filter((x) => !read.has(x.key)).length, b = $("#badge");
    b.hidden = !n;
    b.textContent = n > 9 ? "9+" : n;
    $("#bellBtn").setAttribute("aria-label", `${S("Notifications", "सूचनाएँ")}: ${n}`);
  }
  function openBell() {
    const read = new Set(readKeys()), list = notifications();
    openModal(S("Notifications", "सूचनाएँ"), list.map((x) => `<div class="list-item ${read.has(x.key) ? "" : "unread"}"><b>${esc(x.title)}</b><br>${esc(x.body)}</div>`).join("") || `<p>${T("Nothing yet.", "अभी कुछ नहीं।")}</p>`);
    const fresh = list.map((x) => x.key).filter((k) => !read.has(k));
    store.set("reads." + Sync.uid(), readKeys().concat(fresh).slice(-200));
    cloud.markRead(fresh).catch(() => {});
    badge();
  }
  let syncing = false;
  async function sync() {
    if (syncing || !cloud.configured || !navigator.onLine) return;
    syncing = true;
    try {
      await cloud.connect();
      if (cloud.user) {
        await Sync.run();
        const [ann, reads, rows] = await Promise.all([cloud.announcements(), cloud.reads(), cloud.leaderboard()]);
        store.set("announcements", ann);
        store.set("board", rows);
        store.set("reads." + Sync.uid(), Array.from(new Set(readKeys().concat(reads))).slice(-200));
        checkRank(rows);
      }
    } catch (e) { /* next time */ } finally { syncing = false; badge(); }
  }

  /* ---------- router ---------- */
  const NAV = [["dashboard", "🏠", "Home", "होम"], ["subjects", "📚", "Subjects", "विषय"], ["labs", "🎮", "Labs", "लैब"], ["papers", "📄", "Papers", "पेपर"], ["leaderboard", "🏆", "Ranks", "रैंक"]];
  Object.assign(routes, { dashboard, practicals, labs: labsPage, papers, leaderboard });
  let shown = "";
  function render(quiet) {
    cleanups.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
    cleanups = [];
    lock = null;
    pendingRender = false;
    closeModal();
    const [name = "dashboard", a, b, c] = location.hash.replace(/^#\/?/, "").split("/");
    const route = routes[name] ? name : "dashboard";
    document.documentElement.lang = lang;
    $("#langBtn").textContent = lang === "en" ? "हिं" : "EN";
    $("#nav").innerHTML = NAV.map(([r, i, en, hi]) => `<a href="#/${r}" ${r === route ? 'aria-current="page"' : ""}><span aria-hidden="true">${i}</span><span>${T(en, hi)}</span></a>`).join("");
    try { routes[route](a, b, c); }
    catch (e) {
      console.error(e);
      view.innerHTML = `<section class="card"><p>${T("This page had a problem.", "इस पेज में समस्या आई।")}</p><a class="btn" href="#/dashboard">${T("Go home", "होम")}</a></section>`;
    }
    shown = location.hash;
    if (quiet !== true) { // animate only on route changes
      view.classList.remove("view-in");
      void view.offsetWidth;
      view.classList.add("view-in");
    }
    badge();
  }

  function back() {
    if (closeModal()) return;
    if (lock) { if (leaveOk()) render(true); return; }
    if (location.hash && !/^#\/(dashboard)?$/.test(location.hash)) {
      if (history.length > 1) history.back(); else location.hash = "#/dashboard";
    } else if (window.Capacitor && window.Capacitor.Plugins.App) window.Capacitor.Plugins.App.exitApp();
  }

  function theme(next) {
    document.documentElement.dataset.theme = next;
    $('meta[name="theme-color"]').content = next === "light" ? "#f3f7f8" : "#0b1220";
    const bars = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SystemBars;
    if (bars) Promise.resolve(bars.setStyle({ style: next === "light" ? "LIGHT" : "DARK" })).catch(() => {});
  }

  function start() {
    view.addEventListener("click", (e) => { const b = e.target.closest("[data-save]"); if (b) toggleSave(b); });
    view.addEventListener("change", (e) => {
      const el = e.target, d = el.dataset;
      const group = d.done ? "done" : d.check ? "checks" : d.obs ? "obs" : null;
      if (!group) return;
      const ok = Sync.edit(group, d.done || d.check || d.obs, group === "obs" ? el.value : el.checked);
      if (d.done) el.closest("article").querySelector("h2").textContent = (el.checked ? "✅ " : "") + t(D.practicals.find((x) => x.id === d.done).title);
      if (!ok) toast(S("Could not save: storage is full or blocked.", "सेव नहीं हुआ: स्टोरेज भरी या बंद है।"));
    });
    $("#langBtn").onclick = () => {
      if (!leaveOk()) return;
      lang = lang === "en" ? "hi" : "en";
      store.set("lang", lang);
      render(true);
    };
    $("#themeBtn").onclick = () => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      store.set("theme", next);
      theme(next);
    };
    $("#bellBtn").onclick = openBell;
    $("#modalClose").onclick = closeModal;
    $("#modal").onclick = (e) => { if (e.target.id === "modal") closeModal(); };
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
    window.addEventListener("hashchange", () => {
      if (location.hash === shown) return;
      if (!leaveOk()) { location.hash = shown; return; }
      render();
      window.scrollTo(0, 0);
    });
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
    setInterval(() => { if (!document.hidden) sync(); }, 5 * 60 * 1000);

    let lastUid = Sync.uid();
    cloud.onAuth(() => {
      if (Sync.uid() === lastUid) return; // a token refresh never interrupts anything
      lastUid = Sync.uid();
      if (/^#\/(account|signup)/.test(location.hash) && !lock) { location.hash = "#/account"; render(true); }
      else refresh();
      sync().then(refresh);
    });
    Sync.onChange(() => { if (/^#\/(dashboard|practicals)?$|\/practicals$/.test(location.hash)) refresh(); });
    theme(document.documentElement.dataset.theme);
    render();
    cloud.connect().then(sync);

    const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (cloud.isNative()) {
      if (App) App.addListener("backButton", back);
      // packaged assets need no service worker; remove one left by an older build
      if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
      if (window.caches) caches.keys().then((ks) => ks.filter((k) => k.startsWith("auraprep-shell-")).forEach((k) => caches.delete(k))).catch(() => {});
    } else if ("serviceWorker" in navigator && location.protocol !== "file:")
      navigator.serviceWorker.register("service-worker.js").catch(() => {});
  }

  window.AuraApp = {
    $, $$, esc, t, S, T, view, subject, routes, render, refresh, toast, openModal, closeModal, onCleanup, cloudMessage,
    quizSetup, resourceItem, markSaved, practicalCards, labCards, shuffle,
    get lang() { return lang; },
    get lock() { return lock; },
  };
  document.addEventListener("DOMContentLoaded", start);
})();
