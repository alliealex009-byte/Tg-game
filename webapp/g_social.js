/* Renderers for the social / party batch: Chain Reaction, Name Place Animal Thing, Odd One Out, Word Imposter, Truth or Dare Spin. */
(function () {
  "use strict";
  window.HUB = window.HUB || { UI: {} };
  const HUB = window.HUB, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const K = () => HUB.kit, esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const room = () => HUB.S.room;
  const playing = (s) => s.game.players.some((p) => p.uid === s.you);
  const sfx = (n) => { try { HUB.sfx[n](); } catch (e) { /* ignore */ } };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const nm = (s, u) => (u === s.you ? "You" : K().nameOf(s, u));
  const toast = (t) => { try { HUB.toast(t); } catch (e) { /* ignore */ } };
  const PC = ["#ea4335", "#4285f4", "#34a853", "#fbbc05"];

  /* =============================== CHAIN REACTION =============================== */
  function buildCR(s) {
    const g = s.game;
    K().newUI("chainreaction", s, { lastSeq: 0, anim: false, board: g.board.map((c) => c.slice()) });
    let cells = "";
    for (let i = 0; i < g.cols * g.rows; i++) cells += `<button class="cr2-c" data-i="${i}"><span class="cr2-orbs"></span></button>`;
    K().shell(s, `<div class="gx-box"><div class="cr2-grid" id="cr2" style="--cols:${g.cols}">${cells}</div></div>`);
    $("#cr2").onclick = (e) => {
      const b = e.target.closest(".cr2-c"), s2 = room(), ui = HUB.S.ui;
      if (!b || ui.anim || !playing(s2) || s2.status !== "playing" || s2.game.turn !== s2.you) return;
      HUB.send({ t: "place", cell: +b.dataset.i }); HUB.haptic("light"); sfx("pop");
    };
  }
  function drawCR(s, board, burst) {
    const g = s.game, cells = $$("#cr2 .cr2-c"), my = g.players.find((p) => p.uid === s.you), mine = my ? my.colour : -2;
    const myTurn = s.status === "playing" && g.turn === s.you;
    cells.forEach((el, i) => {
      const [o, n] = board[i], col = o >= 0 ? PC[o % 4] : "transparent";
      el.style.setProperty("--oc", col);
      el.classList.toggle("crit", o >= 0 && n >= g.cap[i] - 1);
      el.classList.toggle("ok", myTurn && (o === -1 || o === mine));
      el.classList.toggle("boom", !!(burst && burst.includes(i)));
      const orbs = el.firstChild;
      const k = `${o}|${n}`;
      if (orbs.dataset.k !== k) { orbs.dataset.k = k; orbs.className = "cr2-orbs n" + Math.min(n, 4); orbs.innerHTML = Array.from({ length: n }, () => "<i></i>").join(""); }
    });
  }
  async function applyCR(s) {
    const ui = HUB.S.ui, g = s.game, lm = g.last_move;
    if (ui.first) { ui.first = false; if (lm) ui.lastSeq = lm.seq; drawCR(s, g.board, null); }
    else if (lm && lm.seq > ui.lastSeq) {
      ui.lastSeq = lm.seq; ui.anim = true;
      const b = ui.board.map((c) => c.slice()), ci = g.players.find((p) => p.uid === lm.uid).colour;
      b[lm.cell] = [ci, b[lm.cell][1] + 1]; drawCR(s, b, null); sfx("place");
      for (const w of lm.waves) { drawCR(s, w.board.map((c, i) => (w.burst.includes(i) ? b[i] : c)), w.burst); sfx("hit"); HUB.haptic("light"); await sleep(170); drawCR(s, w.board, null); await sleep(150); }
      ui.anim = false;
    }
    ui.board = g.board.map((c) => c.slice());
    drawCR(s, g.board, null);
    const grid = $("#cr2"); if (grid) { const cur = g.players.find((p) => p.uid === g.turn); grid.style.setProperty("--turn", cur ? PC[cur.colour % 4] : "#888"); }
    K().turnFx(ui, s);
    K().updateBar(ui, s, (uid) => { const p = g.players.find((x) => x.uid === uid); return { score: p.alive ? p.orbs + " ●" : "💀", sub: ["🔴", "🔵", "🟢", "🟡"][p.colour % 4] + (uid === s.you ? " You" : "") }; });
    K().setHint(playing(s) ? (g.turn === s.you ? "Your turn — tap an empty or your own cell" : "Waiting for " + nm(s, g.turn) + "…") : "👀 Watching");
  }

  /* =============================== NAME PLACE ANIMAL THING =============================== */
  function buildNpat(s) {
    K().newUI("npat", s, { lastSeq: 0, round: 0, submitted: false, timer: null });
    const cats = s.game.cats;
    K().shell(s, `<div class="gx-box"><div class="cc-round" id="npr"></div><div class="np-letter" id="npl">?</div>
      <form class="np-form" id="npf" autocomplete="off">${cats.map(([c, l]) => `<label><span>${l}</span><input data-c="${c}" maxlength="24" autocapitalize="words" autocorrect="off" spellcheck="false"></label>`).join("")}
      <button class="gp-btn" id="npgo" type="submit">✋ STOP — submit answers</button></form>
      <div class="cr-board" id="npboard"></div><div class="np-res" id="npres"></div></div>`);
    const answers = () => { const a = {}; $$("#npf input").forEach((i) => { a[i.dataset.c] = i.value; }); return a; };
    const sendDraft = () => { const ui = HUB.S.ui, s2 = room(); if (!playing(s2) || ui.submitted) return; HUB.send({ t: "draft", answers: answers() }); };
    $("#npf").addEventListener("input", () => { const ui = HUB.S.ui; clearTimeout(ui.timer); ui.timer = setTimeout(sendDraft, 700); });
    $("#npf").addEventListener("focusout", sendDraft);
    $("#npf").onsubmit = (e) => {
      e.preventDefault(); const ui = HUB.S.ui, s2 = room(); if (!playing(s2) || ui.submitted) return;
      ui.submitted = true; HUB.send({ t: "submit", answers: answers() }); HUB.haptic("medium"); sfx("pop");
      $$("#npf input").forEach((i) => { i.disabled = true; }); $("#npgo").disabled = true; $("#npgo").textContent = "✅ Submitted";
    };
  }
  function applyNpat(s) {
    const ui = HUB.S.ui, g = s.game, lr = g.last_round, me = g.players.find((p) => p.uid === s.you);
    if (ui.round !== g.round) {
      ui.round = g.round; ui.submitted = false;
      $$("#npf input").forEach((i) => { i.value = ""; i.disabled = !playing(s); });
      const b = $("#npgo"); b.disabled = !playing(s); b.textContent = "✋ STOP — submit answers";
      if (playing(s) && s.status === "playing") { const f = $("#npf input"); f && f.focus(); }
    }
    if (me && me.done && !ui.submitted) { ui.submitted = true; $$("#npf input").forEach((i) => { i.disabled = true; }); $("#npgo").disabled = true; $("#npgo").textContent = "✅ Submitted"; }
    $("#npr").textContent = `Round ${g.round}/${g.rounds}`; $("#npl").textContent = g.letter;
    $("#npf").classList.toggle("hidden", !playing(s) || s.status !== "playing");
    $("#npboard").innerHTML = g.players.map((p) => `<div class="cr-row ${p.uid === s.you ? "me" : ""}"><span>${esc(nm(s, p.uid))}${p.done ? " ✔" : ""}</span><div class="gx-bar big"><i style="width:${Math.min(100, p.score / 2)}%"></i></div><b>${p.score}</b></div>`).join("");
    if (ui.first) { ui.first = false; if (lr) ui.lastSeq = lr.seq; }
    else if (lr && lr.seq > ui.lastSeq) { ui.lastSeq = lr.seq; const mine = lr.rows.find((r) => r.uid === s.you); sfx(mine && mine.pts > 0 ? "win" : "place"); toast(`Round ${lr.round} (${lr.letter}): you scored ${mine ? mine.pts : 0}`); }
    if (lr) {
      const labels = Object.fromEntries(g.cats);
      $("#npres").innerHTML = `<div class="np-rt">Round ${lr.round} · letter <b>${esc(lr.letter)}</b></div>` + lr.rows.map((r) => `<div class="np-row ${r.uid === s.you ? "me" : ""}"><div class="np-h"><span>${esc(nm(s, r.uid))}</span><b>+${r.pts}</b></div><div class="np-c">${Object.keys(labels).map((c) => { const x = r.cats[c]; return `<em class="${x.ok ? (x.dup ? "dup" : "uni") : "bad"}">${esc(x.a || "—")}<i>${x.p}</i></em>`; }).join("")}</div></div>`).join("");
    }
    K().updateBar(ui, s, (uid) => ({ score: (g.players.find((p) => p.uid === uid) || {}).score + "★" }));
    K().setHint(playing(s) ? "Unique answer = 10 pts · same as someone else = 5 · must start with the letter" : "👀 Watching");
  }

  /* =============================== ODD ONE OUT =============================== */
  function buildOdd(s) {
    K().newUI("oddone", s, { lastSeq: 0, round: 0, locked: false });
    K().shell(s, `<div class="gx-box"><div class="cc-round" id="odr"></div><div class="gx-msg" id="odm">Find the different one — fastest wins!</div><div class="od-grid" id="odg"></div><div class="cr-board" id="odboard"></div></div>`);
    $("#odg").onclick = (e) => {
      const b = e.target.closest(".od-c"), s2 = room(), ui = HUB.S.ui;
      if (!b || ui.locked || !playing(s2) || s2.status !== "playing") return;
      ui.locked = true; b.classList.add("pick"); HUB.send({ t: "tap", cell: +b.dataset.i }); HUB.haptic("medium"); sfx("pop");
    };
  }
  function applyOdd(s) {
    const ui = HUB.S.ui, g = s.game, lr = g.last_round, me = g.players.find((p) => p.uid === s.you);
    const key = g.round + "|" + g.grid.join("");
    const grid = $("#odg");
    if (grid.dataset.k !== key) {
      grid.dataset.k = key; ui.locked = false;
      grid.style.setProperty("--n", g.size);
      grid.innerHTML = g.grid.map((e, i) => `<button class="od-c" data-i="${i}">${e}</button>`).join("");
      if (!ui.first) { $("#odm").textContent = "Find the different one — fastest wins!"; }
    }
    if (me && (me.got || me.out)) { ui.locked = true; $("#odm").textContent = me.got ? "✅ Found it! Waiting for the others…" : "❌ Wrong — you're out this round"; }
    grid.classList.toggle("dim", !playing(s) || (me && (me.got || me.out)));
    $("#odr").textContent = `Round ${g.round}/${g.rounds}`;
    $("#odboard").innerHTML = g.players.map((p) => `<div class="cr-row ${p.uid === s.you ? "me" : ""}"><span>${esc(nm(s, p.uid))}${p.got ? " ✅" : p.out ? " ❌" : ""}</span><div class="gx-bar big"><i style="width:${Math.min(100, p.score * 100 / 25)}%"></i></div><b>${p.score}</b></div>`).join("");
    if (ui.first) { ui.first = false; if (lr) ui.lastSeq = lr.seq; }
    else if (lr && lr.seq > ui.lastSeq) {
      ui.lastSeq = lr.seq; const w = lr.order[0];
      toast(w == null ? "Nobody found it" : `${nm(s, w)} found it first! +${lr.pts[w]}`); sfx(w === s.you ? "win" : "place");
    }
    K().updateBar(ui, s, (uid) => ({ score: (g.players.find((p) => p.uid === uid) || {}).score + "★" }));
    K().setHint(playing(s) ? "Tap the emoji that doesn't match · wrong tap = out for the round" : "👀 Watching");
  }

  /* =============================== WORD IMPOSTER =============================== */
  function buildImp(s) {
    K().newUI("imposter", s, { lastSeq: 0, phaseKey: "" });
    K().shell(s, `<div class="gx-box"><div class="cc-round" id="imr"></div><div class="im-role" id="imrole"></div>
      <div class="im-clues" id="imclues"></div><div class="gx-msg" id="immsg"></div><div class="im-vote" id="imvote"></div>
      <form class="wd-in" id="imform" autocomplete="off"><input id="iminp" maxlength="20" autocapitalize="none" autocorrect="off" spellcheck="false"><button>Send</button></form><div class="np-res" id="imres"></div></div>`);
    $("#imform").onsubmit = (e) => {
      e.preventDefault(); const s2 = room(), g = s2.game, v = $("#iminp").value.trim(); if (!v || !playing(s2)) return;
      if (g.phase === "clue" && g.turn === s2.you) HUB.send({ t: "clue", text: v });
      else if (g.phase === "guess" && g.turn === s2.you) HUB.send({ t: "guess", text: v });
      else return;
      $("#iminp").value = ""; sfx("pop");
    };
    $("#imvote").onclick = (e) => { const b = e.target.closest("button"), s2 = room(); if (!b || b.disabled || !playing(s2)) return; HUB.send({ t: "vote", target: +b.dataset.u }); HUB.haptic("medium"); sfx("pop"); };
  }
  function applyImp(s) {
    const ui = HUB.S.ui, g = s.game, lr = g.last_round, me = g.me, my = playing(s) && s.status === "playing";
    $("#imr").textContent = `Round ${g.round}/${g.rounds} · ${g.phase === "clue" ? "💬 Clues" : g.phase === "vote" ? "🗳 Vote" : g.phase === "guess" ? "🎯 Last chance" : "🏁"} · ${g.category}`;
    $("#imrole").innerHTML = !me ? "" : me.role === "imposter"
      ? `<div class="im-card bad"><b>🕵️ You are the IMPOSTER</b><span>You don't know the word — only the category: <u>${esc(g.category)}</u>. Blend in!</span></div>`
      : `<div class="im-card"><b>🤫 The secret word</b><span class="im-word">${esc(me.word)}</span><small>Give a clue that proves you know it — without making it too easy for the imposter.</small></div>`;
    $("#imclues").innerHTML = g.clues.map((c) => `<div class="im-b ${c.uid === s.you ? "me" : ""}"><span>${esc(nm(s, c.uid))}</span><b>${esc(c.text)}</b></div>`).join("") +
      (g.phase === "clue" ? `<div class="im-b wait"><span>${esc(nm(s, g.turn))}</span><b>…</b></div>` : "");
    const myTurn = my && g.turn === s.you;
    const showInput = (g.phase === "clue" && myTurn) || (g.phase === "guess" && myTurn);
    $("#imform").classList.toggle("hidden", !showInput); $("#iminp").placeholder = g.phase === "guess" ? "Guess the secret word…" : "One-word clue…";
    if (showInput && ui.phaseKey !== g.phase + g.clues.length) $("#iminp").focus();
    ui.phaseKey = g.phase + g.clues.length;
    const meP = g.players.find((p) => p.uid === s.you), voted = meP && meP.voted;
    $("#imvote").innerHTML = g.phase === "vote" ? g.players.filter((p) => p.uid !== s.you).map((p) => `<button ${!my || voted ? "disabled" : ""} data-u="${p.uid}">${esc(nm(s, p.uid))}${p.voted ? " ✔" : ""}</button>`).join("") : "";
    $("#immsg").textContent = g.phase === "clue" ? (myTurn ? "💬 Your clue — ONE word" : "Waiting for " + nm(s, g.turn) + "…")
      : g.phase === "vote" ? (voted ? "Vote locked — waiting for the others" : "🗳 Who is the imposter? Tap a player")
      : g.phase === "guess" ? (g.caught === s.you ? "You were caught! Guess the word to steal the win" : nm(s, g.caught) + " was caught and is guessing the word…") : "";
    if (ui.first) { ui.first = false; if (lr) ui.lastSeq = lr.seq; }
    else if (lr && lr.seq > ui.lastSeq) {
      ui.lastSeq = lr.seq;
      toast(`${nm(s, lr.imposter)} ${lr.imposter === s.you ? "were" : "was"} the imposter · word: ${lr.word} · ${lr.imposter_won ? "imposter wins!" : "crew wins!"}`); sfx(lr.imposter_won === (lr.imposter === s.you) ? "win" : "place");
    }
    if (lr) $("#imres").innerHTML = `<div class="np-rt">Last round: <b>${esc(nm(s, lr.imposter))}</b> ${lr.imposter === s.you ? "were" : "was"} the imposter · word <b>${esc(lr.word)}</b> · ${lr.caught ? "caught" : "not caught"}${lr.guess ? ` · guessed “${esc(lr.guess)}”` : ""}</div>` +
      Object.entries(lr.gain).filter(([, v]) => v).map(([u, v]) => `<span class="im-g">${esc(nm(s, +u))} +${v}</span>`).join(" ");
    K().turnFx(ui, s);
    K().updateBar(ui, s, (uid) => ({ score: (g.players.find((p) => p.uid === uid) || {}).score + "★" }));
    K().setHint(playing(s) ? "Crew: find the imposter · Imposter: don't get caught (or guess the word)" : "👀 Watching");
  }

  /* =============================== TRUTH OR DARE SPIN =============================== */
  function buildTD(s) {
    K().newUI("truthdare", s, { lastSeq: 0, target: null, spin: 0 });
    const n = s.game.players.length;
    K().shell(s, `<div class="gx-box"><div class="cc-round" id="tdr"></div><div class="td-ring" id="tdring"><div class="td-bottle" id="tdbottle"><i></i><b></b></div>${s.game.players.map((p, i) => {
      const a = (i / n) * 2 * Math.PI; return `<div class="td-p" data-u="${p.uid}" style="left:${50 + 41 * Math.sin(a)}%;top:${50 - 41 * Math.cos(a)}%"><span>${esc(nm(s, p.uid))}</span></div>`; }).join("")}</div>
      <div class="td-card" id="tdcard"></div><div class="td-btns" id="tdbtns"></div><div class="np-res" id="tdlast"></div></div>`);
    $("#tdbtns").onclick = (e) => {
      const b = e.target.closest("button"), s2 = room(); if (!b || b.disabled || !playing(s2)) return;
      const a = b.dataset.a;
      if (a === "truth" || a === "dare") HUB.send({ t: "choose", kind: a });
      else if (a === "done" || a === "skip") HUB.send({ t: a });
      else HUB.send({ t: "judge", ok: a === "yes" });
      HUB.haptic("medium"); sfx("pop");
    };
  }
  function applyTD(s) {
    const ui = HUB.S.ui, g = s.game, lt = g.last_turn, my = playing(s) && s.status === "playing", isT = g.target === s.you;
    const idx = g.players.findIndex((p) => p.uid === g.target), n = g.players.length;
    $("#tdr").textContent = `Turn ${Math.min(g.done_turns + 1, g.turns_total)}/${g.turns_total}`;
    if (ui.target !== g.target && idx >= 0) { ui.target = g.target; ui.spin += 720 + (((idx / n) * 360 - (ui.spin % 360)) + 360) % 360; $("#tdbottle").style.transform = `translate(-50%,-50%) rotate(${ui.spin}deg)`; sfx("pop"); }
    $$("#tdring .td-p").forEach((el) => { el.classList.toggle("on", +el.dataset.u === g.target); const p = g.players.find((x) => x.uid === +el.dataset.u); if (p) el.dataset.s = p.score; });
    const who = esc(nm(s, g.target));
    let card = "", btns = "";
    if (g.phase === "choose") {
      card = isT ? "🍾 It's YOU! Pick one…" : `🍾 ${who} was picked — choosing Truth or Dare…`;
      if (isT && my) btns = `<button data-a="truth" class="td-b t">🙊 TRUTH</button><button data-a="dare" class="td-b d">🔥 DARE</button>`;
    } else if (g.phase === "do") {
      card = `<small>${g.card_kind === "truth" ? "🙊 TRUTH" : "🔥 DARE"} for ${who}</small><b>${esc(g.card)}</b><small>${isT ? "Do it / answer it in the group chat, then tap Done" : "Watch " + who + " do it in the group chat!"}</small>`;
      if (isT && my) btns = `<button data-a="done" class="td-b t">✅ Done</button><button data-a="skip" class="td-b">⏭ Skip (−1)</button>`;
    } else if (g.phase === "judge") {
      const mp = g.players.find((p) => p.uid === s.you);
      card = `<small>${g.card_kind === "truth" ? "🙊 TRUTH" : "🔥 DARE"} · ${who}</small><b>${esc(g.card)}</b><small>${isT ? "Everyone is judging you…" : "Did " + who + " really do it?"}</small>`;
      if (!isT && my && !(mp && mp.voted)) btns = `<button data-a="yes" class="td-b t">👍 Legit</button><button data-a="no" class="td-b d">👎 Fake</button>`;
      else if (my && !isT) btns = `<span class="gp-wait">Vote locked ✔</span>`;
    } else card = "🏁 Game over";
    $("#tdcard").innerHTML = card; $("#tdbtns").innerHTML = btns;
    if (ui.first) { ui.first = false; if (lt) ui.lastSeq = lt.seq; }
    else if (lt && lt.seq > ui.lastSeq) { ui.lastSeq = lt.seq; toast(lt.skipped ? `${nm(s, lt.uid)} skipped (−1)` : lt.approved ? `${nm(s, lt.uid)} nailed it! +3 (👍${lt.yes} 👎${lt.no})` : `${nm(s, lt.uid)} didn't convince the group (👍${lt.yes} 👎${lt.no})`); sfx(lt.approved ? "win" : "place"); }
    if (lt) $("#tdlast").innerHTML = `<div class="np-rt">Last: ${esc(nm(s, lt.uid))} · ${lt.kind === "truth" ? "🙊" : "🔥"} ${esc(lt.card)} → ${lt.skipped ? "skipped" : lt.approved ? "approved +3" : "rejected"}</div>`;
    K().turnFx(ui, s);
    K().updateBar(ui, s, (uid) => ({ score: (g.players.find((p) => p.uid === uid) || {}).score + "★" }));
    K().setHint(playing(s) ? "Truths & dares are played in the group chat — the others judge honestly" : "👀 Watching");
  }

  HUB.UI.chainreaction = { build: buildCR, apply: applyCR };
  HUB.UI.npat = { build: buildNpat, apply: applyNpat };
  HUB.UI.oddone = { build: buildOdd, apply: applyOdd };
  HUB.UI.imposter = { build: buildImp, apply: applyImp };
  HUB.UI.truthdare = { build: buildTD, apply: applyTD };
})();
