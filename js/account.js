/* Profile page. Email is read-only and no age is collected. Private fields are visible only to their owner. */
(function () {
  "use strict";
  const A = window.AuraApp, cloud = window.AuraCloud, Sync = window.AuraSync, store = window.AuraStore;
  const { $, $$, esc, T, S, view } = A;
  const AVATARS = ["🦊", "🐯", "🦚", "🐘", "🦉", "🐬", "🌻", "🚀"];

  function account(sub) {
    const u = cloud.user;
    if (!cloud.configured) {
      view.innerHTML = `<h1>${T("Account", "खाता")}</h1><section class="card"><p class="feedback ${cloud.secret ? "no" : ""}">${cloud.secret ? T("A secret key is in js/config.js. Remove it now and rotate it in Supabase.", "js/config.js में गुप्त key है। तुरंत हटाएँ और Supabase में बदलें।") : esc(A.cloudMessage())}</p><p>${T("Quizzes, labs and practicals work, and progress stays on this phone.", "क्विज़, लैब और प्रायोगिक चलते हैं; प्रगति इसी फ़ोन में रहती है।")}</p></section>`;
      return;
    }
    if (!u) return window.AuraAuth.form(sub === "signup" ? "signup" : "login");
    if (sub === "security") return password(u);
    const field = (name, label, extra) => `<label>${label}<input name="${name}" ${extra || 'maxlength="80"'}></label>`;
    view.innerHTML = `<h1>${T("My profile", "मेरी प्रोफ़ाइल")}</h1>
      <form class="card stack" id="profile">
      <label>${T("Email (cannot be changed yet)", "ईमेल (अभी बदला नहीं जा सकता)")}<input value="${esc(u.email)}" readonly></label>
      ${field("display_name", T("Display name on leaderboard", "लीडरबोर्ड पर नाम"), 'required maxlength="30"')}
      ${field("full_name", T("Full name (optional)", "पूरा नाम (वैकल्पिक)"))}
      ${field("city", T("City (optional)", "शहर (वैकल्पिक)"))}
      ${field("school", T("School (optional)", "स्कूल (वैकल्पिक)"), 'maxlength="120"')}
      ${field("class", T("Class (optional)", "कक्षा (वैकल्पिक)"), 'maxlength="20"')}
      <fieldset class="avatars"><legend>${T("Avatar (optional)", "अवतार (वैकल्पिक)")}</legend>${AVATARS.map((a, i) => `<label><input type="radio" name="avatar_id" value="${i + 1}"><span>${a}</span></label>`).join("")}</fieldset>
      <button class="btn primary block" disabled>${T("Save profile", "प्रोफ़ाइल सेव करें")}</button><p id="msg" aria-live="polite"></p></form>
      <section class="card stack" style="margin-top:12px"><p>${T("Scores waiting to sync", "सिंक बाकी स्कोर")}: ${Sync.pending(u.id).length}</p>
      <a class="btn block" href="#/account/security">${T("Password", "पासवर्ड")}</a>
      <button type="button" class="btn block" id="logout">${T("Log out", "लॉग आउट")}</button></section>`;
    const form = $("#profile"), msg = (m) => { if (form.isConnected) $("#msg", form).textContent = m; };
    form.oninput = () => { form.dataset.dirty = "1"; };
    cloud.getProfile(u.id).then((p) => {
      if (!form.isConnected) return;
      ["display_name", "full_name", "city", "school", "class"].forEach((k) => { if (!form.elements.namedItem(k).value) form.elements.namedItem(k).value = p[k] || ""; });
      const pick = $(`[name=avatar_id][value="${Number(p.avatar_id)}"]`, form);
      if (pick) pick.checked = true;
      $("button", form).disabled = false; // never save over details that did not load
    }).catch((e) => msg(A.cloudMessage(e)));
    form.onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(form), val = (k) => String(f.get(k) || "").trim() || null;
      const button = $("button", form);
      if (!val("display_name")) return msg(S("Enter a display name.", "नाम लिखें।"));
      button.disabled = true;
      try {
        await cloud.saveProfile(u.id, { display_name: val("display_name"), avatar_id: Number(f.get("avatar_id")) || null, full_name: val("full_name"), city: val("city"), school: val("school"), class: val("class") });
        delete form.dataset.dirty;
        msg(S("Saved.", "सेव हो गया।"));
      } catch (err) { msg(A.cloudMessage(err)); }
      button.disabled = false;
    };
    $("#logout").onclick = async () => {
      const out = $("#logout");
      out.disabled = true;
      const synced = await Sync.run();
      if ((!synced || Sync.pending(u.id).length) &&
        !window.confirm(S("Some progress is not synced yet. It stays on this phone and syncs when you log in again. Log out?", "कुछ प्रगति सिंक नहीं हुई। वह इस फ़ोन में रहेगी और दोबारा लॉग इन पर सिंक होगी। लॉग आउट करें?"))) {
        out.disabled = false;
        return;
      }
      await cloud.signOut();
      ["board", "announcements", "rankAlerts", "rankTop", "last"].forEach(store.remove);
      location.hash = "#/account";
      A.render(true);
    };
  }

  function password(u) {
    const hasPassword = (u.providers || []).includes("email") || !(u.providers || []).length;
    view.innerHTML = `<a class="btn" href="#/account">← ${T("Profile", "प्रोफ़ाइल")}</a>
      <h1>${hasPassword ? T("Change password", "पासवर्ड बदलें") : T("Set a password", "पासवर्ड बनाएँ")}</h1>
      <form class="card stack" id="pw">
      ${hasPassword ? `<label>${T("Current password", "मौजूदा पासवर्ड")}<input type="password" name="current" required autocomplete="current-password"></label>` : ""}
      <label>${T("New password (6+ characters)", "नया पासवर्ड (6+ अक्षर)")}<input type="password" name="next" minlength="6" required autocomplete="new-password"></label>
      <label>${T("Repeat new password", "नया पासवर्ड दोबारा")}<input type="password" name="again" minlength="6" required autocomplete="new-password"></label>
      <button class="btn primary block">${T("Save password", "पासवर्ड सेव करें")}</button><p id="msg" aria-live="polite"></p></form>`;
    const form = $("#pw"), msg = (m) => { if (form.isConnected) $("#msg", form).textContent = m; };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const f = form.elements;
      if (f.next.value !== f.again.value) return msg(S("The new passwords do not match.", "नए पासवर्ड मेल नहीं खाते।"));
      $$("button", form).forEach((b) => { b.disabled = true; });
      try {
        await cloud.changePassword(f.next.value, hasPassword ? f.current.value : undefined);
        form.reset();
        msg(S("Password saved.", "पासवर्ड सेव हुआ।"));
      } catch (err) { msg(A.cloudMessage(err)); }
      $$("button", form).forEach((b) => { b.disabled = false; });
    };
  }

  A.routes.account = account;
  A.routes.signup = () => { location.hash = "#/account/signup"; };
})();
