/* Log in, sign up, Google (web and Android deep link) and CAPTCHA.
   Email verification and password reset are deferred until custom SMTP is set up. */
(function () {
  "use strict";
  const A = window.AuraApp, cloud = window.AuraCloud, cfg = window.AURA_CONFIG || {};
  const { $, $$, T, S, view } = A;

  /* ---------- CAPTCHA (Cloudflare Turnstile), only when a site key is set ---------- */
  let loading = null;
  function turnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (!loading) loading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.onload = () => resolve(window.turnstile);
      s.onerror = () => { s.remove(); loading = null; reject(new Error("offline")); };
      document.head.appendChild(s);
    });
    return loading;
  }

  function form(mode) {
    const signup = mode === "signup";
    view.innerHTML = `<h1>${signup ? T("Create account", "नया खाता") : T("Log in", "लॉग इन")}</h1>
      <form class="card stack" id="auth">
      ${signup ? `<label>${T("Display name (classmates see it)", "नाम (सहपाठी देखेंगे)")}<input name="name" required minlength="2" maxlength="30" autocomplete="nickname"></label>` : ""}
      <label>${T("Email", "ईमेल")}<input type="email" name="email" inputmode="email" required autocomplete="email" autocapitalize="off"></label>
      <label>${T("Password (6+ characters)", "पासवर्ड (6+ अक्षर)")}<input type="password" name="password" minlength="6" required autocomplete="${signup ? "new-password" : "current-password"}"></label>
      <div class="captcha" id="captcha" ${cfg.TURNSTILE_SITE_KEY ? "" : "hidden"}></div>
      <button class="btn primary block">${signup ? T("Create account", "खाता बनाएँ") : T("Log in", "लॉग इन")}</button>
      <button type="button" class="btn block" id="google">${T("Continue with Google", "Google से जारी रखें")}</button>
      <a class="btn block" href="#/account${signup ? "" : "/signup"}">${signup ? T("I already have an account", "मेरा खाता पहले से है") : T("Create a new account", "नया खाता बनाएँ")}</a>
      ${signup ? "" : `<p class="muted">${T("Forgot your password? Use Continue with Google with the same email.", "पासवर्ड भूल गए? उसी ईमेल से Google द्वारा जारी रखें।")}</p>`}
      <p id="msg" aria-live="polite"></p></form>`;
    const el = $("#auth"), msg = (m) => { const p = $("#msg", el); if (p) p.textContent = m; };
    let token, widget = null;
    const drawCaptcha = () => {
      if (!cfg.TURNSTILE_SITE_KEY) return;
      turnstile().then((ts) => {
        const box = $("#captcha", el);
        if (!el.isConnected || widget !== null) return;
        widget = ts.render(box, {
          sitekey: cfg.TURNSTILE_SITE_KEY,
          theme: document.documentElement.dataset.theme === "light" ? "light" : "dark",
          callback: (v) => { token = v; },
          "expired-callback": () => { token = undefined; },
        });
      }).catch(() => msg(S("The human check could not load. Check your internet.", "सत्यापन लोड नहीं हुआ। इंटरनेट जाँचें।")));
    };
    drawCaptcha();
    A.onCleanup(() => { if (widget !== null && window.turnstile) window.turnstile.remove(widget); });
    const busy = (on) => $$("button", el).forEach((b) => { b.disabled = on; });
    el.onsubmit = async (e) => {
      e.preventDefault();
      const f = el.elements, email = f.email.value.trim(), pw = f.password.value;
      if (cfg.TURNSTILE_SITE_KEY && !token) return msg(S("Complete the human check first.", "पहले सत्यापन पूरा करें।"));
      busy(true);
      try {
        if (signup) {
          if (!(await cloud.signUp(email, pw, f.name.value.trim(), token)))
            msg(S("Account could not be opened. Try logging in, or ask your teacher.", "खाता नहीं खुला। लॉग इन करके देखें या शिक्षक से पूछें।"));
        } else await cloud.signIn(email, pw, token);
      } catch (err) { msg(A.cloudMessage(err)); }
      token = undefined;
      if (widget !== null && window.turnstile) window.turnstile.reset(widget); // a token works once
      busy(false);
    };
    $("#google", el).onclick = async () => {
      busy(true);
      try {
        const url = await cloud.signInWithGoogle();
        if (url) {
          const Browser = window.Capacitor.Plugins.Browser;
          if (!Browser) throw new Error(S("App is missing the browser plugin.", "ऐप में ब्राउज़र प्लगइन नहीं है।"));
          await Browser.open({ url });
        }
      } catch (err) { msg(A.cloudMessage(err)); busy(false); }
    };
  }

  /* buttons must work again after the student cancels Google and comes back */
  const unfreeze = () => $$("#auth button").forEach((b) => { b.disabled = false; });
  window.addEventListener("pageshow", unfreeze);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(unfreeze, 800); });

  const handled = new Set();
  async function deepLink(url) {
    if (!url || !url.startsWith("io.github.webxforyou.auraprep://auth/callback")) return;
    const u = new URL(url), code = u.searchParams.get("code");
    const error = u.searchParams.get("error_description") || new URLSearchParams(u.hash.slice(1)).get("error_description");
    const P = window.Capacitor.Plugins;
    if (P.Browser) Promise.resolve(P.Browser.close()).catch(() => {});
    unfreeze();
    if (error) return A.toast(error);
    if (!code || handled.has(code)) return;
    handled.add(code);
    try { await cloud.exchangeCode(code); location.hash = "#/account"; }
    catch (e) {
      if (!cloud.user) A.toast(S("Google sign-in did not finish. Try again.", "Google लॉगिन पूरा नहीं हुआ। फिर कोशिश करें।"));
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const P = window.Capacitor && window.Capacitor.Plugins;
    if (cloud.isNative() && P) {
      if (P.App) {
        P.App.addListener("appUrlOpen", (e) => deepLink(e.url));
        P.App.getLaunchUrl().then((r) => { if (r && !cloud.user) deepLink(r.url); }).catch(() => {});
      }
      if (P.Browser) P.Browser.addListener("browserFinished", unfreeze);
    } else {
      const err = new URLSearchParams(location.search).get("error_description");
      if (err) { A.toast(err); history.replaceState(null, "", location.pathname + location.hash); }
    }
  });

  window.AuraAuth = { form };
})();
