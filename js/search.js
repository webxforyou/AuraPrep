/* Search overlay. Indexes titles and question text only, never options or answers. Off during a mock test. */
(function () {
  "use strict";
  const A = window.AuraApp, D = window.AURA_DATA;
  const { $, esc, t, T, S } = A;
  const norm = (s) => String(s || "").normalize("NFC").toLowerCase();

  function index() {
    const rows = [];
    const add = (label, text, href) => rows.push({ label, text, href });
    D.subjects.forEach((s) => add("📚", s.name, `#/subjects/${s.id}`));
    D.chapters.forEach((c) => add("📖", c.title, `#/subjects/${c.subject}/quiz/${c.id}`));
    D.practicals.forEach((p) => add("🧪", p.title, `#/subjects/${p.subject}/practicals`));
    D.labs.forEach((l) => add("🎮", l.title, `#/labs/${l.id}`));
    D.resources.forEach((r) => add("🔗", r.title, r.subject === "all" ? "#/papers" : `#/subjects/${r.subject}/books`));
    D.questions.forEach((q) => add("❓", q.q, `#/subjects/${q.subject}/quiz${q.chapter ? "/" + q.chapter : ""}`));
    return rows;
  }

  $("#searchBtn").onclick = () => {
    if (A.lock === "mock") return A.toast(S("Search is off during a mock test.", "मॉक टेस्ट के दौरान खोज बंद है।"));
    const rows = index();
    A.openModal(S("Search", "खोजें"), `<input type="search" id="q" enterkeyhint="search" aria-label="${T("Search", "खोजें")}" placeholder="${T("Topic, chapter or question", "विषय, पाठ या प्रश्न")}"><div id="hits"></div>`);
    const input = $("#q"), hits = $("#hits");
    input.oninput = () => {
      const needle = norm(input.value.trim());
      if (needle.length < 2) { hits.textContent = ""; return; }
      const found = rows.filter((r) => norm(r.text.en).includes(needle) || norm(r.text.hi).includes(needle)).slice(0, 25);
      hits.innerHTML = found.map((r) => `<div class="list-item"><a class="btn opt block" href="${esc(r.href)}">${r.label} ${esc(t(r.text))}</a></div>`).join("") || `<p class="muted">${T("Nothing found.", "कुछ नहीं मिला।")}</p>`;
    };
    hits.onclick = (e) => {
      const a = e.target.closest("a");
      if (!a) return;
      A.closeModal();
      if (a.getAttribute("href") === location.hash) A.render(true);
    };
    input.focus();
  };
})();
