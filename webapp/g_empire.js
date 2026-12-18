/* Empire Wars renderer: bet, earn, rob, kill, invest and buy things. */
(function () {
  "use strict";
  window.HUB = window.HUB || { UI: {} };
  const HUB = window.HUB, $ = (s) => document.querySelector(s);
  const K = () => HUB.kit, esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const room = () => HUB.S.room;
  const playing = (s) => s.game.players.some((p) => p.uid === s.you);
  const sfx = (n) => { try { HUB.sfx[n](); } catch (e) { /* ignore */ } };
  const nm = (s, u) => (u === s.you ? "You" : K().nameOf(s, u));
  const money = (n) => "💰" + Math.round(n).toLocaleString("en-US");
  const ICON = { stall: "🏪", taxi: "🚕", factory: "🏭", guard: "🛡️", gun: "🔫" };
  const MK = { bank: ["🏦", "Bank", "safe +2–4%"], stocks: ["📈", "Stocks", "−15 to +20%"], crypto: ["🪙", "Crypto", "−45 to +70%"] };

  function build(s) {
    K().newUI("empire", s, { lastSeq: 0, round: 0, a: null, b: { k: "lay" }, sent: false });
    K().shell(s, `<div class="gx-box em-box"><div class="cc-round" id="emr"></div><div class="em-me" id="emme"></div><div class="em-mk" id="emmk"></div>
      <div class="em-plan" id="emplan"></div><div class="em-board" id="emboard"></div><div class="em-log" id="emlog"></div></div>`);
    $("#emplan").onclick = (e) => {
      const b = e.target.closest("[data-a],[data-b],[data-go]"), ui = HUB.S.ui, s2 = room();
      if (!b || ui.sent || !playing(s2) || s2.status !== "playing") return;
      if (b.dataset.go) {
        if (!ui.a) { HUB.toast("Pick an economy move first"); return; }
        if (ui.b.k !== "lay" && !ui.b.target) { HUB.toast("Pick a target"); return; }
        ui.sent = true; HUB.send({ t: "plan", a: ui.a, b: ui.b }); HUB.haptic("medium"); sfx("pop"); apply(room()); return;
      }
      if (b.dataset.a) { try { ui.a = JSON.parse(b.dataset.a); } catch (x) { return; } }
      if (b.dataset.b) { try { const nb = JSON.parse(b.dataset.b); ui.b = nb.k === ui.b.k ? Object.assign({}, nb, { target: ui.b.target }) : nb; } catch (x) { return; } }
      if (b.dataset.t) ui.b = Object.assign({}, ui.b, { target: +b.dataset.t });
      HUB.haptic("light"); sfx("place"); apply(room());
    };
  }
  const same = (x, y) => x && y && JSON.stringify(x) === JSON.stringify(y);
  function apply(s) {
    const ui = HUB.S.ui, g = s.game, me = g.me, my = g.players.find((p) => p.uid === s.you), lr = g.last_round, live = playing(s) && s.status === "playing";
    if (ui.round !== g.round) { ui.round = g.round; ui.a = null; ui.b = { k: "lay" }; ui.sent = false; }
    if (my && my.locked) ui.sent = true;
    $("#emr").textContent = `Round ${g.round}/${g.rounds} · pick 1 economy move + 1 hustle`;
    if (me) {
      const inv = Object.values(me.pos).reduce((a, b) => a + b, 0);
      $("#emme").innerHTML = `<div class="em-cash"><span>Cash</span><b>${money(my.cash)}</b></div><div class="em-cash"><span>Invested</span><b>${money(inv)}</b></div>
        <div class="em-cash"><span>Net worth</span><b>${money(me.net)}</b></div>
        <div class="em-own">${["stall", "taxi", "factory"].map((k) => `<i>${ICON[k]}×${my.assets[k]}</i>`).join("")}<i>🛡️×${my.guards}</i><i>${me.gun ? "🔫 armed" : "🔫 —"}</i><i>+${money(me.income).slice(2)}/rd</i>${my.hosp ? `<i class="bad">🏥 ${my.hosp}</i>` : ""}</div>`;
    } else $("#emme").innerHTML = "";
    const mk = lr && lr.market;
    $("#emmk").innerHTML = Object.keys(MK).map((m) => { const c = mk ? mk[m] : null; return `<div class="${c == null ? "" : c >= 0 ? "up" : "dn"}"><span>${MK[m][0]} ${MK[m][1]}</span><b>${c == null ? "—" : (c >= 0 ? "▲" : "▼") + Math.abs(Math.round(c * 100)) + "%"}</b></div>`; }).join("");
    const plan = $("#emplan");
    if (!live || !me) plan.innerHTML = `<div class="gx-msg">${playing(s) ? "" : "👀 Watching"}</div>`;
    else if (ui.sent) plan.innerHTML = `<div class="gx-msg">✅ Locked in — waiting for ${g.players.filter((p) => !p.locked).map((p) => esc(nm(s, p.uid))).join(", ") || "everyone"}…</div>`;
    else {
      const A = (o, label, sub, dis) => `<button class="em-b ${same(ui.a, o) ? "on" : ""}" ${dis ? "disabled" : ""} data-a='${JSON.stringify(o)}'>${label}${sub ? `<small>${sub}</small>` : ""}</button>`;
      const foes = g.players.filter((p) => p.uid !== s.you);
      const hosp = my.hosp > 0;
      let h = `<div class="em-h">1 · Economy</div><div class="em-grid">${A({ k: "work" }, "⛏ Work", "+110–170")}`;
      for (const k of ["stall", "taxi", "factory"]) h += A({ k: "buy", item: k }, `${ICON[k]} ${k}`, `${money(g.shop[k][0])} · +${g.shop[k][1]}/rd`, hosp || my.cash < g.shop[k][0]);
      h += A({ k: "buy", item: "guard" }, "🛡️ Guard", money(g.guard_cost), hosp || my.cash < g.guard_cost || my.guards >= 3);
      h += A({ k: "buy", item: "gun" }, "🔫 Gun", money(g.gun_cost), hosp || my.cash < g.gun_cost || me.gun);
      h += A({ k: "cashout" }, "🏧 Cash out", "all investments") + `</div>`;
      h += `<div class="em-h">Invest (can't be robbed, but markets move)</div><div class="em-grid">`;
      for (const m of Object.keys(MK)) for (const pct of [25, 50, 100]) h += A({ k: "invest", m, pct }, `${MK[m][0]} ${pct}%`, MK[m][1]);
      h += `</div><div class="em-h">2 · Hustle</div><div class="em-grid">
        <button class="em-b ${ui.b.k === "lay" ? "on" : ""}" data-b='{"k":"lay"}'>😴 Lay low</button>
        <button class="em-b ${ui.b.k === "rob" ? "on" : ""}" data-b='{"k":"rob"}' ${hosp ? "disabled" : ""}>🥷 Rob<small>steal 20–30% cash</small></button>
        <button class="em-b ${ui.b.k === "kill" ? "on" : ""}" data-b='{"k":"kill"}' ${hosp || !me.gun ? "disabled" : ""}>💀 Kill<small>${me.gun ? "hospital + loot" : "needs 🔫"}</small></button></div>`;
      if (ui.b.k !== "lay") h += `<div class="em-h">Target</div><div class="em-grid">${foes.map((p) => `<button class="em-b ${ui.b.target === p.uid ? "on" : ""}" data-t="${p.uid}">${esc(nm(s, p.uid))}<small>${money(p.cash)} · 🛡️${p.guards}${p.hosp ? " 🏥" : ""}</small></button>`).join("")}</div>`;
      h += `<button class="gp-btn em-go" data-go="1">🔒 Lock in</button>`;
      plan.innerHTML = h;
    }
    const sorted = g.players.slice().sort((a, b) => ((lr && lr.net[b.uid]) || b.wealth) - ((lr && lr.net[a.uid]) || a.wealth));
    const top = Math.max(1, ...sorted.map((p) => (me && p.uid === s.you ? me.net : (lr && lr.net[p.uid]) || p.wealth)));
    $("#emboard").innerHTML = sorted.map((p) => { const w = me && p.uid === s.you ? me.net : (lr && lr.net[p.uid]) || p.wealth; return `<div class="cr-row ${p.uid === s.you ? "me" : ""}"><span>${esc(nm(s, p.uid))}${p.locked ? " 🔒" : ""}${p.hosp ? " 🏥" : ""}</span><div class="gx-bar big"><i style="width:${Math.min(100, w * 100 / top)}%"></i></div><b>${money(w)}</b></div>`; }).join("");
    if (lr) {
      const line = (e) => {
        const u = nm(s, e.u), t = e.t != null ? nm(s, e.t) : "";
        switch (e.k) {
          case "work": return `⛏ ${u} worked +${e.amt}`;
          case "buy": return `${ICON[e.item] || "🛒"} ${u} ${e.ok ? "bought a " + e.item : "couldn't buy " + e.item}`;
          case "invest": return e.amt ? `📊 ${u} invested ${e.amt} in ${e.m}` : `📊 ${u} had nothing to invest`;
          case "cashout": return `🏧 ${u} cashed out ${e.amt}`;
          case "rob": return e.ok ? `🥷 ${u} robbed ${t} of ${e.amt}!` : `🚔 ${u} got caught robbing ${t} — fined ${e.amt}`;
          case "kill": return e.nogun ? `🔫 ${u} had no gun` : e.ok ? `💀 ${u} shot ${t} (loot ${e.amt}) — 🏥` : `🏥 ${u} missed ${t} and landed in hospital`;
          default: return "";
        }
      };
      const evs = lr.events.filter((e) => e.k !== "work").slice(0, 12);
      $("#emlog").innerHTML = `<div class="em-h">Last round</div>` + (evs.map((e) => `<div class="em-ev ${e.k}${e.ok === false ? " fail" : ""}">${esc(line(e))}</div>`).join("") || `<div class="em-ev">Quiet round.</div>`);
      if (ui.lastSeq !== lr.seq) {
        const first = ui.lastSeq === 0; ui.lastSeq = lr.seq;
        if (!first) {
          const hit = lr.events.find((e) => e.t === s.you && e.ok && (e.k === "rob" || e.k === "kill"));
          const mine = lr.events.find((e) => e.u === s.you && e.ok && (e.k === "rob" || e.k === "kill"));
          if (hit) { toast(`${nm(s, hit.u)} ${hit.k === "kill" ? "shot you" : "robbed you"}!`); sfx("hit"); HUB.haptic("heavy"); }
          else if (mine) { toast(mine.k === "kill" ? "💀 Hit!" : `🥷 Stole ${mine.amt}`); sfx("win"); }
        }
      }
    }
    K().updateBar(ui, s, (uid) => { const p = g.players.find((x) => x.uid === uid); return { score: money(p.wealth).replace("💰", ""), sub: p.locked ? "🔒" : "" }; });
    K().setHint(live ? "Rob and kill hit CASH only — invest or buy guards to stay safe" : "👀 Watching");
  }
  function toast(t) { try { HUB.toast(t); } catch (e) { /* ignore */ } }
  HUB.UI.empire = { build, apply };
})();
