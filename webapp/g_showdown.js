/* Renderers for the Arcade Showdown games: everyone plays the same arcade game at once, live scores are shared.
   The arcade harness reports through HUB.arc.showdown (live score ticks and the final score). */
(function () {
  "use strict";
  window.HUB = window.HUB || { UI: {} };
  const HUB = window.HUB, $ = (s, r) => (r || document).querySelector(s), K = () => HUB.kit, esc = (s) => HUB.esc(s);
  const room = () => HUB.S.room;
  const playing = (s) => s.game.players.some((p) => p.uid === s.you);
  const TIPS = {
    runner3d: "Swipe to switch lanes, jump and slide. Highest score wins.",
    fruitslash: "Swipe to slice fruit, dodge bombs. Highest score wins.",
    match3: "Make matches before your moves run out. Highest total wins.",
    skyhop: "Drag to steer, bounce as high as you can. Highest score wins.",
    zigzag: "Tap to turn and stay on the path. Furthest wins.",
    archery: "Aim against the wind, 10 arrows. Highest score wins.",
    colorgate: "Match colours to pass the gates. Most gates wins.",
    foxdash: "Tap to jump, stomp slimes, grab coins, reach the flags. Highest score wins.",
    highway: "Steer with your finger, tap for nitro. Furthest and fastest wins.",
  };

  function start(s) {
    const ui = HUB.S.ui, arc = s.game.arc;
    let last = 0, lastV = -1;
    HUB.send({ t: "begin" });
    ui.running = true;
    HUB.arc.showdown = {
      live(n) { const now = Date.now(); if (n !== lastV && now - last > 900) { last = now; lastV = n; HUB.send({ t: "score", score: n }); } ui.cur = n; },
      done(score) {
        HUB.send({ t: "score", score, final: true });
        ui.running = false; HUB.arc.showdown = null;
        try { HUB.closeOverlay(); } catch (e) { /* ignore */ }
      },
    };
    const g = HUB.arc.games[arc];
    if (g) g(); else { HUB.arc.showdown = null; HUB.toast("Game not available"); }
  }

  function build(s) {
    K().newUI(s.game_type, s, { running: false, cur: 0 });
    K().shell(s, `<div class="gx-box sd"><div class="sd-time" id="sdtime">--</div><div class="sd-board" id="sdboard"></div>
      <button class="btn primary sd-play" id="sdplay">▶ PLAY YOUR RUN</button><div class="sd-note" id="sdnote"></div></div>`);
    $("#sdplay").addEventListener("click", () => {
      const s2 = room(); if (!s2 || !playing(s2) || s2.status !== "playing") return;
      const me = s2.game.players.find((p) => p.uid === s2.you); if (me && me.final) return;
      start(s2);
    });
    const ui = HUB.S.ui; ui.t0 = Date.now(); ui.left = s.game.left; clearInterval(ui.tm);
    ui.tm = setInterval(() => { const el = $("#sdtime"); if (!el) return clearInterval(ui.tm); const l = Math.max(0, ui.left - (Date.now() - ui.t0) / 1000); el.textContent = "⏱ " + Math.floor(l / 60) + ":" + String(Math.floor(l % 60)).padStart(2, "0"); }, 500);
  }

  function apply(s) {
    const ui = HUB.S.ui, g = s.game, me = g.players.find((p) => p.uid === s.you);
    if (ui.first) { ui.first = false; ui.left = g.left; ui.t0 = Date.now(); }
    const max = Math.max(1, ...g.players.map((p) => p.score));
    const sorted = [...g.players].sort((a, b) => b.score - a.score);
    $("#sdboard").innerHTML = sorted.map((p, i) => `<div class="sd-row ${p.uid === s.you ? "me" : ""}"><span class="sd-rk">${i === 0 && p.score > 0 ? "👑" : i + 1}</span>
      <span class="sd-nm">${p.uid === s.you ? "You" : esc(K().nameOf(s, p.uid))}</span>
      <div class="gx-bar big"><i style="width:${Math.round(100 * p.score / max)}%"></i></div>
      <b>${p.score}</b><em>${p.final ? "✔" : p.started ? "▶" : "…"}</em></div>`).join("");
    const btn = $("#sdplay");
    const canPlay = playing(s) && s.status === "playing" && me && !me.final;
    btn.style.display = playing(s) ? "" : "none"; btn.disabled = !canPlay;
    btn.textContent = !me ? "" : me.final ? "✔ Run submitted: " + me.score : me.started ? "▶ Resume / retry your run" : "▶ PLAY YOUR RUN";
    $("#sdnote").textContent = s.status === "finished" ? "" : TIPS[g.arc] + " Only your first finished run counts.";
    K().updateBar(ui, s, (uid) => ({ score: (g.players.find((p) => p.uid === uid) || {}).score + "★" }));
    K().setHint(playing(s) ? "Everyone plays at once, watch the live scores!" : "👀 Watching the showdown");
    if (s.status === "finished") { clearInterval(ui.tm); if (ui.running && $("#xscreen")) { try { HUB.closeOverlay(); } catch (e) { /* ignore */ } } ui.running = false; HUB.arc.showdown = null; }
  }

  ["showrunner", "showslash", "showgems", "showhighway", "showfox", "showsky", "showzig", "showarch", "showcolor"].forEach((k) => { HUB.UI[k] = { build: (s) => { build(s); }, apply }; });
})();
