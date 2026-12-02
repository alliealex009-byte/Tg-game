/* Level / XP bar, daily missions and weekly ranking on the home screen. */
(function () {
  const HUB = window.HUB, esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  async function post(path, body) {
    const r = await HUB.api(path, { method: "POST", body: body || {} });
    return r;
  }
  function paint(st) {
    const box = document.getElementById("progCard");
    if (!box) return;
    const pct = Math.max(2, Math.min(100, Math.round((100 * st.into) / st.need)));
    const medals = ["🥇", "🥈", "🥉"];
    box.innerHTML = `
      <div class="lvRow"><div class="lvBadge">${st.level}</div>
        <div class="lvInfo"><div class="lvT"><b>${esc(st.rank)}</b><span>${st.into} / ${st.need} XP</span></div>
        <div class="lvBar"><i style="width:${pct}%"></i></div></div></div>
      <h3 class="msH">🎯 Daily missions</h3>
      ${st.missions.map((m) => `<div class="ms ${m.claimed ? "cl" : m.done ? "dn" : ""}">
        <div class="msL"><div class="msT">${esc(m.title)}</div>
        <div class="msB"><i style="width:${Math.round((100 * m.prog) / m.goal)}%"></i></div>
        <div class="msS">${m.prog}/${m.goal} · 💰${m.coins} · ⭐${m.xp} XP</div></div>
        <button class="msBtn" data-mid="${m.id}" ${m.done && !m.claimed ? "" : "disabled"}>${m.claimed ? "✓" : m.done ? "Claim" : "…"}</button></div>`).join("")}
      ${st.week.length ? `<h3 class="msH">🏆 This week's XP</h3><ol class="wk">${st.week.map((r, i) => `<li><span>${medals[i] || i + 1}</span><b>${esc(r.name)}</b><em>${r.xp} XP</em></li>`).join("")}</ol>` : ""}`;
    box.querySelectorAll(".msBtn:not([disabled])").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        const r = await post("/api/missions/claim", { id: b.dataset.mid });
        if (HUB.S && HUB.S.me) { HUB.S.me.coins = r.balance; const c = document.getElementById("coins"); if (c) c.textContent = "💰 " + r.balance; }
        try { HUB.sfx && HUB.sfx("win"); } catch (e) {}
        paint(r);
      } catch (e) { b.disabled = false; }
    }));
  }
  HUB.loadProgress = async function () {
    try { paint(await post("/api/missions")); } catch (e) {}
  };
})();
