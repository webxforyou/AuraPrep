/* Safe storage + Supabase wrapper. Every storage and network call fails soft. */
(function () {
  const store = {
    get(key, fallback) {
      try {
        const v = JSON.parse(localStorage.getItem("ap." + key));
        if (v === null) return fallback;
        // ignore corrupted values of the wrong shape
        if (
          fallback !== null &&
          (typeof v !== typeof fallback ||
            Array.isArray(v) !== Array.isArray(fallback))
        )
          return fallback;
        return v;
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem("ap." + key, JSON.stringify(value));
        return true;
      } catch (e) {
        return false;
      }
    },
    remove(key) {
      try {
        localStorage.removeItem("ap." + key);
      } catch (e) {
        /* ignore */
      }
    },
  };

  const cfg = window.AURA_CONFIG || {};
  const key = cfg.SUPABASE_ANON_KEY || "";
  let secret = /^sb_secret_/.test(key);
  try {
    secret =
      secret ||
      JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")))
        .role === "service_role";
  } catch (e) {
    /* not a JWT */
  }
  const configured = !!(cfg.SUPABASE_URL && key) && !secret;
  const baseUrl = () => location.origin + location.pathname;
  const isNativeApp = () =>
    !!(
      window.Capacitor &&
      typeof window.Capacitor.isNativePlatform === "function" &&
      window.Capacitor.isNativePlatform()
    );
  const authRedirectUrl = (suffix) =>
    isNativeApp()
      ? "io.github.webxforyou.auraprep://auth/callback"
      : baseUrl() + (suffix || "");
  let client = null,
    loading = null,
    onAuth = () => {};
  let user = configured ? store.get("lastUser", null) : null; // keeps students logged in while offline

  function loadSdk() {
    if (window.supabase) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = cfg.SUPABASE_SDK;
      s.onload = resolve;
      s.onerror = () => {
        s.remove();
        reject(new Error("offline"));
      };
      document.head.appendChild(s);
    });
  }
  function setUser(session) {
    const u = session && session.user;
    user = u
      ? {
          id: u.id,
          email: u.email,
          providers: (u.identities || []).map((i) => i.provider).concat((u.app_metadata && u.app_metadata.providers) || []),
          name:
            (u.user_metadata &&
              (u.user_metadata.display_name ||
                u.user_metadata.full_name ||
                u.user_metadata.name)) ||
            "Student",
        }
      : null;
    if (user) store.set("lastUser", user);
    else store.remove("lastUser");
  }
  function connect() {
    if (!configured) return Promise.resolve(null);
    if (client) return Promise.resolve(client);
    if (!loading)
      loading = loadSdk()
        .then(() => {
          client = window.supabase.createClient(cfg.SUPABASE_URL, key, {
            auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true,
              flowType: "pkce",
            },
          });
          client.auth.onAuthStateChange((event, session) => {
            // no session at startup can just mean "offline": keep the cached identity then
            if (
              session ||
              event === "SIGNED_OUT" ||
              (event === "INITIAL_SESSION" && navigator.onLine)
            )
              setUser(session);
            setTimeout(() => onAuth(event), 0); // never call Supabase inside this callback
          });
          return client;
        })
        .catch(() => {
          loading = null;
          return null;
        });
    return loading;
  }
  async function need() {
    const c = await connect();
    if (!c) throw new Error(configured ? "offline" : "demo");
    return c;
  }
  const unwrap = (res) => {
    if (res.error) throw res.error;
    return res.data;
  };

  window.AuraStore = store;
  window.AuraCloud = {
    configured,
    secret,
    isNative: isNativeApp,
    connect,
    get user() {
      return user;
    },
    onAuth(fn) {
      onAuth = fn;
    },
    async signUp(email, password, name, captchaToken) {
      const c = await need();
      return !!unwrap(
        await c.auth.signUp({ email, password, options: { data: { display_name: name }, captchaToken, emailRedirectTo: authRedirectUrl() } }),
      ).session;
    },
    async signIn(email, password, captchaToken) {
      unwrap(await (await need()).auth.signInWithPassword({ email, password, options: { captchaToken } }));
    },
    /* In the Android app the OAuth page opens in the system browser tab; js/auth.js catches the deep link. */
    async signInWithGoogle() {
      const c = await need(), native = isNativeApp();
      const data = unwrap(
        await c.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: authRedirectUrl(), skipBrowserRedirect: native },
        }),
      );
      return native ? data.url : null;
    },
    async exchangeCode(code) {
      unwrap(await (await need()).auth.exchangeCodeForSession(code));
    },
    async signOut() {
      const c = await connect();
      if (c) {
        try {
          await c.auth.signOut({ scope: "local" });
        } catch (e) {
          /* clear locally anyway */
        }
      }
      setUser(null);
    },
    async changePassword(password, currentPassword) {
      const attrs = { password };
      if (currentPassword) attrs.current_password = currentPassword;
      unwrap(await (await need()).auth.updateUser(attrs));
    },
    async getProfile(id) {
      const c = await need();
      const pub = unwrap(await c.from("profiles").select("display_name,avatar_id").eq("id", id).maybeSingle());
      const priv = unwrap(await c.from("profile_private").select("full_name,class,school,city").eq("user_id", id).maybeSingle());
      return Object.assign({}, priv, pub);
    },
    async saveProfile(id, p) {
      const c = await need();
      unwrap(await c.from("profiles").update({ display_name: p.display_name, avatar_id: p.avatar_id }).eq("id", id));
      unwrap(await c.from("profile_private").upsert(
        { user_id: id, full_name: p.full_name, class: p.class, school: p.school, city: p.city },
        { onConflict: "user_id" },
      ));
    },
    async getProgress(id) {
      return unwrap(await (await need()).from("user_progress").select("data,rev").eq("user_id", id).maybeSingle());
    },
    /* rev === null inserts the first row. Returns false when another device wrote first. */
    async putProgress(id, data, rev) {
      const c = await need();
      if (rev === null) {
        const res = await c.from("user_progress").insert({ user_id: id, data });
        if (res.error && res.error.code === "23505") return false;
        unwrap(res);
        return true;
      }
      return unwrap(await c.from("user_progress").update({ data }).eq("user_id", id).eq("rev", rev).select("rev")).length === 1;
    },
    async saveScore(r) {
      // a database trigger ignores scores that are not better
      unwrap(
        await (await need()).from("quiz_scores").upsert(
          {
            user_id: r.userId,
            item_id: r.itemId,
            item_type: r.itemType,
            points: r.points,
            max_points: r.max,
          },
          { onConflict: "user_id,item_id" },
        ),
      );
    },
    async leaderboard() {
      return unwrap(
        await (await need())
          .from("leaderboard")
          .select("*")
          .order("total_points", { ascending: false })
          .order("last_scored", { ascending: true })
          .limit(50),
      );
    },
    async announcements() {
      return unwrap(
        await (await need())
          .from("announcements")
          .select("id,title,body")
          .order("created_at", { ascending: false })
          .limit(20),
      );
    },
    async reads() {
      return unwrap(
        await (await need()).from("activity_reads").select("activity_key"),
      ).map((r) => r.activity_key);
    },
    async markRead(keys) {
      if (!user || !keys.length) return;
      unwrap(
        await (await need()).from("activity_reads").upsert(
          keys.map((k) => ({ user_id: user.id, activity_key: k })),
          { onConflict: "user_id,activity_key", ignoreDuplicates: true },
        ),
      );
    },
  };
})();
