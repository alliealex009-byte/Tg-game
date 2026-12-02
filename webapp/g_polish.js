/* Polished canvas clients for Tank Duel, Car Racing and the Dominoes chain. They replace the old SVG/DOM versions
   (HUB.UI.tank / race / dominoes) and talk to the same server engines, so rules and protocol are unchanged. */
(function () {
  "use strict";
  const HUB = window.HUB;
  if (!HUB || !HUB.UI) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const K = () => HUB.kit;
  const room = () => HUB.S.room;
  const playing = (s) => s.game.players.some((p) => p.uid === s.you);
  const sfx = (n) => { try { HUB.sfx[n](); } catch (e) { /* ignore */ } };
  const tone = (...a) => { try { HUB.tone(...a); } catch (e) { /* ignore */ } };
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const COL = ["#3b82f6", "#ef4444", "#22c55e", "#f59e0b"];

  function mkCanvas(id, hFn) {
    const c = $("#" + id), host = c.parentElement, w = Math.min(host.clientWidth || 360, 460), h = Math.round(hFn(w)), dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * dpr; c.height = h * dpr; c.style.width = w + "px"; c.style.height = h + "px";
    const ctx = c.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { c, ctx, w, h };
  }
  function loop(c, fn) {                         // rAF loop that stops itself when the canvas leaves the page
    let last = performance.now(), dead = false;
    const f = (now) => { if (dead || !document.body.contains(c)) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; fn(dt, now / 1000); requestAnimationFrame(f); };
    requestAnimationFrame(f);
    return () => { dead = true; };
  }
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };

  /* =================================== TANK DUEL =================================== */
  const TW = 36, G = 10.0, VIEW_H = 27;
  function buildTank(s) {
    const ui = K().newUI("tank", s, { lastSeq: 0, busy: false, ang: 45, pow: 70, aim: null });
    K().shell(s, `<div class="tk2"><div class="tk2-hud"><span id="tk2hp"></span><span id="tk2w"></span></div>
      <canvas id="tk2c"></canvas>
      <div class="tk2-ctl" id="tk2ctl">
        <div class="tk2-rd"><button data-d="a-">−</button><span>Angle <b id="tk2a">45°</b></span><button data-d="a+">+</button></div>
        <div class="tk2-rd"><button data-d="p-">−</button><span>Power <b id="tk2p">70</b></span><button data-d="p+">+</button></div>
        <button class="gx-fire" id="tk2f">🔥 FIRE</button></div></div>`);
    const cv = mkCanvas("tk2c", (w) => w * VIEW_H / TW), sc = cv.w / TW;
    const T = (ui.T = { cv, sc, curH: s.game.h.slice(), fromH: null, toH: null, morph: 1, tanks: [], proj: null, parts: [], smoke: [], pops: [], shake: 0, ring: [], clouds: [], dots: [], flash: 0 });
    for (let i = 0; i < 6; i++) T.clouds.push({ x: rnd(0, TW), y: rnd(17, 25), s: rnd(0.8, 1.6) });
    for (let i = 0; i < 70; i++) T.dots.push({ x: rnd(0, TW), d: rnd(0.6, 9), r: rnd(0.08, 0.22), c: Math.random() });
    const heightAt = (x) => { const i = clamp(x - 0.5, 0, TW - 1), a = Math.floor(i), b = Math.min(TW - 1, a + 1), f = i - a; return T.curH[a] * (1 - f) + T.curH[b] * f; };
    T.heightAt = heightAt;
    const X = (x) => x * sc, Y = (y) => cv.h - y * sc;
    const mine = () => { const s2 = room(); return s2 && playing(s2) && s2.game.turn === s2.you && s2.status === "playing" && !ui.busy; };
    const myTank = () => T.tanks.find((t) => t.uid === room().you);
    // ---- aiming: drag from anywhere, the pointer defines angle + power relative to your tank
    const aimFrom = (ev) => {
      const t = myTank(); if (!t || !mine()) return;
      const r = cv.c.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top, tx = X(t.x + 0.5), ty = Y(t.gy + 0.9);
      const dx = Math.abs(px - tx), dy = ty - py, ang = Math.atan2(Math.max(dy, 4), Math.max(dx, 4)) * 180 / Math.PI, len = Math.hypot(px - tx, py - ty);
      ui.ang = clamp(Math.round(ang), 10, 80); ui.pow = clamp(Math.round(len / (cv.w * 0.5) * 100), 20, 100); ui.aim = { px, py }; syncCtl();
    };
    cv.c.style.touchAction = "none";
    cv.c.addEventListener("pointerdown", (e) => { if (!mine()) return; cv.c.setPointerCapture && cv.c.setPointerCapture(e.pointerId); ui.drag = true; aimFrom(e); });
    cv.c.addEventListener("pointermove", (e) => { if (ui.drag) aimFrom(e); });
    const end = () => { ui.drag = false; ui.aim = null; };
    cv.c.addEventListener("pointerup", end); cv.c.addEventListener("pointercancel", end);
    const syncCtl = () => { $("#tk2a").textContent = ui.ang + "°"; $("#tk2p").textContent = ui.pow; };
    $("#tk2ctl").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-d]"); if (!b || !mine()) return;
      const d = b.dataset.d; if (d[0] === "a") ui.ang = clamp(ui.ang + (d[1] === "+" ? 1 : -1), 10, 80); else ui.pow = clamp(ui.pow + (d[1] === "+" ? 1 : -1), 20, 100); syncCtl(); sfx("step");
    });
    $("#tk2f").onclick = () => { if (!mine()) return; HUB.send({ t: "fire", angle: ui.ang, power: ui.pow }); HUB.haptic("medium"); sfx("pop"); };

    // ---- preview: same maths as the server, first third of the flight only (so it guides but does not solve the shot)
    const sim = (uid, ang, pow, hArr, wind) => {
      const t = T.tanks.find((q) => q.uid === uid); if (!t) return [];
      const d = t.dir, a = ang * Math.PI / 180, v = pow * 0.2, g0 = (x) => hArr[clamp(Math.round(x), 0, TW - 1)];
      let px = t.x, py = g0(px) + 1.2, vx = d * v * Math.cos(a), vy = v * Math.sin(a), tt = 0; const out = [[px + 0.5, py]];
      while (tt < 12) { tt += 0.05; vx += wind * 0.05; vy -= G * 0.05; px += vx * 0.05; py += vy * 0.05; if (Math.round(tt * 20) % 2 === 0) out.push([px + 0.5, py]); if (px < -2 || px > TW + 1 || (tt > 0.3 && py <= g0(px))) break; }
      return out;
    };
    T.sim = sim;
    // ---- particles
    const burst = (x, y, n, cols, sp, life, up) => { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), v = rnd(0.3, 1) * sp; T.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + (up || 0), life: rnd(0.5, 1) * life, max: life, r: rnd(0.08, 0.28), c: cols[(Math.random() * cols.length) | 0] }); } };
    T.burst = burst;
    const drawTank = (ctx, t, time) => {
      const x = X(t.x + 0.5), gy = heightAt(t.x + 0.5); t.gy = gy; const y = Y(gy), slope = Math.atan2(-(heightAt(t.x + 1.5) - heightAt(t.x - 0.5)) * sc, 2 * sc), rec = t.recoil * 5;
      ctx.save(); ctx.translate(x, y); ctx.rotate(slope);
      if (t.dead) { ctx.globalAlpha = 0.9; }
      ctx.fillStyle = "#0004"; ctx.beginPath(); ctx.ellipse(0, 1, sc * 1.4, 3, 0, 0, 7); ctx.fill();
      // barrel (behind body)
      const bang = -(t.ang * Math.PI / 180); ctx.save(); ctx.translate(0, -sc * 1.1); ctx.scale(t.dir, 1); ctx.rotate(bang); ctx.fillStyle = "#2b2f38"; rr(ctx, -rec, -sc * 0.17, sc * 1.9, sc * 0.34, 3); ctx.fill(); ctx.fillStyle = "#3c424e"; rr(ctx, sc * 1.55 - rec, -sc * 0.23, sc * 0.4, sc * 0.46, 2); ctx.fill(); ctx.restore();
      // treads + wheels
      ctx.fillStyle = "#23262d"; rr(ctx, -sc * 1.3, -sc * 0.62, sc * 2.6, sc * 0.66, sc * 0.33); ctx.fill();
      ctx.fillStyle = "#555b68"; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.arc(i * sc * 0.48, -sc * 0.3, sc * 0.2, 0, 7); ctx.fill(); }
      // hull
      const g = ctx.createLinearGradient(0, -sc * 1.4, 0, -sc * 0.55); g.addColorStop(0, t.col); g.addColorStop(1, t.dark); ctx.fillStyle = g; rr(ctx, -sc * 1.15, -sc * 1.05, sc * 2.3, sc * 0.6, sc * 0.2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -sc * 1.08, sc * 0.62, Math.PI, 0); ctx.fill(); ctx.fillStyle = "#ffffff44"; ctx.beginPath(); ctx.arc(-sc * 0.1, -sc * 1.28, sc * 0.2, 0, 7); ctx.fill();
      ctx.restore();
      if (t.dead) { for (let i = 0; i < 2; i++) T.smoke.push({ x: t.x + 0.5 + rnd(-0.5, 0.5), y: gy + 1, vx: rnd(-0.2, 0.2), vy: rnd(1, 2), life: 1.2, max: 1.2, r: rnd(0.3, 0.6), fire: Math.random() < 0.4 }); }
      // hp bar
      if (!t.dead) { const bw = 46, bx = x - bw / 2, by = y - sc * 2.5, f = clamp(t.shownHp / 100, 0, 1); ctx.fillStyle = "#000a"; rr(ctx, bx - 2, by - 2, bw + 4, 9, 4); ctx.fill(); ctx.fillStyle = f > 0.5 ? "#4ade80" : f > 0.25 ? "#fbbf24" : "#f87171"; rr(ctx, bx, by, bw * f, 5, 2.5); ctx.fill(); }
      if (t.you) { ctx.fillStyle = "#fff"; ctx.font = "700 10px system-ui"; ctx.textAlign = "center"; ctx.fillText("YOU", x, y - sc * 2.9 - 2 + Math.sin(time * 4) * 2); }
      if (t.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${t.flash * 0.5})`; ctx.beginPath(); ctx.arc(x, y - sc * 0.9, sc * 1.5, 0, 7); ctx.fill(); }
    };
    const draw = (ctx, time) => {
      const w = cv.w, h = cv.h;
      const sk = ctx.createLinearGradient(0, 0, 0, h); sk.addColorStop(0, "#3d8bff"); sk.addColorStop(0.6, "#9fd4ff"); sk.addColorStop(1, "#e4f4ff"); ctx.fillStyle = sk; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#fff6c4"; ctx.beginPath(); ctx.arc(w * 0.82, h * 0.16, 20, 0, 7); ctx.fill(); ctx.fillStyle = "#fff6c455"; ctx.beginPath(); ctx.arc(w * 0.82, h * 0.16, 34, 0, 7); ctx.fill();
      for (const c of T.clouds) { const cx = X(c.x), cy = Y(c.y); ctx.fillStyle = "#ffffffcc"; ctx.beginPath(); ctx.ellipse(cx, cy, 38 * c.s, 11 * c.s, 0, 0, 7); ctx.ellipse(cx + 22 * c.s, cy - 7 * c.s, 24 * c.s, 11 * c.s, 0, 0, 7); ctx.ellipse(cx - 20 * c.s, cy - 4 * c.s, 22 * c.s, 9 * c.s, 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = "#6e9ac4"; ctx.beginPath(); ctx.moveTo(0, h); for (let x = 0; x <= w; x += 12) ctx.lineTo(x, h - sc * 9 - Math.abs(Math.sin(x / 61)) * sc * 5 - Math.sin(x / 23) * 6); ctx.lineTo(w, h); ctx.fill();
      ctx.fillStyle = "#5c88b0"; ctx.beginPath(); ctx.moveTo(0, h); for (let x = 0; x <= w; x += 12) ctx.lineTo(x, h - sc * 6 - Math.abs(Math.sin(x / 41 + 2)) * sc * 3.5); ctx.lineTo(w, h); ctx.fill();
      // terrain
      const path = () => { ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, Y(T.curH[0])); for (let i = 0; i < TW - 1; i++) { const x0 = X(i + 0.5), y0 = Y(T.curH[i]), x1 = X(i + 1.5), y1 = Y(T.curH[i + 1]); ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2); } ctx.lineTo(w, Y(T.curH[TW - 1])); ctx.lineTo(w, h); ctx.closePath(); };
      path(); const dg = ctx.createLinearGradient(0, h - sc * 12, 0, h); dg.addColorStop(0, "#9a6a3f"); dg.addColorStop(1, "#4d3019"); ctx.fillStyle = dg; ctx.fill();
      ctx.save(); path(); ctx.clip(); for (const d of T.dots) { ctx.fillStyle = d.c < 0.5 ? "#00000022" : "#ffffff1c"; ctx.beginPath(); ctx.arc(X(d.x), Y(heightAt(d.x + 0.5) - d.d), d.r * sc, 0, 7); ctx.fill(); } ctx.restore();
      ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(0, Y(T.curH[0])); for (let i = 0; i < TW - 1; i++) { const x0 = X(i + 0.5), y0 = Y(T.curH[i]), x1 = X(i + 1.5), y1 = Y(T.curH[i + 1]); ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2); } ctx.lineTo(w, Y(T.curH[TW - 1]));
      ctx.strokeStyle = "#3f9d3f"; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = "#7ddc6a"; ctx.lineWidth = 3; ctx.translate(0, -2); ctx.stroke(); ctx.translate(0, 2);
      // aim preview (mine only): first third of the flight, plus a faint ghost of my previous shot
      const s2 = room(), me = myTank();
      if (s2 && me && mine()) {
        if (ui.lastMine && ui.lastMine.path) { ctx.setLineDash([2, 8]); ctx.strokeStyle = "#ffffff66"; ctx.lineWidth = 2; ctx.beginPath(); ui.lastMine.path.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke(); ctx.setLineDash([]); }
        const pts = sim(me.uid, ui.ang, ui.pow, s2.game.h, s2.game.wind), n = Math.max(3, Math.floor(pts.length * 0.38));
        for (let i = 1; i < n; i++) { ctx.fillStyle = `rgba(255,255,255,${0.95 - i / n * 0.8})`; ctx.beginPath(); ctx.arc(X(pts[i][0]), Y(pts[i][1]), 3.4 - i / n * 1.6, 0, 7); ctx.fill(); }
        if (ui.aim) { const tx = X(me.x + 0.5), ty = Y(me.gy + 0.9); ctx.strokeStyle = "#ffe27a"; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(ui.aim.px, ui.aim.py); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = "#ffe27a"; ctx.beginPath(); ctx.arc(ui.aim.px, ui.aim.py, 7, 0, 7); ctx.fill(); }
        if (!ui.aimed) { ctx.fillStyle = "#fff"; ctx.font = "700 12px system-ui"; ctx.textAlign = "center"; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 4); ctx.fillText("drag to aim · release & FIRE", w / 2, 22); ctx.globalAlpha = 1; }
      }
      for (const t of T.tanks) drawTank(ctx, t, time);
      for (const q of T.smoke) { ctx.globalAlpha = clamp(q.life / q.max, 0, 1) * 0.6; ctx.fillStyle = q.fire ? "#ff8a2b" : "#9a9a9a"; ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), q.r * sc * (1.6 - q.life / q.max * 0.6), 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
      if (T.proj) { const p = T.proj; ctx.shadowColor = "#ffb347"; ctx.shadowBlur = 14; ctx.fillStyle = "#fff3b0"; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 4.5, 0, 7); ctx.fill(); ctx.fillStyle = "#ff9d2e"; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 2.5, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
      for (const r of T.ring) { ctx.strokeStyle = `rgba(255,220,150,${r.life})`; ctx.lineWidth = 4 * r.life + 1; ctx.beginPath(); ctx.arc(X(r.x), Y(r.y), r.r * sc, 0, 7); ctx.stroke(); }
      for (const q of T.parts) { ctx.globalAlpha = clamp(q.life / q.max, 0, 1); ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), q.r * sc, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
      for (const p of T.pops) { ctx.globalAlpha = clamp(p.life, 0, 1); ctx.fillStyle = p.col; ctx.font = `900 ${p.size}px system-ui`; ctx.textAlign = "center"; ctx.strokeStyle = "#000a"; ctx.lineWidth = 3; ctx.strokeText(p.t, X(p.x), Y(p.y)); ctx.fillText(p.t, X(p.x), Y(p.y)); } ctx.globalAlpha = 1;
      // wind sock
      const wd = T.wind != null ? T.wind : (room() ? room().game.wind : 0); ctx.fillStyle = "#0006"; rr(ctx, w / 2 - 44, h - 26, 88, 20, 10); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "800 11px system-ui"; ctx.textAlign = "center"; ctx.fillText(wd === 0 ? "calm" : (wd > 0 ? "wind " + "→".repeat(Math.abs(wd)) : "wind " + "←".repeat(Math.abs(wd))), w / 2, h - 12);
      if (T.flash > 0) { ctx.fillStyle = `rgba(255,240,200,${T.flash * 0.35})`; ctx.fillRect(0, 0, w, h); }
    };
    const step = (dt, time) => {
      const ctx = cv.ctx, wind = T.wind != null ? T.wind : (room() ? room().game.wind : 0);
      for (const c of T.clouds) { c.x += wind * 0.12 * dt + 0.15 * dt; if (c.x > TW + 4) c.x = -4; if (c.x < -5) c.x = TW + 3; }
      if (T.morph < 1) { T.morph = Math.min(1, T.morph + dt / 0.5); const e = 1 - Math.pow(1 - T.morph, 3); T.curH = T.fromH.map((v, i) => v + (T.toH[i] - v) * e); }
      for (const t of T.tanks) { t.recoil = Math.max(0, t.recoil - dt * 4); t.flash = Math.max(0, t.flash - dt * 3); t.shownHp += (t.hp - t.shownHp) * Math.min(1, dt * 5); }
      if (T.proj) {
        const p = T.proj; p.t += dt; const f = p.t / p.dt, i = Math.floor(f), pts = p.path;
        if (i >= pts.length - 1) { p.x = pts[pts.length - 1][0]; p.y = pts[pts.length - 1][1]; T.proj = null; p.done(); }
        else { const a = pts[i], b = pts[i + 1], u = f - i; p.x = a[0] + (b[0] - a[0]) * u; p.y = a[1] + (b[1] - a[1]) * u; if (Math.random() < 0.9) T.smoke.push({ x: p.x, y: p.y, vx: rnd(-0.1, 0.1), vy: rnd(0.1, 0.5), life: 0.7, max: 0.7, r: rnd(0.14, 0.26) }); }
      }
      for (const q of T.parts) { q.vy -= 9 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; } T.parts = T.parts.filter((q) => q.life > 0);
      for (const q of T.smoke) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; } T.smoke = T.smoke.filter((q) => q.life > 0);
      for (const r of T.ring) { r.r += dt * 9; r.life -= dt * 2.4; } T.ring = T.ring.filter((r) => r.life > 0);
      for (const p of T.pops) { p.y += dt * 2.2; p.life -= dt * 0.9; } T.pops = T.pops.filter((p) => p.life > 0);
      T.flash = Math.max(0, T.flash - dt * 4);
      ctx.save(); T.shake *= 0.88; if (T.shake > 0.3) ctx.translate(rnd(-T.shake, T.shake), rnd(-T.shake, T.shake));
      draw(ctx, time); ctx.restore();
    };
    loop(cv.c, step);
    HUB.S.ui = ui;
  }
  async function applyTank(s) {
    const ui = HUB.S.ui, g = s.game, ls = g.last_shot, T = ui && ui.T;
    if (!T) return;
    const dirOf = (i) => (i === 0 ? 1 : -1);
    if (ui.first) {
      ui.first = false; if (ls) ui.lastSeq = ls.seq;
      T.tanks = g.players.map((p, i) => ({ uid: p.uid, x: p.x, dir: dirOf(i), col: COL[i], dark: i ? "#991b1b" : "#1d4ed8", hp: p.hp, shownHp: p.hp, ang: 45, recoil: 0, flash: 0, dead: p.hp <= 0, you: p.uid === s.you, gy: 8 }));
      if (ls) { const t = T.tanks.find((q) => q.uid === ls.uid); if (t) t.ang = ls.angle; if (ls.uid === s.you) { ui.ang = Math.round(ls.angle); ui.pow = Math.round(ls.power); ui.lastMine = ls; } }
      T.curH = g.h.slice(); T.wind = g.wind;
    } else if (ls && ls.seq > ui.lastSeq) {
      ui.lastSeq = ls.seq; ui.busy = true;
      const t = T.tanks.find((q) => q.uid === ls.uid);
      if (t) { t.ang = ls.angle; t.recoil = 1; t.flash = 1; }
      const p0 = ls.path[0]; T.burst(p0[0], p0[1], 12, ["#ffe27a", "#fff", "#ff9d2e"], 4, 0.4, 1); T.shake = 4; sfx("place"); tone(150, 0.25, "sawtooth", 0.22, 0, 50);
      await new Promise((res) => { T.proj = { path: ls.path, t: 0, dt: 0.058, x: p0[0], y: p0[1], done: res }; });
      const hit = ls.kind !== "out", dmgd = Object.entries(ls.dmg || {}).filter(([, d]) => d > 0);
      if (hit) {
        const [ix, iy] = ls.impact;
        T.burst(ix, iy, 34, ["#ff7043", "#ffd24a", "#8b5a2b", "#5a3a1e", "#333"], 9, 0.9, 3);
        T.ring.push({ x: ix, y: iy, r: 0.3, life: 1 }); T.flash = 0.7; T.shake = dmgd.length ? 11 : 6; HUB.haptic("heavy");
        sfx(dmgd.length ? "hit" : "miss"); tone(80, 0.5, "sawtooth", 0.3, 0, 30);
        T.fromH = T.curH.slice(); T.toH = g.h.slice(); T.morph = 0;
        dmgd.forEach(([u, d]) => { const tk = T.tanks.find((q) => q.uid === +u); if (tk) { tk.hp = g.players.find((p) => p.uid === +u).hp; tk.flash = 1; tk.dead = tk.hp <= 0; T.pops.push({ x: tk.x + 0.5, y: tk.gy + 3.2, t: "-" + d, col: "#ff5a4f", size: 22, life: 1.4 }); if (tk.dead) { T.burst(tk.x + 0.5, tk.gy + 1, 40, ["#ff7043", "#ffd24a", "#222"], 10, 1.2, 4); T.shake = 16; } }; });
        if (!dmgd.length) T.pops.push({ x: ix, y: iy + 1.5, t: "MISS", col: "#fff", size: 15, life: 1.2 });
        await sleep(dmgd.length ? 900 : 650);
      } else { sfx("miss"); T.pops.push({ x: clamp(ls.impact[0], 2, TW - 2), y: 5, t: "OUT!", col: "#fff", size: 16, life: 1.2 }); await sleep(450); }
      if (ls.uid === s.you) ui.lastMine = ls;
      T.wind = g.wind; ui.busy = false;
    } else if (!ui.busy) {
      T.tanks.forEach((tk) => { const p = g.players.find((q) => q.uid === tk.uid); if (p) { tk.hp = p.hp; tk.dead = p.hp <= 0; } });
      if (T.morph >= 1) T.curH = g.h.slice();
      T.wind = g.wind;
    }
    const mineTurn = playing(s) && g.turn === s.you && s.status === "playing";
    $("#tk2hp").innerHTML = g.players.map((p, i) => `<span style="color:${COL[i]}">${p.uid === s.you ? "You" : esc(K().nameOf(s, p.uid))} ${p.hp}♥</span>`).join("  ·  ");
    if (!ui.busy) $("#tk2w").textContent = "🌬 " + (g.wind === 0 ? "calm" : (g.wind > 0 ? "→ " : "← ") + Math.abs(g.wind));
    $("#tk2ctl").classList.toggle("hidden", !playing(s));
    $("#tk2f").disabled = !mineTurn || ui.busy;
    $("#tk2a").textContent = ui.ang + "°"; $("#tk2p").textContent = ui.pow;
    if (mineTurn && !ui.busy) ui.aimed = ui.aimed || false;
    K().updateBar(ui, s, (uid) => ({ score: g.players.find((p) => p.uid === uid).hp + "♥" }));
    K().setHint(playing(s) ? (mineTurn ? "Drag on the battlefield to aim — farther = more power" : "Waiting for " + K().nameOf(s, g.turn) + "…") : "👀 Watching the battle");
  }
  HUB.UI.tank = { build: buildTank, apply: applyTank };

  /* =================================== CAR RACING =================================== */
  const GEARS = { cruise: ["🚗", "Cruise", "+2 · cools"], boost: ["🏎️", "Boost", "+3 · heat +1"], nitro: ["🚀", "Nitro", "+5 · heat +2"] };
  function buildRace(s) {
    const ui = K().newUI("race", s, { lastSeq: 0, locked: false });
    K().shell(s, `<div class="rc2"><canvas id="rc2c"></canvas><div class="rc2-msg" id="rc2m">Pick a gear — everyone chooses at once!</div>
      <div class="rc2-gears" id="rc2g">${Object.entries(GEARS).map(([k, v]) => `<button class="rc2-g" data-g="${k}"><span>${v[0]}</span><b>${v[1]}</b><small>${v[2]}</small></button>`).join("")}</div></div>`);
    const n = s.game.players.length, LH = 70, HD = 34;
    const cv = mkCanvas("rc2c", () => HD + n * LH + 10), W = cv.w, x0 = 54, x1 = W - 52, L = s.game.length;
    const R = (ui.R = { cv, pos: {}, tgt: {}, spin: {}, shake: {}, fx: {}, parts: [], scroll: 0, skid: [], heat: {}, flame: {}, banner: null, bannerT: 0, stalled: {} });
    s.game.players.forEach((p) => { R.pos[p.uid] = p.pos; R.tgt[p.uid] = p.pos; R.spin[p.uid] = 0; R.shake[p.uid] = 0; R.heat[p.uid] = p.heat; R.flame[p.uid] = 0; R.stalled[p.uid] = p.stalled; });
    const px = (p) => x0 + (x1 - x0) * clamp(p, 0, L) / L;
    const crowd = []; for (let i = 0; i < 55; i++) crowd.push({ x: rnd(0, W), y: rnd(4, HD - 10), c: ["#c0504d", "#4f7fd1", "#d4a63a", "#4aa86a", "#c06a9a", "#cfcfcf"][i % 6], ph: rnd(0, 6) });
    const car = (ctx, x, y, col, ang, flame, tilt) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(1, 1);
      ctx.fillStyle = "#0005"; ctx.beginPath(); ctx.ellipse(2, 12, 26, 6, 0, 0, 7); ctx.fill();
      if (flame > 0) { const f = flame, g = ctx.createLinearGradient(-30 - 26 * f, 0, -22, 0); g.addColorStop(0, "#3b82f600"); g.addColorStop(0.5, "#60a5fa"); g.addColorStop(1, "#fff"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-22, -5); ctx.lineTo(-30 - 26 * f * (0.7 + Math.random() * 0.3), 0); ctx.lineTo(-22, 5); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = "#111"; for (const wx of [-14, 14]) { rr(ctx, wx - 6, -14, 12, 5, 2); ctx.fill(); rr(ctx, wx - 6, 9, 12, 5, 2); ctx.fill(); }
      const g2 = ctx.createLinearGradient(0, -10, 0, 10); g2.addColorStop(0, col); g2.addColorStop(1, "#00000055"); ctx.fillStyle = col; rr(ctx, -24, -9, 48, 18, 8); ctx.fill(); ctx.fillStyle = g2; rr(ctx, -24, -9, 48, 18, 8); ctx.fill();
      ctx.fillStyle = "#e8f2ff"; rr(ctx, -6, -6.5, 15, 13, 5); ctx.fill(); ctx.fillStyle = "#1f2a3a"; rr(ctx, 2, -5.5, 8, 11, 3); ctx.fill();
      ctx.fillStyle = "#ffffff55"; rr(ctx, -20, -7, 14, 3, 1.5); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillRect(20, -7, 4, 3); ctx.fillRect(20, 4, 4, 3); ctx.fillStyle = "#111"; rr(ctx, -27, -10, 5, 20, 2); ctx.fill();
      ctx.restore();
    };
    const oilAt = new Set(s.game.oil);
    R.addParts = (x, y, n, cols, sp, life) => { for (let i = 0; i < n; i++) R.parts.push({ x, y, vx: rnd(-1, 1) * sp - sp * 0.3, vy: rnd(-1, 1) * sp, life: rnd(0.4, 1) * life, max: life, r: rnd(1.5, 4), c: cols[(Math.random() * cols.length) | 0] }); };
    const draw = (ctx, time) => {
      ctx.fillStyle = "#16301a"; ctx.fillRect(0, 0, W, cv.h);
      const sg = ctx.createLinearGradient(0, 0, 0, HD); sg.addColorStop(0, "#27293a"); sg.addColorStop(1, "#3a3d52"); ctx.fillStyle = sg; ctx.fillRect(0, 0, W, HD);
      for (const c of crowd) { ctx.fillStyle = c.c; ctx.beginPath(); ctx.arc(c.x, c.y + Math.sin(time * 5 + c.ph) * (R.stirring ? 2 : 0.6), 2.4, 0, 7); ctx.fill(); }
      s.game.players.forEach((p, i) => {
        const top = HD + i * LH, cy = top + LH / 2, me = p.uid === room().you;
        const ag = ctx.createLinearGradient(0, top, 0, top + LH); ag.addColorStop(0, "#3a3d46"); ag.addColorStop(1, "#2c2e36"); ctx.fillStyle = ag; ctx.fillRect(0, top, W, LH - 4);
        ctx.fillStyle = "#fff"; ctx.fillRect(0, top, W, 2); ctx.fillRect(0, top + LH - 6, W, 2);
        if (me) { ctx.strokeStyle = "#ffd24a"; ctx.lineWidth = 2; ctx.strokeRect(1, top + 1, W - 2, LH - 6); }
        ctx.fillStyle = "#ffffff33"; for (let x = -((R.scroll % 40) + 40); x < W; x += 40) ctx.fillRect(x + 20, cy - 1, 20, 2);
        for (const o of s.game.oil) { const ox = px(o); const og = ctx.createRadialGradient(ox, cy, 2, ox, cy, 15); og.addColorStop(0, "#0b0b10"); og.addColorStop(0.7, "#14141c"); og.addColorStop(1, "#14141c00"); ctx.fillStyle = og; ctx.beginPath(); ctx.ellipse(ox, cy, 15, 10, 0, 0, 7); ctx.fill(); ctx.fillStyle = "#7c5cff66"; ctx.beginPath(); ctx.ellipse(ox - 3, cy - 2, 6, 2.2, -0.3, 0, 7); ctx.fill(); ctx.fillStyle = "#2dd4bf55"; ctx.beginPath(); ctx.ellipse(ox + 4, cy + 2, 4, 1.6, 0.2, 0, 7); ctx.fill(); }
        for (const k of R.skid) if (k.lane === i) { ctx.strokeStyle = `rgba(0,0,0,${k.a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(k.x - 18, cy - 5 + k.o); ctx.quadraticCurveTo(k.x, cy + k.o * 3, k.x + 18, cy + 5 - k.o); ctx.stroke(); }
        // start + finish
        for (let r = 0; r < 6; r++) for (let c = 0; c < 2; c++) { ctx.fillStyle = (r + c) % 2 ? "#fff" : "#111"; ctx.fillRect(x1 + 10 + c * 9, top + 2 + r * ((LH - 8) / 6), 9, (LH - 8) / 6); }
        ctx.fillStyle = "#ffffff55"; ctx.fillRect(x0 - 12, top + 2, 3, LH - 8);
        // car
        const spin = R.spin[p.uid], sh = R.shake[p.uid], speed = R.vel ? R.vel[p.uid] || 0 : 0;
        const cx = px(R.pos[p.uid]) + (sh ? rnd(-2, 2) * sh : 0), cyy = cy + (sh ? rnd(-3, 3) * sh : 0);
        for (let k = 1; k <= 4; k++) if (speed > 3) { ctx.globalAlpha = 0.16 / k * Math.min(2, speed / 8); car(ctx, cx - k * 6, cyy, COL[i], 0, 0); } ctx.globalAlpha = 1;
        car(ctx, cx, cyy, COL[i], spin * Math.PI * 2, R.flame[p.uid]);
        ctx.fillStyle = "#fff"; ctx.font = "800 11px system-ui"; ctx.textAlign = "left"; const nm = me ? "You" : (HUB.kit.nameOf(s, p.uid) || "").slice(0, 10); ctx.fillText(nm + "  " + Math.round(R.pos[p.uid]) + "/" + L, 8, top + 16);
        // heat gauge
        for (let h = 0; h < 4; h++) { ctx.fillStyle = h < R.heat[p.uid] ? ["#fbbf24", "#fb923c", "#f87171", "#ef4444"][h] : "#ffffff22"; rr(ctx, 8 + h * 11, top + 22, 9, 6, 2); ctx.fill(); }
        if (R.stalled[p.uid]) { ctx.fillStyle = "#ef4444"; ctx.font = "800 10px system-ui"; ctx.fillText("STALLED", 8, top + 42); }
        
      });
      for (const q of R.parts) { ctx.globalAlpha = clamp(q.life / q.max, 0, 1); ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
      if (R.bannerT > 0) { ctx.globalAlpha = clamp(R.bannerT * 2, 0, 1); ctx.fillStyle = "#000a"; rr(ctx, W / 2 - 92, cv.h / 2 - 22, 184, 44, 12); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "900 20px system-ui"; ctx.textAlign = "center"; ctx.fillText(R.banner, W / 2, cv.h / 2 + 7); ctx.globalAlpha = 1; }
    };
    R.vel = {};
    loop(cv.c, (dt, time) => {
      let avg = 0;
      s.game.players.forEach((p, i) => {
        const u = p.uid, d = R.tgt[u] - R.pos[u], mv = Math.sign(d) * Math.min(Math.abs(d), Math.max(Math.abs(d) * 3.2, 1.2) * dt * (d > 0 ? 1 : 1.4));
        R.pos[u] += mv; R.vel[u] = Math.abs(mv) / dt * 6; avg = Math.max(avg, Math.abs(mv) / dt);
        R.spin[u] = Math.max(0, R.spin[u] - dt * 1.3); R.shake[u] = Math.max(0, R.shake[u] - dt * 2.2); R.flame[u] = Math.max(0, R.flame[u] - dt * 0.9);
        const cy = HD + i * LH + LH / 2, cx = px(R.pos[u]);
        if (R.vel[u] > 3 && Math.random() < 0.5) R.addParts(cx - 24, cy + rnd(-4, 4), 1, R.flame[u] > 0.3 ? ["#60a5fa", "#fff"] : ["#9ca3af", "#d1d5db"], 18, 0.5);
        if (R.heat[u] >= 3 || R.stalled[u]) if (Math.random() < 0.35) R.addParts(cx + 8, cy - 8, 1, ["#ccc", "#999"], 14, 0.9);
      });
      R.scroll += avg * dt * 40 * 0.6 + dt * 20; R.bannerT = Math.max(0, R.bannerT - dt);
      for (const q of R.parts) { q.x += q.vx * dt * 20; q.y += q.vy * dt * 20; q.life -= dt; } R.parts = R.parts.filter((q) => q.life > 0);
      R.skid.forEach((k) => { k.a -= dt * 0.08; }); R.skid = R.skid.filter((k) => k.a > 0);
      R.stirring = R.bannerT > 0;
      draw(cv.ctx, time);
    });
    $("#rc2g").onclick = (e) => {
      const b = e.target.closest(".rc2-g"), s2 = room();
      if (!b || b.disabled || !playing(s2) || ui.locked) return;
      ui.locked = true; HUB.send({ t: "gear", gear: b.dataset.g }); HUB.haptic("medium"); sfx("pop");
      document.querySelectorAll(".rc2-g").forEach((x) => x.classList.toggle("sel", x === b));
      $("#rc2m").textContent = "Locked in " + GEARS[b.dataset.g][1] + " — waiting for the others…";
    };
  }
  async function applyRace(s) {
    const ui = HUB.S.ui, g = s.game, lr = g.last_round, R = ui && ui.R;
    if (!R) return;
    const syncState = () => g.players.forEach((p) => { R.heat[p.uid] = p.heat; R.stalled[p.uid] = p.stalled; R.tgt[p.uid] = p.pos; });
    if (ui.first) { ui.first = false; if (lr) ui.lastSeq = lr.seq; g.players.forEach((p) => { R.pos[p.uid] = p.pos; }); syncState(); }
    else if (lr && lr.seq > ui.lastSeq) {
      ui.lastSeq = lr.seq; ui.locked = false; sfx("roll"); HUB.haptic("light");
      R.banner = "ROUND " + lr.round; R.bannerT = 1.1;
      g.players.forEach((p) => { const m = lr.moves[p.uid]; if (m && m.gear === "nitro") R.flame[p.uid] = 1; else if (m && m.gear === "boost") R.flame[p.uid] = 0.45; R.tgt[p.uid] = Math.min(g.length, (lr.pos[p.uid] != null ? lr.pos[p.uid] : p.pos)); });
      const idx = (u) => g.players.findIndex((p) => p.uid === u), HD = 34, LH = 70;
      // first show the "gear" move, then the events (oil spin, bump shake, stall smoke)
      g.players.forEach((p) => { const m = lr.moves[p.uid]; if (m && m.gear !== "stall") R.tgt[p.uid] = Math.min(g.length, R.pos[p.uid] + m.gain); });
      tone(180, 0.5, "sawtooth", 0.12, 0, 60);
      await sleep(900);
      const msgs = [];
      for (const e of lr.events) {
        const u = e.uid, nm = u === s.you ? "You" : K().nameOf(s, u);
        if (e.e === "oil") { R.spin[u] = 1; R.skid.push({ lane: idx(u), x: x0w(R) , a: 0.5, o: rnd(-2, 2) }); sfx("miss"); msgs.push(nm + " hit oil 🛢️"); }
        if (e.e === "bump") { R.shake[u] = 1; sfx("hit"); HUB.haptic("medium"); const cx = R.cv.w / 2; R.addParts(cx, HD + idx(u) * LH + LH / 2, 14, ["#ffd24a", "#fff"], 30, 0.6); msgs.push(nm + " got bumped 💥"); }
        if (e.e === "stall") msgs.push(nm + " stalled 🥵");
        if (e.e === "overheat") { sfx("bad"); msgs.push(nm + " overheated 🔥"); }
      }
      syncState();
      $("#rc2m").textContent = msgs.join(" · ") || "Round " + lr.round;
      await sleep(msgs.length ? 900 : 250);
    } else syncState();
    const me = playing(s), ok = me && s.status === "playing" && !g.picked[s.you];
    if (ok) { ui.locked = false; document.querySelectorAll(".rc2-g").forEach((x) => x.classList.remove("sel")); }
    const mineP = g.players.find((p) => p.uid === s.you);
    document.querySelectorAll(".rc2-g").forEach((b) => { b.disabled = !ok || (mineP && mineP.stalled); });
    $("#rc2g").classList.toggle("hidden", !me);
    if (me && mineP && mineP.stalled && ok) $("#rc2m").textContent = "🥵 Engine stalled — you lose this round (tap any gear to continue)";
    K().updateBar(ui, s, (uid) => ({ score: g.players.find((p) => p.uid === uid).pos + "/" + g.length }));
    K().setHint(me ? (g.picked[s.you] ? "Waiting for other drivers…" : "Heat 4 = stall! Nitro is fast but hot") : "👀 Watching the race");
  }
  function x0w(R) { return R.cv.w / 2; }
  HUB.UI.race = { build: buildRace, apply: applyRace };

  /* =================================== DOMINOES CHAIN =================================== */
  const PIP = { 0: [], 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  function drawTile(ctx, x, y, w, h, a, b, opts) {
    opts = opts || {}; ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = "#0006"; rr(ctx, 2, 3, w, h, 5); ctx.fill();
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#fffdf3"); g.addColorStop(1, "#e7ddb8"); ctx.fillStyle = g; rr(ctx, 0, 0, w, h, 5); ctx.fill();
    ctx.strokeStyle = opts.glow ? "#ffd24a" : "#b9ad82"; ctx.lineWidth = opts.glow ? 2.4 : 1; ctx.stroke();
    ctx.strokeStyle = "#8c8160"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(w / 2, 4); ctx.lineTo(w / 2, h - 4); ctx.stroke();
    const pip = (cx, cy, n) => { const s = h * 0.23; for (const [px, py] of PIP[n]) { const rg = ctx.createRadialGradient(cx + px * s - 1, cy + py * s - 1, 0.5, cx + px * s, cy + py * s, h * 0.12); rg.addColorStop(0, "#555"); rg.addColorStop(1, "#111"); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx + px * s, cy + py * s, h * 0.1, 0, 7); ctx.fill(); } };
    pip(w * 0.25, h / 2, a); pip(w * 0.75, h / 2, b);
    ctx.restore();
  }
  function paintChain(s) {
    const host = $("#dmchain"), g = s.game, ui = HUB.S.ui;
    if (!host) return;
    host.classList.add("dm2");
    const TWd = 52, TH = 28, GAP = 3, W = Math.min(host.clientWidth || 360, 460), per = Math.max(3, Math.floor((W - 24 + GAP) / (TWd + GAP)));
    const rows = Math.max(1, Math.ceil(g.chain.length / per)), H = Math.max(96, rows * (TH + 12) + 40), dpr = Math.min(2, window.devicePixelRatio || 1);
    let c = host.querySelector("canvas");
    if (!c) { host.innerHTML = ""; c = document.createElement("canvas"); host.appendChild(c); }
    c.width = W * dpr; c.height = H * dpr; c.style.width = W + "px"; c.style.height = H + "px";
    const ctx = c.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const felt = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W * 0.7); felt.addColorStop(0, "#1f8a4c"); felt.addColorStop(1, "#0b4a27"); ctx.fillStyle = felt; ctx.fillRect(0, 0, W, H);
    if (!g.chain.length) { ctx.fillStyle = "#ffffffaa"; ctx.font = "700 14px system-ui"; ctx.textAlign = "center"; ctx.fillText("Play any tile to start the chain", W / 2, H / 2 + 5); return; }
    const pos = []; g.chain.forEach(([a, b], i) => { const r = Math.floor(i / per), k = i % per, rev = r % 2 === 1, rowN = Math.min(per, g.chain.length - r * per), startX = (W - (rowN * TWd + (rowN - 1) * GAP)) / 2, col = rev ? (rowN - 1 - k) : k; pos.push({ x: startX + col * (TWd + GAP), y: 22 + r * (TH + 12), a: rev ? b : a, b: rev ? a : b, dbl: a === b }); });
    const last = g.last_move && g.last_move.kind === "play" ? g.chain.length - 1 : -1;
    const t0 = ui.chainAnim && ui.chainAnim.seq === (g.last_move && g.last_move.seq) ? ui.chainAnim.t0 : null;
    const age = t0 ? (performance.now() - t0) / 1000 : 9;
    pos.forEach((p, i) => { const isNew = i === last && age < 0.5, sc = isNew ? 0.6 + 0.4 * Math.min(1, age / 0.25) : 1, off = isNew ? -26 * (1 - Math.min(1, age / 0.25)) : 0; ctx.save(); ctx.translate(p.x + TWd / 2, p.y + TH / 2 + off); ctx.scale(sc, sc); drawTile(ctx, -TWd / 2, -TH / 2, TWd, TH, p.a, p.b, { glow: i === last && age < 1.5 }); ctx.restore(); });
    // open end badges (what you must match)
    const first = g.chain[0][0], lastv = g.chain[g.chain.length - 1][1], lp = pos[pos.length - 1], fp = pos[0];
    const badge = (x, y, v, t) => { ctx.fillStyle = "#ffd24a"; ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fill(); ctx.fillStyle = "#222"; ctx.font = "900 12px system-ui"; ctx.textAlign = "center"; ctx.fillText(v, x, y + 4); ctx.fillStyle = "#ffffffaa"; ctx.font = "700 8px system-ui"; ctx.fillText(t, x, y - 13); };
    badge(fp.x + TWd / 2, 11, first, "LEFT"); badge(lp.x + TWd / 2, lp.y + TH + 13, lastv, "RIGHT");
    if (age < 0.6 && !ui.chainRaf) { ui.chainRaf = true; requestAnimationFrame(function f() { ui.chainRaf = false; const s2 = room(); if (s2 && s2.game === g) paintChain(s2); }); }
  }
  const DM = HUB.UI.dominoes;
  if (DM) {
    const orig = DM.apply;
    DM.apply = function (s) {
      const ui = HUB.S.ui, lm = s.game.last_move;
      if (!ui.first && lm && lm.seq > (ui.lastSeq || 0) && lm.kind === "play") ui.chainAnim = { seq: lm.seq, t0: performance.now() };
      const r = orig(s); paintChain(s); return r;
    };
  }
})();
