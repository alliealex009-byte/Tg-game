/* Extras: floating dock (watchers, emoji reactions, how-to), owner panel screen, arcade menu. */
(function () {
  const HUB = window.HUB;
  const $ = (s) => document.querySelector(s);
  const EMOJI = ["😂", "🔥", "👏", "😮", "😡", "❤️", "👍", "😭", "🎉", "🤯", "💀", "🙏"];
  let dock = null, tray = false;

  let trayTimer = 0, lastReact = 0;
  function setTray(on) {
    tray = !!on;
    const t = $("#xtray"); if (!t) return;
    t.classList.toggle("hidden", !tray);
    clearTimeout(trayTimer);
    if (tray) {
      [...t.children].forEach((b, i) => { b.style.animationDelay = i * 22 + "ms"; });
      trayTimer = setTimeout(() => setTray(false), 6000);     // never leave it covering the game
    }
  }
  function ensureDock() {
    if (dock) return dock;
    dock = document.createElement("div");
    dock.id = "xdock";
    dock.innerHTML = `<button class="xd" id="xd-watch" title="Watching">👁 <b id="xd-n">0</b></button>
      <button class="xd" id="xd-react" title="Reactions">😀</button>
      <button class="xd" id="xd-help" title="How to play">❓</button>
      <div id="xtray" class="hidden">${EMOJI.map((e) => `<button type="button" data-e="${e}">${e}</button>`).join("")}</div>`;
    document.body.appendChild(dock);
    dock.addEventListener("click", (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      const s = HUB.S.room;
      if (b.dataset.e) {
        const now = Date.now();
        if (now - lastReact > 450) { lastReact = now; HUB.send({ t: "react", e: b.dataset.e }); HUB.haptic(); }
        setTray(false);                                         // close right after sending
        return;
      }
      if (b.id === "xd-react") setTray(!tray);
      else if (b.id === "xd-help" && s) showHowto(s.game_type);
      else if (b.id === "xd-watch" && s) {
        const names = (s.watchers || []).map((w) => w.name).join(", ");
        HUB.toast(s.watching ? "👁 Watching: " + names : "Nobody is watching yet");
      }
    });
    // tap anywhere else (the game, the background) closes the tray
    document.addEventListener("pointerdown", (ev) => { if (tray && !ev.target.closest("#xdock")) setTray(false); }, true);
    return dock;
  }

  HUB.afterState = function (s) {
    ensureDock();
    try { HUB.sfx.ambient(s.game_type, s.status === "playing"); } catch (e) { /* ignore */ }
    document.body.classList.add("in-room");
    dock.classList.add("on");
    $("#xd-n").textContent = s.watching || 0;
    $("#xd-watch").classList.toggle("hot", (s.watching || 0) > 0);
    // spectator banner
    let sb = $("#xspec");
    if (s.spectator && s.status !== "lobby") {
      if (!sb) { sb = document.createElement("div"); sb.id = "xspec"; document.body.appendChild(sb); }
      sb.textContent = "👁 You are watching this game";
    } else if (sb) sb.remove();
  };
  HUB.onHome = function () {
    try { HUB.sfx.ambientOff(); } catch (e) { /* ignore */ }
    if (dock) dock.classList.remove("on");
    document.body.classList.remove("in-room");
    const sb = $("#xspec"); if (sb) sb.remove();
    setTray(false);
  };

  HUB.onReact = function (m) {
    const el = document.createElement("div");
    el.className = "xfloat";
    el.innerHTML = `<span class="xe">${m.e}</span><span class="xn">${HUB.esc(String(m.name || "").slice(0, 12))}</span>`;
    el.style.left = 12 + Math.random() * 68 + "%";
    document.body.appendChild(el);
    const sway = (Math.random() * 60 - 30);
    el.animate([
      { transform: "translate(0,0) scale(.4)", opacity: 0 },
      { transform: `translate(${sway / 2}px,-18vh) scale(1.25)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${-sway}px,-45vh) scale(1)`, opacity: 1, offset: 0.7 },
      { transform: `translate(${sway}px,-62vh) scale(.9)`, opacity: 0 },
    ], { duration: 2400, easing: "ease-out" }).finished.then(() => el.remove(), () => el.remove());
    HUB.sfx.pop();
  };

  /* ---------- how to play ---------- */
  function showHowto(key) {
    const cfg = HUB.S.cfg || {}, tips = (cfg.howto || {})[key] || (cfg.arcade_tips && cfg.arcade_tips[key] ? [cfg.arcade_tips[key]] : ["Have fun!"]);
    const g = (cfg.games || {})[key] || {};
    const m = document.createElement("div");
    m.className = "xmodal";
    m.innerHTML = `<div class="xcard"><h3>${g.emoji || "🎮"} ${HUB.esc(g.title || key)} — how to play</h3>
      <ol>${tips.map((t) => `<li>${HUB.esc(t)}</li>`).join("")}</ol><button class="btn primary block">Got it</button></div>`;
    m.addEventListener("click", (e) => { if (e.target === m || e.target.tagName === "BUTTON") m.remove(); });
    document.body.appendChild(m);
  }
  HUB.showHowto = showHowto;

  /* ---------- full screen overlay helper ---------- */
  function overlay(title, html, back) {
    let o = $("#xscreen");
    if (o) o.remove();
    o = document.createElement("div");
    o.id = "xscreen";
    o.innerHTML = `<div class="xhead"><button class="ibtn" id="xback">⬅️</button><b>${title}</b><span></span></div><div class="xbody">${html}</div>`;
    document.body.appendChild(o);
    $("#xback").addEventListener("click", () => { if (back) { if (HUB.stopArcade) HUB.stopArcade(); back(); } else closeOverlay(); });
    if (HUB.tg && HUB.tg.BackButton) { HUB.tg.BackButton.show(); }
    return o;
  }
  function closeOverlay() {
    const o = $("#xscreen"); if (o) o.remove();
    if (HUB.arc) HUB.arc.showdown = null;
    if (HUB.stopArcade) HUB.stopArcade();
    if (HUB.tg && HUB.tg.BackButton && !HUB.S.room) HUB.tg.BackButton.hide();
    if (!HUB.S.room) { try { HUB.refreshHome(); } catch (e) { /* ignore */ } }
  }
  HUB.overlay = overlay; HUB.closeOverlay = closeOverlay;

  /* ---------- owner panel ---------- */
  HUB.openOwner = async function () {
    const o = overlay("👑 Owner panel", '<div class="xcardp" id="ow-stats">Loading…</div>');
    const post = (path, body) => HUB.api(path, { method: "POST", body: body || {} });
    const body = o.querySelector(".xbody");
    async function load() {
      try {
        const st = await post("/api/owner/stats");
        body.innerHTML = `
        <div class="xcardp"><h4>📊 Stats</h4>
          <div class="xgrid"><div><b>${st.users}</b><span>users</span></div><div><b>${st.new_today}</b><span>new today</span></div>
          <div><b>${st.chats}</b><span>groups</span></div><div><b>${st.matches}</b><span>matches</span></div>
          <div><b>${st.live_rooms}</b><span>live rooms</span></div><div><b>${st.online}</b><span>online</span></div>
          <div><b>${st.dm_reachable}</b><span>can be DMed</span></div><div><b>${st.dm_unreachable}</b><span>can't DM</span></div></div>
          <button class="btn live" id="xlive">🟢 See who is online &amp; watch live matches</button><p class="xnote">"Users" = everyone who opened the mini app. Broadcast DMs reach only people who pressed Start in the bot and haven't blocked it.</p></div>
        <div class="xcardp"><h4>📢 Broadcast</h4>
          <textarea id="ow-text" maxlength="3500" rows="4" placeholder="Message (HTML allowed: &lt;b&gt;bold&lt;/b&gt;)"></textarea>
          <div class="xrow"><select id="ow-target"><option value="users">All users (DM · ${st.dm_reachable} reachable)</option><option value="groups">All groups</option><option value="all">Everyone</option></select>
          <button class="btn primary" id="ow-send">Send</button></div></div>
        <div class="xcardp"><h4>👤 Player tools</h4>
          <input id="ow-uid" inputmode="numeric" placeholder="Telegram user id">
          <input id="ow-amt" inputmode="numeric" placeholder="Coins (+/-)">
          <div class="xrow"><button class="btn" data-a="info">Info</button><button class="btn" data-a="coins">Give coins</button>
          <button class="btn" data-a="ban">Ban</button><button class="btn" data-a="unban">Unban</button></div>
          <div id="ow-out" class="xout"></div></div>`;
        $("#xlive").addEventListener("click", () => HUB.openLive(true));
        $("#ow-send").addEventListener("click", async () => {
          const text = $("#ow-text").value.trim(); if (!text) return HUB.toast("Write a message first");
          const tgt = $("#ow-target").value;
          if (!confirm("Send to " + tgt + "?")) return;
          try { const r = await post("/api/owner/broadcast", { text, target: tgt }); HUB.toast("Queued for " + r.queued + " chats"); $("#ow-text").value = ""; } catch (e) { HUB.toast(e.message); }
        });
        body.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", async () => {
          const uid = parseInt($("#ow-uid").value, 10), a = b.dataset.a;
          if (!uid) return HUB.toast("Enter a user id");
          const payload = { uid, action: a };
          if (a === "coins") payload.amount = parseInt($("#ow-amt").value, 10);
          try {
            const r = await post("/api/owner/user", payload);
            $("#ow-out").textContent = `${r.name} (@${r.username}) · 💰${r.coins} · 🎮${r.games} · 🏆${r.wins}${r.banned ? " · 🚫 banned" : ""}`;
          } catch (e) { HUB.toast(e.message); }
        }));
      } catch (e) { body.innerHTML = '<div class="xcardp">' + HUB.esc(e.message) + "</div>"; }
    }
    load();
  };

  /* ---------- arcade menu ---------- */
  const ARCADE = [
    { k: "bricks", e: "🧱", t: "Break Bricks", d: "Classic brick breaker" },
    { k: "tapverse", e: "🪙", t: "TapVerse", d: "Tap to earn, upgrade power" },
    { k: "quickdrop", e: "☄️", t: "QuickDrop", d: "Catch coins, dodge bombs" },
    { k: "gridpop", e: "🔷", t: "GridPop", d: "Pop colour groups" },
    { k: "pocketfarm", e: "🌱", t: "PocketFarm", d: "Idle farm that grows" },
    { k: "byteblock", e: "🟦", t: "ByteBlock", d: "Slide & merge number blocks" },
    { k: "tiledash", e: "⚡", t: "TileDash", d: "Hit the lit tiles fast" },
    { k: "neonslice", e: "🍉", t: "NeonSlice", d: "Slice orbs, avoid bombs" },
    { k: "minttap", e: "🎯", t: "MintTap", d: "Stop the bar in the green zone" },
    { k: "turbocoin", e: "🚀", t: "TurboCoin", d: "10-second turbo tap burst" },
    { k: "sprout", e: "🌳", t: "IdleSprout", d: "A tree that earns while you sleep" },
    { k: "paws", e: "🐾", t: "PixelPaws", d: "Care for a pet, earn treats" },
    { k: "world", e: "🏘️", t: "TinyWorld", d: "Build a tiny town" },
    { k: "realm", e: "🏰", t: "MiniRealm", d: "Send heroes on missions" },
    { k: "snake", e: "🐍", t: "Snake", d: "Swipe to eat apples, grow longer" },
    { k: "flap", e: "🐤", t: "Flappy Wing", d: "Tap to fly through the pipes" },
    { k: "galaxy", e: "🚀", t: "Galaxy Shooter", d: "Drag your ship, blast aliens" },
    { k: "stack", e: "🏗️", t: "Stack Tower", d: "Drop blocks, build high" },
    { k: "roadrush", e: "🏎️", t: "Road Rush", d: "Dodge traffic, grab coins" },
    { k: "mole", e: "🔨", t: "Whack-a-Mole", d: "Whack moles, avoid bombs" },
    { k: "cricketblitz", e: "🏏", t: "Cricket Blitz", d: "Time your shot: hit sixes!" },
    { k: "ponyrush", e: "🐎", t: "Pony Rush", d: "Jump fences, collect coins" },
    { k: "panipuri", e: "🥟", t: "Pani Puri Rush", d: "Serve the right pani fast" },
    { k: "memoflip", e: "🧠", t: "Memo Flip", d: "Match all pairs in 60s" },
    { k: "railrunner", e: "🚆", t: "Rail Runner", d: "Endless 3-lane runner" },
    { k: "bubbleshot", e: "🫧", t: "Bubble Shooter", d: "Aim, match 3, pop them all" },
    { k: "blockdrop", e: "🧩", t: "Block Drop", d: "Falling blocks, clear rows" },
    { k: "hoopshot", e: "🏀", t: "Hoop Shot", d: "Swipe to sink baskets" },
    { k: "siege", e: "🎯", t: "Slingshot Siege", d: "Real physics: fling blobbies, topple the forts" },
    { k: "hillcycle", e: "🚴", t: "Hill Cycle", d: "Cycle over hills & jumps, land flips" },
    { k: "plinko", e: "🔮", t: "Plinko Drop", d: "Drop balls through the pegs, chase the gold slot" },
    { k: "airhockey", e: "🏒", t: "Air Hockey", d: "Beat the CPU: fast puck physics, first to 5" },
    { k: "minigolf", e: "⛳", t: "Mini Golf", d: "5 holes with walls and spinners" },
    { k: "pool", e: "🎱", t: "Pocket Pool", d: "Aim with a guide line, pot balls, chain combos" },
    { k: "pinball", e: "📍", t: "Neon Pinball", d: "Flippers, bumpers and targets" },
    { k: "runner3d", e: "🏃", t: "Neon Runner", d: "3D endless runner, swipe to dodge" },
    { k: "fruitslash", e: "🍉", t: "Fruit Slash", d: "Slice fruit, avoid bombs" },
    { k: "match3", e: "💎", t: "Gem Match", d: "Match-3 levels with stars" },
    { k: "highway", e: "🏎", t: "Highway Racer", d: "3D road, traffic and nitro" },
    { k: "foxdash", e: "🦊", t: "Fox Dash", d: "Run, jump and stomp, platformer levels" },
    { k: "slingsquad", e: "🎯", t: "Sling Squad", d: "Slingshot physics, 12 star levels" },
    { k: "skyhop", e: "🪂", t: "Sky Hopper", d: "Bounce higher, spring and dodge" },
    { k: "zigzag", e: "⚡", t: "Zigzag Dash", d: "Tap to turn, stay on the path" },
    { k: "archery", e: "🏹", t: "Archery Master", d: "Aim, wind, bullseye" },
    { k: "colorgate", e: "🎨", t: "Color Gate", d: "Match colours to pass" },
    { k: "lander", e: "🚀", t: "Lunar Lander", d: "Thrust, tilt and land softly" },
  ];
  const NEWK = new Set(["cricketblitz", "ponyrush", "panipuri", "memoflip", "railrunner", "bubbleshot", "blockdrop", "hoopshot", "siege", "hillcycle", "plinko", "airhockey", "minigolf", "pool", "pinball", "lander", "runner3d", "fruitslash", "match3", "highway", "foxdash", "slingsquad", "skyhop", "zigzag", "archery", "colorgate"]);
  const hue = (k) => { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const tileBg = (k) => `linear-gradient(145deg,hsl(${hue(k)} 75% 52%),hsl(${(hue(k) + 40) % 360} 70% 32%))`;
  HUB.ARCADE_LIST = ARCADE; HUB.ARCADE_NEW = NEWK; HUB.tileBg = tileBg;

  /* ---------------- Live now: online players + matches you can watch ---------------- */
  HUB.openLive = function (owner) {
    const o = overlay("🟢 Live now", `<div class="xnote" id="lvnote">Loading…</div><div id="lvbody"></div>`);
    let alive = true, timer = null; const esc = HUB.esc;
    const duelGames = () => Object.entries(HUB.S.cfg.games || {}).filter(([k, g]) => g.max === 2 && !g.hidden).map(([k, g]) => ({ k, t: g.title, e: g.emoji }));
    const pickGame = (target) => {
      const games = duelGames();
      const sheet = document.createElement("div"); sheet.className = "lvsheet";
      sheet.innerHTML = `<div class="lvbox"><b>Challenge ${esc(target.name)}</b><div class="lvgames">${games.map((g) => `<button data-g="${g.k}">${g.e}<span>${esc(g.t)}</span></button>`).join("")}</div><button class="btn" data-x="1">Cancel</button></div>`;
      o.appendChild(sheet);
      sheet.addEventListener("click", async (e) => {
        if (e.target.closest("[data-x]") || e.target === sheet) return sheet.remove();
        const b = e.target.closest("[data-g]"); if (!b) return;
        try {
          const r = await HUB.api("/api/challenge", { method: "POST", body: { uid: target.uid, game: b.dataset.g } });
          HUB.toast(r.dm ? "Invite sent! Waiting for them…" : "Room ready. They can't be DMed - share the link");
          alive = false; clearInterval(timer); closeOverlay(); HUB.joinRoom(r.code);
        } catch (err) { HUB.toast(err.message); }
      });
    };
    let data = { online: [], matches: [] };
    const draw = () => {
      if (!alive || !$("#lvbody")) return;
      $("#lvnote").textContent = `${data.online_total + 1} online now · ${data.matches.length} live room${data.matches.length === 1 ? "" : "s"}`;
      $("#lvbody").innerHTML = `
        <h4 class="lvh">🎥 Live matches</h4>
        ${data.matches.length ? data.matches.map((m) => `<div class="lvrow"><span class="lvem">${m.emoji}</span><div class="lvt"><b>${esc(m.title)}</b><small>${m.players.map(esc).join(" vs ")} ${m.bet ? "· 🪙" + m.bet : ""}${m.watching ? " · 👁 " + m.watching : ""}</small></div><button class="btn ${m.status === "playing" ? "gold" : ""}" data-w="${m.code}">${m.status === "playing" ? "👁 Watch" : "Join"}</button></div>`).join("") : '<p class="xnote">No live matches right now. Start one from Home!</p>'}
        <h4 class="lvh">🟢 Online players</h4>
        ${data.online.length ? data.online.map((p, i) => `<div class="lvrow"><span class="lvav">${HUB.avatarInner ? HUB.avatarInner({ name: p.name, photo: p.photo }) : esc(p.name[0])}</span><div class="lvt"><b>${esc(p.name)}${p.uid && owner ? ` <small>#${p.uid}</small>` : ""}</b><small>${p.act ? p.act.emoji + " " + esc(p.act.title) + (p.act.status === "playing" ? " · playing" : " · in lobby") : "Browsing"}</small></div>${p.act ? `<button class="btn" data-w="${p.act.room}">${p.act.status === "playing" ? "👁" : "Join"}</button>` : ""}<button class="btn gold" data-c="${i}">⚔️</button>${owner ? `<button class="btn" data-coin="${p.uid}">🪙</button>` : ""}</div>`).join("") : '<p class="xnote">Nobody else is online right now. Invite friends from the home screen!</p>'}`;
    };
    const load = async () => { try { data = await HUB.api("/api/live", { method: "POST", body: {} }); draw(); } catch (e) { $("#lvnote") && ($("#lvnote").textContent = e.message); } };
    o.addEventListener("click", async (e) => {
      const w = e.target.closest("[data-w]"); if (w) { alive = false; clearInterval(timer); closeOverlay(); return HUB.joinRoom(w.dataset.w); }
      const c = e.target.closest("[data-c]"); if (c) { const p = data.online[+c.dataset.c]; if (!p.uid) { return HUB.toast("Open their profile from a room to challenge them"); } return pickGame(p); }
      const k = e.target.closest("[data-coin]"); if (k) { const amt = prompt("Give how many coins?", "100"); if (amt) { try { await HUB.api("/api/owner/user", { method: "POST", body: { uid: +k.dataset.coin, action: "coins", amount: parseInt(amt, 10) } }); HUB.toast("Coins sent"); } catch (err) { HUB.toast(err.message); } } }
    });
    load(); timer = setInterval(() => { if (!$("#lvbody")) { clearInterval(timer); alive = false; } else load(); }, 8000);
  };

  HUB.openArcade = function () {
    const ord = [...ARCADE].sort((a, b) => (NEWK.has(b.k) ? 1 : 0) - (NEWK.has(a.k) ? 1 : 0));
    const o = overlay("🕹 Arcade", `<p class="xnote">${ARCADE.length} solo games that pay coins (daily cap applies). Anti-cheat runs on the server. In a group your scores also count on the group board.</p>
      <div class="agrid">${ord.map((a) => `<button class="atile" data-k="${a.k}" style="background:${tileBg(a.k)}">${NEWK.has(a.k) ? '<em class="anew">NEW</em>' : ""}<span class="aem">${a.e}</span><b>${a.t}</b><small>${a.d}</small></button>`).join("")}</div>`);
    o.querySelectorAll(".atile").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.k;
      if (HUB.arcadeGames && HUB.arcadeGames[k]) HUB.arcadeGames[k]();
      else HUB.toast("Reload the app to play");
    }));
  };
})();
