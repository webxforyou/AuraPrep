/* Progress storage, merge and cloud sync. Rules: local progress is never wiped; the newest edit wins per key;
   a cloud row is only overwritten when its rev is unchanged. */
(function () {
  "use strict";
  const store = window.AuraStore, cloud = window.AuraCloud;
  const GROUPS = ["done", "checks", "obs"];
  const blank = () => ({ best: {}, done: {}, checks: {}, obs: {}, days: [], ts: {} });
  const uid = () => (cloud.user ? cloud.user.id : "guest");
  const read = (owner) => {
    const p = Object.assign(blank(), store.get("progress." + (owner || uid()), {}));
    if (!p.ts) p.ts = {};
    return p;
  };
  const write = (p, owner) => store.set("progress." + (owner || uid()), p);
  const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const dayTime = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).getTime(); };
  const joinDays = (a, b) => Array.from(new Set((a || []).concat(b || []))).sort((x, y) => dayTime(x) - dayTime(y)).slice(-400);
  function touch(p) {
    const k = dayKey(new Date());
    if (!p.days.includes(k)) p.days = joinDays(p.days, [k]);
  }
  /* one student edit */
  function edit(group, key, value) {
    const p = read();
    p[group][key] = value;
    p.ts[group + "|" + key] = Date.now();
    if (value) touch(p);
    const ok = write(p);
    markDirty();
    return ok;
  }

  /* pure: returns a new object. `a` is this phone, `b` is the cloud. */
  function merge(a, b) {
    const out = { best: Object.assign({}, a.best), done: {}, checks: {}, obs: {}, days: joinDays(a.days, b.days), ts: {} };
    const ats = a.ts || {}, bts = b.ts || {};
    GROUPS.forEach((g) => {
      const x = a[g] || {}, y = b[g] || {};
      new Set(Object.keys(x).concat(Object.keys(y))).forEach((k) => {
        const id = g + "|" + k, tx = ats[id] || 0, ty = bts[id] || 0;
        let local;
        if (!(k in y)) local = true;
        else if (!(k in x)) local = false;
        else if (tx !== ty) local = tx > ty;
        else if (g === "obs") local = !String(y[k] || "").trim() && !!String(x[k] || "").trim();
        else local = !!x[k] && !y[k];
        out[g][k] = local ? x[k] : y[k];
        const t = local ? tx : ty;
        if (t) out.ts[id] = t;
      });
    });
    return out;
  }
  /* guest work only fills gaps in the account */
  function fillGaps(p, g) {
    const out = merge(p, blank());
    GROUPS.forEach((group) => {
      Object.keys(g[group] || {}).forEach((k) => {
        const cur = out[group][k];
        if (cur === undefined || cur === false || cur === "") {
          out[group][k] = g[group][k];
          const t = g.ts && g.ts[group + "|" + k];
          if (t) out.ts[group + "|" + k] = t;
        }
      });
    });
    out.days = joinDays(out.days, g.days);
    return out;
  }
  const payload = (p) => ({ v: 1, done: p.done, checks: p.checks, obs: p.obs, days: p.days, ts: p.ts });
  const canon = (v) =>
    v && typeof v === "object"
      ? Array.isArray(v) ? v.map(canon) : Object.keys(v).sort().reduce((o, k) => { o[k] = canon(v[k]); return o; }, {})
      : v;
  const same = (x, y) => JSON.stringify(canon(x)) === JSON.stringify(canon(y));

  /* ---------- best-score retry queue ---------- */
  const current = (itemId) => !itemId.startsWith("quiz:") || itemId.endsWith(":" + window.AURA_DATA.contentVersion);
  function enqueue(row) {
    const q = store.get("queue", []).filter((x) => !(x.userId === row.userId && x.itemId === row.itemId && x.points <= row.points));
    q.push(row);
    store.set("queue", q);
  }
  /* scores from the old question set stay on the phone, off the new leaderboard */
  const pending = (id) => store.get("queue", []).filter((x) => x.userId === id && current(x.itemId));
  let flushing = null;
  function flush() {
    if (flushing) return flushing;
    if (!cloud.user || !cloud.configured || !navigator.onLine) return Promise.resolve();
    const owner = cloud.user.id;
    flushing = (async () => {
      for (const row of pending(owner)) {
        if (!cloud.user || cloud.user.id !== owner) return;
        try {
          await cloud.saveScore(row);
        } catch (e) {
          if (!["23514", "22P02"].includes(e && e.code)) return; // retry later; drop only invalid rows
        }
        store.set("queue", store.get("queue", []).filter((x) => !(x.userId === row.userId && x.itemId === row.itemId && x.points === row.points)));
      }
    })().finally(() => { flushing = null; });
    return flushing;
  }
  /* The score belongs to whoever started the quiz, even if the login changed meanwhile. */
  function record(owner, itemId, itemType, points, max) {
    const p = read(owner), old = p.best[itemId], better = !old || points > old.points;
    if (better) p.best[itemId] = { points, max, type: itemType };
    touch(p);
    write(p, owner);
    if (better && owner !== "guest") {
      enqueue({ userId: owner, itemId, itemType, points, max });
      flush();
    }
    markDirty();
    return better;
  }

  /* ---------- cloud sync (single flight) ---------- */
  let running = null, again = false, timer = null, changed = () => {};
  function run() {
    if (running) { again = true; return running; }
    if (!cloud.configured || !cloud.user || !navigator.onLine) return Promise.resolve(false);
    const owner = cloud.user.id;
    const stillMine = () => cloud.user && cloud.user.id === owner;
    running = (async () => {
      let ok = false;
      for (let attempt = 0; attempt < 3 && !ok; attempt++) {
        const row = await cloud.getProgress(owner);
        if (!stillMine()) return false;
        const remote = Object.assign(blank(), row && row.data);
        const before = read(owner), guest = store.get("progress.guest", null);
        let next = merge(before, remote);
        if (guest) {
          const g = Object.assign(blank(), guest);
          next = fillGaps(next, g);
          Object.keys(g.best).forEach((id) => {
            const b = g.best[id];
            if (next.best[id] && next.best[id].points >= b.points) return;
            next.best[id] = b;
            enqueue({ userId: owner, itemId: id, itemType: b.type, points: b.points, max: b.max });
          });
        }
        if (!write(next, owner)) return false; // storage full: keep guest data
        if (!same(payload(before), payload(next))) changed();
        ok = row && same(payload(remote), payload(next)) ? true : await cloud.putProgress(owner, payload(next), row ? row.rev : null);
        if (ok && guest && stillMine()) {
          // anything done as guest during the upload stays for the next round
          if (same(store.get("progress.guest", null), guest)) store.remove("progress.guest");
        }
      }
      await flush();
      return ok;
    })()
      .catch(() => false)
      .finally(() => {
        running = null;
        if (again) { again = false; markDirty(); }
      });
    return running;
  }
  function markDirty() {
    if (!cloud.user) return;
    clearTimeout(timer);
    timer = setTimeout(run, 2000);
  }

  window.AuraSync = { blank, uid, read, edit, record, flush, run, pending, merge, fillGaps, current, onChange(fn) { changed = fn; } };
})();
