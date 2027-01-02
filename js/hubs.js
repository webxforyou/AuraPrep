/* Subject hubs: #/subjects/<subject>/<tab>/<strand or chapter>. A tab appears only when it has content. */
(function () {
  "use strict";
  const A = window.AuraApp, D = window.AURA_DATA, store = window.AuraStore;
  const { $, esc, t, T, S, view } = A;

  function list() {
    view.innerHTML = `<h1>${T("Subjects", "विषय")}</h1><div class="grid">${D.subjects.map((s) => {
      const n = D.questions.filter((q) => q.subject === s.id).length;
      return `<a class="card" href="#/subjects/${s.id}"><h2>${s.icon} ${esc(t(s.name))}</h2><span class="muted">${n ? n + " " + T("questions", "प्रश्न") : T("Notes and resources", "नोट्स और संसाधन")}</span></a>`;
    }).join("")}</div>
      <a class="btn primary block" href="#/subjects/all">🎯 ${T("Mixed quiz (all subjects)", "मिश्रित क्विज़ (सभी विषय)")}</a>`;
  }

  /* notes pages are our own files; only their list/heading content is shown */
  async function notes(box, sid) {
    box.innerHTML = `<p class="muted">${T("Loading…", "लोड हो रहा है…")}</p>`;
    try {
      const res = await fetch(`notes/${sid}.html`);
      if (!res.ok) throw new Error("http");
      const doc = new DOMParser().parseFromString(await res.text(), "text/html");
      doc.querySelectorAll("script,style,a,iframe,object,embed,link,meta").forEach((el) => el.remove());
      doc.body.querySelectorAll("*").forEach((el) => Array.from(el.attributes).forEach((a) => { if (a.name !== "lang") el.removeAttribute(a.name); }));
      if (box.isConnected) box.innerHTML = `<div class="notes">${doc.body.innerHTML}</div>`;
    } catch (e) {
      if (box.isConnected) box.textContent = S("Notes could not load.", "नोट्स लोड नहीं हुए।");
    }
  }

  function hub(sid, tab, part) {
    const s = A.subject(sid);
    const back = `<a class="btn" href="#/subjects">← ${T("All subjects", "सभी विषय")}</a>`;
    if (sid === "all") {
      view.innerHTML = `${back}<h1>${T("Mixed quiz", "मिश्रित क्विज़")}</h1><section class="card stack" id="quiz"></section>`;
      return A.quizSetup($("#quiz"), "all");
    }
    if (!s) return list();
    const res = D.resources.filter((r) => r.subject === sid || (r.subject === "all" && r.category !== "paper"));
    const games = D.labs.filter((l) => l.subject === sid);
    const tabs = [
      ["quiz", "Quiz", "क्विज़", D.questions.some((q) => q.subject === sid)],
      ["notes", "Notes", "नोट्स", res.some((r) => r.kind === "note")],
      ["practicals", "Practicals", "प्रायोगिक", D.practicals.concat(D.checklists).some((x) => x.subject === sid)],
      ["games", "Labs & games", "लैब और खेल", games.length > 0],
      ["books", "Books & links", "पुस्तकें और लिंक", res.length > 0],
    ].filter((x) => x[3]);
    const active = tabs.some((x) => x[0] === tab) ? tab : tabs[0][0];
    view.innerHTML = `${back}<h1>${s.icon} ${esc(t(s.name))}</h1>
      <nav class="tabs">${tabs.map(([id, en, hi]) => `<a href="#/subjects/${sid}/${id}" ${id === active ? 'aria-current="page"' : ""}>${T(en, hi)}</a>`).join("")}</nav>
      <div id="tabbody" class="stack"></div>`;
    store.set("last", `#/subjects/${sid}/${active}`);
    const body = $("#tabbody");
    if (active === "quiz") {
      const strands = D.strands.filter((x) => x.subject === sid && D.questions.some((q) => q.strand === x.id));
      const chapters = D.chapters.filter((c) => c.subject === sid && D.questions.some((q) => q.chapter === c.id));
      const strand = strands.find((x) => x.id === part), chapter = chapters.find((c) => c.id === part);
      body.innerHTML = `${strands.length || chapters.length ? `<label>${T("Section", "भाग")}<select id="part"><option value="">${T("Whole subject (counts for points)", "पूरा विषय (अंक मिलते हैं)")}</option>
        ${strands.map((x) => `<option value="${x.id}">${esc(t(x.name))}</option>`).join("")}
        ${chapters.map((c) => `<option value="${c.id}">${c.no}. ${esc(t(c.title))}</option>`).join("")}</select></label>` : ""}<section class="card stack" id="quiz"></section>`;
      const pick = $("#part"), draw = (v) => A.quizSetup($("#quiz"), sid, strands.some((x) => x.id === v) ? { strand: v } : v ? { chapter: v } : null);
      if (pick) {
        pick.value = strand || chapter ? part : "";
        pick.onchange = () => { if (A.lock && !window.confirm(S("Leave this quiz?", "क्विज़ छोड़ें?"))) return; A.render(true); draw($("#part").value = pick.value); };
      }
      draw(pick ? pick.value : "");
    } else if (active === "notes") notes(body, sid);
    else if (active === "practicals") body.innerHTML = A.practicalCards(sid);
    else if (active === "games") body.innerHTML = A.labCards(games);
    else { body.innerHTML = `<section class="card">${res.map(A.resourceItem).join("")}</section>`; A.markSaved(); }
  }

  A.routes.subjects = (sid, tab, part) => (sid ? hub(sid, tab, part) : list());
})();
