/* Slingshot Siege (own physics: phys2d.js + siege_core.js) and Hill Cycle (own spring-bike physics).
   All art/code original: no third-party characters or assets. */
(function () {
  const HUB = window.HUB, A = HUB.arc, games = A.games, mk = A.mk;
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sky = (ctx, w, h, a, b) => { const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); };

  /* =================================== SLINGSHOT SIEGE =================================== */
  games.siege = mk("siege", "🎯 Slingshot Siege", 340, 520, (a) => {
    const P2 = window.P2, S = window.SIEGE, G = S.GROUND_Y, SL = S.SLING;
    const sc = a.w / 17, yoff = a.h * 0.8 - G * sc;
    let world, L, level = 0, score = 0, birdsLeft = [], cur = null, phase = "aim", camX = 0, camT = 0, drag = null, parts = [], texts = [], idleT = 0, flyT = 0;
    let banner = "", bannerT = 0, ended = false, clearT = 0, hint = 4, trail = [], shakeT = 0, seed = (Math.random() * 1e6) | 0, nextWait = 0, evs = [];
    const TYPES = { red: { col: "#e5483a", r: 0.42, d: 1.4, tip: "SLAM" }, blue: { col: "#3aa0ff", r: 0.34, d: 1.1, tip: "SPLIT" }, yellow: { col: "#ffd02a", r: 0.4, d: 1.3, tip: "BOOST" }, bomb: { col: "#35363f", r: 0.5, d: 2.2, tip: "BLAST" } };
    const hud = () => a.hud(`🎯 ${score}   Lv ${level + 1}   ${birdsLeft.map((t) => "●").join("") || "–"}`);
    const w2s = (x, y) => [(x - camX) * sc, y * sc + yoff];
    const loadLevel = () => {
      world = new P2.World({ g: 10, iter: 14 }); window.__siege = world; L = S.build(world, level, seed);
      world.onContact = (arb) => S.applyDamage(world, arb, evs);
      birdsLeft = L.birds.slice(); cur = null; phase = "aim"; camX = 0; camT = 0; parts = []; trail = []; idleT = 0; clearT = 0; nextWait = 0.4;
      S.settle(world, 150);                                          // let the fort settle before play
      evs.length = 0; hud(); loadBird();
    };
    const loadBird = () => { const t = birdsLeft[0]; cur = t ? { type: t, pos: [SL[0], SL[1]], body: null } : null; phase = cur ? "aim" : "settle"; hud(); };
    const addBird = (type, x, y, vx, vy) => {
      const T = TYPES[type], b = world.add(new P2.Body({ x, y, circle: T.r, density: T.d, friction: 0.6, rest: 0.25, data: { bird: true, type, used: false, age: 0 } }));
      b.vel = [vx, vy]; return b;
    };
    const dust = (x, y, col, n, sp) => { for (let i = 0; i < n; i++) { const an = rnd(0, 6.28), v = rnd(0.5, 1) * (sp || 4); parts.push({ x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v - 2, life: rnd(0.5, 1.1), col, s: rnd(0.08, 0.2), rot: rnd(0, 6), vr: rnd(-8, 8), shard: Math.random() < 0.6 }); } };
    const floatText = (t, x, y, col) => texts.push({ t, x, y, life: 1.1, col: col || "#fff" });
    const kill = (b) => {
      if (b.dead) return; const e = b.data.enemy, [x, y] = b.pos;
      world.remove(b);
      if (e) { score += 10; floatText("+10", x, y - 1, "#9dff8a"); dust(x, y, "#5bd16a", 16, 6); a.sfx("good"); a.shake(5); L.enemies = L.enemies.filter((q) => q !== b); }
      else { score += 1; dust(x, y, S.MAT[b.data.mat].col, 7, 5); a.sfx("pop"); }
      hud();
    };
    const useAbility = () => {
      const b = cur && cur.body; if (!b || b.dead || b.data.used || phase !== "fly") return; b.data.used = true;
      const t = b.data.type, [vx, vy] = b.vel;
      if (t === "blue") { const sp = Math.hypot(vx, vy), an = Math.atan2(vy, vx); [-0.3, 0.3].forEach((d) => addBird("blue", b.pos[0], b.pos[1], Math.cos(an + d) * sp, Math.sin(an + d) * sp)); a.sfx("good"); }
      else if (t === "yellow") { b.vel = [vx * 1.9, vy * 1.9]; a.sfx("win"); for (let i = 0; i < 10; i++) trail.push({ x: b.pos[0] - i * 0.12, y: b.pos[1], life: 0.8, c: "#fff6a8" }); }
      else if (t === "red") { b.vel = [vx * 0.3, 15]; a.sfx("hit"); }
      else if (t === "bomb") boom(b);
    };
    const boom = (b) => { const [x, y] = b.pos; S.blast(world, [x, y], 3.6, 34, evs); dust(x, y, "#ffb347", 36, 10); dust(x, y, "#555", 18, 7); a.sfx("hit"); a.shake(14); world.remove(b); b.data.boomed = true; };
    const launch = () => {
      const dx = SL[0] - cur.pos[0], dy = SL[1] - cur.pos[1], pull = Math.hypot(dx, dy);
      if (pull < 0.35) { cur.pos = [SL[0], SL[1]]; return; }
      cur.body = addBird(cur.type, cur.pos[0], cur.pos[1], dx * 9.4, dy * 9.4); birdsLeft.shift(); phase = "fly"; flyT = 0; idleT = 0; hint = 0;
      a.sfx("turn"); a.tone(260 + pull * 90, 0.18, "triangle", 0.12); hud();
    };
    loadLevel();
    return {
      down(x, y) {
        if (ended) return;
        if (phase === "fly") return useAbility();
        if (phase !== "aim" || !cur) return;
        const wx = x / sc + camX, wy = (y - yoff) / sc;
        if (Math.hypot(wx - cur.pos[0], wy - cur.pos[1]) < 2.2) drag = true;
      },
      move(x, y) {
        if (!drag || phase !== "aim") return;
        let wx = x / sc + camX, wy = (y - yoff) / sc, dx = wx - SL[0], dy = wy - SL[1], d = Math.hypot(dx, dy);
        if (d > 2.7) { dx *= 2.7 / d; dy *= 2.7 / d; }
        if (SL[1] + dy > G - 0.5) dy = G - 0.5 - SL[1];
        cur.pos = [SL[0] + dx, SL[1] + dy];
      },
      up() { if (drag) { drag = false; if (phase === "aim") launch(); } },
      key(k) { if (k === " ") useAbility(); },
      update(dt) {
        if (ended) return;
        bannerT = Math.max(0, bannerT - dt); hint = Math.max(0, hint - dt * 0.2);
        for (let i = 0; i < 2; i++) { world.step(dt / 2); }
        // damage events -> destroy
        for (const e of evs) { if (e.dmg > 6) { dust(e.pos[0], e.pos[1], "#ffffff", 1, 2); } if (e.dmg > 14) { a.shake(Math.min(8, e.dmg / 4)); a.sfx("hit"); } }
        evs.length = 0;
        for (const b of [...world.bodies]) {
          if (b.dead || b.invMass === 0) continue;
          if (b.hp !== Infinity && b.hp <= 0) kill(b);
          else if (b.pos[1] > 22 || b.pos[0] > 70 || b.pos[0] < -10) { if (b.data.enemy) { score += 5; L.enemies = L.enemies.filter((q) => q !== b); hud(); } world.remove(b); }
          else if (b.data.bird) { b.data.age += dt; if (b.data.type === "bomb" && b.data.used === false && b.data.age > 3.2) { b.data.used = true; boom(b); } }
        }
        // particles
        for (const p of parts) { p.vy += 10 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt; }
        parts = parts.filter((p) => p.life > 0 && p.y < 16);
        for (const t of texts) { t.life -= dt; t.y -= dt * 1.2; } texts = texts.filter((t) => t.life > 0);
        for (const t of trail) t.life -= dt * 1.4; trail = trail.filter((t) => t.life > 0);
        // camera
        let tx = 0;
        if (phase === "fly" && cur && cur.body && !cur.body.dead) tx = clamp(cur.body.pos[0] - 6, 0, 14);
        else if (phase === "fly") { const bs = world.bodies.filter((b) => b.data.bird); if (bs.length) tx = clamp(Math.max(...bs.map((b) => b.pos[0])) - 6, 0, 14); }
        else if (phase === "settle") { const f = world.bodies.filter((b) => b.data.block || b.data.enemy); tx = f.length ? clamp(f.reduce((q, b) => q + b.pos[0], 0) / f.length - 8, 0, 14) : 0; }
        camX += (tx - camX) * Math.min(1, dt * 3.2);
        // phase logic
        const birds = world.bodies.filter((b) => b.data.bird);
        if (phase === "fly") {
          flyT += dt;
          for (const b of birds) if (!b.dead && Math.hypot(b.vel[0], b.vel[1]) > 4 && Math.random() < 0.5) trail.push({ x: b.pos[0], y: b.pos[1], life: 0.7, c: TYPES[b.data.type].col });
          const moving = world.bodies.some((b) => b.invMass && (b.data.bird || b.data.block || b.data.enemy) && Math.hypot(b.vel[0], b.vel[1]) > 0.5 && b.pos[0] > -5);
          idleT = moving ? 0 : idleT + dt;
          if (!birds.length || idleT > 1.1 || flyT > 9) { for (const b of birds) { dust(b.pos[0], b.pos[1], TYPES[b.data.type].col, 6, 3); world.remove(b); } phase = "settle"; nextWait = 0.5; }
        } else if (phase === "settle") {
          nextWait -= dt;
          const calm = !world.bodies.some((b) => b.invMass && Math.hypot(b.vel[0], b.vel[1]) > 0.6);
          if (nextWait <= 0 && (calm || nextWait < -3)) {
            if (!L.enemies.length) { phase = "clear"; clearT = 0; const bonus = birdsLeft.length * 5; score += 20 + bonus; banner = `LEVEL CLEAR! +${20 + bonus}`; bannerT = 2.2; a.sfx("win"); hud(); for (let i = 0; i < 40; i++) dust(rnd(2, 15) + camX, rnd(2, 8), ["#ffd24a", "#ff6f91", "#6bd6ff"][i % 3], 1, 8); }
            else if (!birdsLeft.length) { ended = true; banner = "OUT OF BLOBBIES"; bannerT = 3; a.sfx("bad"); setTimeout(() => a.finish(score), 1100); }
            else loadBird();
          }
        } else if (phase === "clear") { clearT += dt; if (clearT > 2.3) { level++; seed = (Math.random() * 1e6) | 0; loadLevel(); } }
        else if (phase === "aim" && !cur) phase = "settle";
        if (phase === "fly" && !L.enemies.length) { /* all targets gone mid-flight: finish quickly */ idleT = Math.max(idleT, 0.7); }
      },
      draw(ctx) {
        sky(ctx, a.w, a.h, "#5aa9ff", "#bfe8ff");
        ctx.fillStyle = "#fff8c9"; ctx.beginPath(); ctx.arc(a.w - 60, 70, 26, 0, 7); ctx.fill(); ctx.fillStyle = "#fff8c933"; ctx.beginPath(); ctx.arc(a.w - 60, 70, 44, 0, 7); ctx.fill();
        const t = a.S.t;
        for (let i = 0; i < 5; i++) { const x = ((i * 120 + t * 6 - camX * 6) % (a.w + 140)) - 70; ctx.fillStyle = "#ffffffcc"; ctx.beginPath(); ctx.ellipse(x, 60 + (i % 3) * 38, 42, 13, 0, 0, 7); ctx.ellipse(x + 20, 52 + (i % 3) * 38, 28, 14, 0, 0, 7); ctx.fill(); }
        const hills = (col, base, amp, par, step) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, a.h); for (let x = 0; x <= a.w + step; x += step) ctx.lineTo(x, base - Math.abs(Math.sin((x + camX * par) / 70) * amp) - Math.sin((x + camX * par) / 31) * amp * 0.25); ctx.lineTo(a.w, a.h); ctx.fill(); };
        hills("#6fb98f", yoff + G * sc - 70, 60, 8, 12); hills("#4ea36f", yoff + G * sc - 25, 36, 18, 10);
        // ground
        const gy = G * sc + yoff;
        ctx.fillStyle = "#7a5a3a"; ctx.fillRect(0, gy, a.w, a.h - gy); ctx.fillStyle = "#58c24a"; ctx.fillRect(0, gy - 3, a.w, 9); ctx.fillStyle = "#3ea23a"; ctx.fillRect(0, gy + 5, a.w, 3);
        ctx.fillStyle = "#00000022"; for (let i = 0; i < 24; i++) ctx.fillRect(((i * 53 - camX * sc) % (a.w + 20) + a.w + 20) % (a.w + 20), gy + 14 + (i % 4) * 14, 14, 5);
        // slingshot back
        const [sx, sy] = w2s(SL[0], SL[1] + 0.2), post = (x, y0, y1, col, wd) => { ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); };
        const bandL = [sx - 9, sy - 18], bandR = [sx + 9, sy - 22];
        ctx.strokeStyle = "#5a3a1e"; ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(sx, sy + 70); ctx.lineTo(sx, sy + 10); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx, sy + 12); ctx.lineTo(bandL[0], bandL[1]); ctx.moveTo(sx, sy + 12); ctx.lineTo(bandR[0], bandR[1]); ctx.stroke();
        if (cur && phase === "aim") {
          const [bx, by] = w2s(cur.pos[0], cur.pos[1]);
          ctx.strokeStyle = "#2b1a0e"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(bandL[0], bandL[1]); ctx.lineTo(bx - 4, by); ctx.stroke();
          // aim dots
          const dx = SL[0] - cur.pos[0], dy = SL[1] - cur.pos[1];
          if (drag && Math.hypot(dx, dy) > 0.35) for (let i = 1; i < 16; i++) { const tt = i * 0.085, px = cur.pos[0] + dx * 9.4 * tt, py = cur.pos[1] + dy * 9.4 * tt + 5 * tt * tt; const [qx, qy] = w2s(px, py); if (qy > gy) break; ctx.fillStyle = `rgba(255,255,255,${0.9 - i * 0.05})`; ctx.beginPath(); ctx.arc(qx, qy, 3.2 - i * 0.1, 0, 7); ctx.fill(); }
        }
        // trail
        for (const q of trail) { const [x, y] = w2s(q.x, q.y); ctx.globalAlpha = Math.max(0, q.life); ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
        // bodies
        const drawBird = (type, x, y, r, rot, mood) => {
          const T = TYPES[type]; ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
          ctx.fillStyle = T.col; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
          ctx.fillStyle = "#ffffff38"; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.35, r * 0.45, 0, 7); ctx.fill();
          if (type !== "bomb") { ctx.fillStyle = "#ffffffcc"; ctx.beginPath(); ctx.ellipse(r * 0.1, r * 0.45, r * 0.6, r * 0.38, 0, 0, 7); ctx.fill(); }
          ctx.strokeStyle = T.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-r * 0.1, -r); ctx.quadraticCurveTo(-r * 0.2, -r * 1.5, r * 0.25, -r * 1.35); ctx.stroke();    // tuft
          ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(r * 0.28, -r * 0.1, r * 0.28, 0, 7); ctx.arc(r * 0.72, -r * 0.05, r * 0.24, 0, 7); ctx.fill();
          ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(r * 0.34, -r * 0.08, r * 0.12, 0, 7); ctx.arc(r * 0.74, -r * 0.03, r * 0.11, 0, 7); ctx.fill();
          ctx.strokeStyle = "#111"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(r * 0.0, -r * 0.42); ctx.lineTo(r * 0.55, -r * 0.2); ctx.moveTo(r * 1.0, -r * 0.4); ctx.lineTo(r * 0.55, -r * 0.2); ctx.stroke();
          if (type === "bomb") { ctx.strokeStyle = "#ffb347"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.3, -r * 1.35); ctx.stroke(); ctx.fillStyle = Math.sin(a.S.t * 18) > 0 ? "#ff5a3a" : "#ffd24a"; ctx.beginPath(); ctx.arc(r * 0.3, -r * 1.4, r * 0.18, 0, 7); ctx.fill(); }
          ctx.restore();
        };
        for (const b of world.bodies) {
          if (b.data.ground) continue;
          const [x, y] = w2s(b.pos[0], b.pos[1]);
          if (x < -90 || x > a.w + 90) continue;
          ctx.save(); ctx.translate(x, y); ctx.rotate(b.rot);
          if (b.data.block) {
            const m = b.data.mat, w = b.hw * 2 * sc, h = b.hh * 2 * sc, hurt = 1 - clamp(b.hp / (S.MAT[m].hp * (0.6 + 0.4 * Math.min(b.hw * 2, b.hh * 2) / 0.5)), 0, 1);
            ctx.fillStyle = "#0003"; ctx.fillRect(-w / 2 + 2, -h / 2 + 3, w, h);
            ctx.fillStyle = S.MAT[m].col; ctx.fillRect(-w / 2, -h / 2, w, h);
            ctx.fillStyle = m === "ice" ? "#ffffff66" : "#ffffff22"; ctx.fillRect(-w / 2, -h / 2, w, Math.min(5, h / 3));
            ctx.strokeStyle = m === "wood" ? "#8a5a2b" : m === "stone" ? "#6b747d" : "#6bbfe6"; ctx.lineWidth = 2; ctx.strokeRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);
            if (m === "wood") { ctx.strokeStyle = "#a8703a"; ctx.lineWidth = 1; for (let i = 1; i < 4; i++) { const f = -h / 2 + h * i / 4; if (w > h) { ctx.beginPath(); ctx.moveTo(-w / 2 + 3, f); ctx.lineTo(w / 2 - 3, f); ctx.stroke(); } else { const g = -w / 2 + w * i / 4; ctx.beginPath(); ctx.moveTo(g, -h / 2 + 3); ctx.lineTo(g, h / 2 - 3); ctx.stroke(); } } }
            if (m === "stone") { ctx.fillStyle = "#00000018"; ctx.fillRect(-w / 4, -h / 4, w / 6, h / 6); ctx.fillRect(w / 6, 0, w / 8, h / 5); }
            if (hurt > 0.35) { ctx.strokeStyle = "#0008"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-w / 4, -h / 2); ctx.lineTo(0, 0); ctx.lineTo(w / 5, h / 2); if (hurt > 0.65) { ctx.moveTo(0, 0); ctx.lineTo(w / 2, -h / 4); } ctx.stroke(); }
          } else if (b.data.enemy) {
            const r = b.r * sc, hurt = b.hp < 5;
            ctx.fillStyle = "#4fc65b"; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.fillStyle = "#7fe58a"; ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.3, r * 0.5, 0, 7); ctx.fill();
            ctx.strokeStyle = "#2f8c3a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
            ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.1, r * 0.26, 0, 7); ctx.arc(r * 0.35, -r * 0.1, r * 0.26, 0, 7); ctx.fill(); ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.08, r * 0.1, 0, 7); ctx.arc(r * 0.4, -r * 0.08, r * 0.1, 0, 7); ctx.fill();
            ctx.strokeStyle = "#1c5a24"; ctx.lineWidth = 2; ctx.beginPath(); if (hurt) { ctx.arc(0, r * 0.55, r * 0.22, Math.PI, 0); } else { ctx.arc(0, r * 0.22, r * 0.3, 0.2, Math.PI - 0.2); } ctx.stroke();
            ctx.fillStyle = "#6b7a8a"; ctx.beginPath(); ctx.arc(0, -r * 0.45, r * 0.62, Math.PI, 0); ctx.fill();      // little helmet
          } else if (b.data.bird) drawBird(b.data.type, 0, 0, b.r * sc, 0);
          ctx.restore();
        }
        if (cur && phase === "aim") { const [bx, by] = w2s(cur.pos[0], cur.pos[1]); drawBird(cur.type, bx, by, TYPES[cur.type].r * sc, 0); ctx.strokeStyle = "#2b1a0e"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(bandR[0], bandR[1]); ctx.lineTo(bx + 4, by); ctx.stroke(); }
        // queue preview
        birdsLeft.slice(cur && phase === "aim" ? 1 : 0).forEach((t, i) => { const px = 18 + i * 22, py = G * sc + yoff - 8; drawBird(t, px, py, 8, 0); });
        post(sx + 10, sy + 6, sy + 70, "#7a4a22", 9);
        ctx.strokeStyle = "#7a4a22"; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(sx + 10, sy + 8); ctx.lineTo(bandR[0], bandR[1]); ctx.stroke();
        // particles / texts
        for (const p of parts) { const [x, y] = w2s(p.x, p.y); ctx.globalAlpha = clamp(p.life, 0, 1); ctx.fillStyle = p.col; if (p.shard) { ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.fillRect(-p.s * sc / 2, -p.s * sc / 4, p.s * sc, p.s * sc / 2); ctx.restore(); } else { ctx.beginPath(); ctx.arc(x, y, p.s * sc * 1.4, 0, 7); ctx.fill(); } } ctx.globalAlpha = 1;
        ctx.font = "800 16px system-ui"; ctx.textAlign = "center";
        for (const t of texts) { const [x, y] = w2s(t.x, t.y); ctx.globalAlpha = clamp(t.life, 0, 1); ctx.fillStyle = "#000a"; ctx.fillText(t.t, x + 1, y + 1); ctx.fillStyle = t.col; ctx.fillText(t.t, x, y); } ctx.globalAlpha = 1;
        if (hint > 0 && phase === "aim") { ctx.fillStyle = "#000a"; ctx.beginPath(); ctx.roundRect(14, a.h - 56, a.w - 28, 40, 12); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "600 13px system-ui"; ctx.fillText("Drag the blobby back & release · tap mid-air for its power", a.w / 2, a.h - 31); }
        if (phase === "fly" && cur && cur.body && !cur.body.data.used) { ctx.fillStyle = "#000a"; ctx.beginPath(); ctx.roundRect(a.w / 2 - 54, 12, 108, 26, 13); ctx.fill(); ctx.fillStyle = TYPES[cur.type].col; ctx.font = "800 12px system-ui"; ctx.fillText(`TAP → ${TYPES[cur.type].tip}`, a.w / 2, 30); }
        if (bannerT > 0) { ctx.globalAlpha = clamp(bannerT, 0, 1); ctx.font = "900 28px system-ui"; ctx.fillStyle = "#000b"; ctx.fillText(banner, a.w / 2 + 2, 192); ctx.fillStyle = "#ffd24a"; ctx.fillText(banner, a.w / 2, 190); ctx.globalAlpha = 1; }
      },
    };
  });

  /* =================================== HILL CYCLE =================================== */
  games.hillcycle = mk("hillcycle", "🚴 Hill Cycle", 340, 520, (a) => {
    const SC = 30, RW = 0.36, L = 1.12, GRAV = 9.8;
    // terrain (y up, metres): flat start, rolling hills that grow, kickers with a drop behind them
    const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
    const kickers = []; for (let k = 0; k < 40; k++) kickers.push(55 + k * 52 + (k * 37 % 17));
    const H = (x) => {
      const d = Math.max(0, x - 10), amp = Math.min(3.4, 0.35 + d * 0.011);
      let h = amp * (0.9 * Math.sin(d * 0.105 + 0.5) + 0.55 * Math.sin(d * 0.231 + 1.3) + 0.25 * Math.sin(d * 0.47)) * smooth(10, 26, x);
      for (const kx of kickers) { if (x > kx - 4 && x < kx + 0.3) h += 1.5 * smooth(kx - 4, kx - 0.2, x) * (x < kx ? 1 : 0); }
      return h;
    };
    const dH = (x) => (H(x + 0.05) - H(x - 0.05)) / 0.1;
    let R = { x: 2, y: H(2) + RW, vx: 0, vy: 0, ang: 0 }, F = { x: 2 + L, y: H(2 + L) + RW, vx: 0, vy: 0, ang: 0 };
    let throttle = 0, brake = false, stamina = 100, coins = 0, over = false, crashT = 0, t0 = 0, maxX = 0, camX = 0, camY = 0, airT = 0, spin = 0, lastPitch = 0, flips = 0, stuck = 0, msg = "", msgT = 0, bonus = 0, parts = [], crank = 0, onGround = false, head = [0, 0], tilt = 0;
    const items = [];
    for (let x = 18; x < 2600; x += 5.5 + (x * 7 % 4)) items.push({ x, kind: Math.floor(x) % 9 === 0 ? "drink" : "coin", got: false });
    const hud = () => a.hud(`🚴 ${Math.floor(maxX - 2)}m   🪙 ${coins}   ⚡ ${Math.round(stamina)}%`);
    const say = (t) => { msg = t; msgT = 1.3; };
    const puff = (x, y, n, col) => { for (let i = 0; i < n; i++) parts.push({ x, y, vx: rnd(-1.5, 1.5), vy: rnd(0.2, 1.6), life: rnd(0.4, 0.9), s: rnd(0.05, 0.14), col: col || "#d9c29a" }); };
    const ctl = { l: false, r: false };
    const setCtl = (x, down) => { if (x < a.w / 2) ctl.l = down; else ctl.r = down; };
    const holdKeys = {};
    const wheelStep = (w, dt, driven) => {
      w.vy -= GRAV * dt; w.x += w.vx * dt; w.y += w.vy * dt;
      const s = dH(w.x), ny = 1 / Math.sqrt(1 + s * s), nx = -s * ny, h = H(w.x), pen = RW - (w.y - h) * ny;
      if (pen > 0) {
        w.x += nx * pen; w.y += ny * pen;
        const vn = w.vx * nx + w.vy * ny; if (vn < 0) { w.vx -= vn * nx; w.vy -= vn * ny; if (-vn > 4) puff(w.x, w.y - RW, 4); }
        const tx = ny, ty = s * ny;                       // ground tangent (pointing +x)
        let vt = w.vx * tx + w.vy * ty;
        if (driven && throttle > 0) { const a0 = 6.6 * throttle * (stamina > 2 ? 1 : 0.3) * Math.max(0, 1 - vt / 17); vt += a0 * dt; if (Math.random() < 0.3 && vt < 8) puff(w.x, w.y - RW, 1); }
        if (brake) vt -= Math.sign(vt) * Math.min(Math.abs(vt), 11 * dt);
        vt -= vt * 0.012 * dt * 60 * 0.12;                // rolling resistance
        const vnn = w.vx * nx + w.vy * ny; w.vx = tx * vt + nx * vnn; w.vy = ty * vt + ny * vnn;
        w.contact = true; w.slope = s;
      } else w.contact = false;
      w.ang += (w.vx * ny + w.vy * s * ny) / RW * dt;
    };
    const hitHead = () => { const mx = (R.x + F.x) / 2, my = (R.y + F.y) / 2, px = (F.x - R.x) / L, py = (F.y - R.y) / L, qx = -py, qy = px; head = [mx + qx * 1.02 - px * 0.04, my + qy * 1.02 - py * 0.04]; return head[1] < H(head[0]) + 0.2; };
    const doCrash = () => { if (over) return; over = true; crashT = 0; a.sfx("bad"); a.shake(12); say("CRASH!"); puff(head[0], head[1], 20, "#ff8a65"); setTimeout(() => a.finish(Math.max(0, Math.floor(maxX - 2) + coins * 3 + bonus)), 1500); };
    return {
      down(x) { setCtl(x, true); }, up(x) { ctl.l = ctl.r = false; }, move() {},
      key(k) { /* arrow keys handled below */ },
      update(dt) {
        t0 += dt; msgT = Math.max(0, msgT - dt);
        if (over) { crashT += dt; R.vy -= GRAV * dt; }
        const kb = window.__hcKeys || {}; const left = ctl.l || kb.left, right = ctl.r || kb.right;
        throttle = right && !over ? 1 : 0; brake = left && !over;
        if (throttle && stamina > 0) stamina = Math.max(0, stamina - 7 * dt); else stamina = Math.min(100, stamina + 3.5 * dt);
        const sub = 6, h = dt / sub;
        for (let i = 0; i < sub; i++) {
          wheelStep(R, h, true); wheelStep(F, h, false);
          // rigid frame between axles
          for (let k = 0; k < 4; k++) { const dx = F.x - R.x, dy = F.y - R.y, d = Math.hypot(dx, dy) || 1, e = (d - L) / d * 0.5; R.x += dx * e; R.y += dy * e; F.x -= dx * e; F.y -= dy * e; }
          // velocity correction so axle velocities do not stretch the frame
          { const dx = F.x - R.x, dy = F.y - R.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, rv = (F.vx - R.vx) * ux + (F.vy - R.vy) * uy; R.vx += ux * rv / 2; R.vy += uy * rv / 2; F.vx -= ux * rv / 2; F.vy -= uy * rv / 2; }
          if (!over) {
            const airborne = !R.contact && !F.contact;
            const lean = (right ? 1 : 0) - (left ? 1 : 0);                  // gas = nose up in the air, brake = nose down
            if (lean) { const px = (F.x - R.x) / L, py = (F.y - R.y) / L, qx = -py, qy = px, tq = (airborne ? 7.5 : 3.2) * lean * h; F.vx += qx * tq; F.vy += qy * tq; R.vx -= qx * tq; R.vy -= qy * tq; }
            // gentle pitch damping so rotation stays controllable
            if (airborne) { const px = (F.x - R.x) / L, py = (F.y - R.y) / L, qx = -py, qy = px, rel = ((F.vx - R.vx) * qx + (F.vy - R.vy) * qy) / 2; F.vx -= qx * rel * 0.5 * h; F.vy -= qy * rel * 0.5 * h; R.vx += qx * rel * 0.5 * h; R.vy += qy * rel * 0.5 * h; }
          }
        }
        onGround = R.contact || F.contact;
        const pitch = Math.atan2(F.y - R.y, F.x - R.x);
        if (!onGround) { airT += dt; let dp = pitch - lastPitch; if (dp > Math.PI) dp -= 6.283; if (dp < -Math.PI) dp += 6.283; spin += dp; }
        else { if (airT > 0.9) { bonus += 6; say(`AIR TIME +6`); a.sfx("good"); } if (Math.abs(spin) > 5.6) { const n = Math.floor(Math.abs(spin) / 5.6); bonus += 25 * n; flips += n; say(spin > 0 ? `BACKFLIP +${25 * n}` : `FRONTFLIP +${25 * n}`); a.sfx("win"); a.burst(a.w / 2, a.h / 2, "#ffd24a", 24, 140); } airT = 0; spin = 0; }
        lastPitch = pitch; tilt += (pitch - tilt) * Math.min(1, dt * 12);
        if (!over && hitHead()) doCrash();
        if (!over && Math.abs(Math.cos(pitch)) < 0.05 && onGround && false) doCrash();
        maxX = Math.max(maxX, R.x);
        if (!over) {
          const sp = Math.hypot(R.vx, R.vy);
          if (sp < 0.35 && t0 > 2.5 && onGround) { stuck += dt; if (stuck > 3.2) { say("STUCK"); doCrash(); } } else stuck = 0;
          for (const it of items) { if (it.got || Math.abs(it.x - R.x) > 1) continue; const iy = H(it.x) + 1.25; if (Math.hypot(it.x - (R.x + F.x) / 2, iy - (R.y + F.y) / 2 - 0.3) < 0.9) { it.got = true; if (it.kind === "coin") { coins++; a.sfx("place"); } else { stamina = Math.min(100, stamina + 40); a.sfx("good"); say("+ENERGY"); } } }
          crank += (R.vx / RW) * dt * 0.6;
          if (Math.floor((R.x - 2) / 100) > (this._cp || 0)) { this._cp = Math.floor((R.x - 2) / 100); say(`${this._cp * 100} m!`); a.sfx("win"); bonus += 10; }
        }
        hud();
        const tx = (R.x + F.x) / 2 + 3.4, ty = (R.y + F.y) / 2;
        camX += (tx - camX) * Math.min(1, dt * 5); camY += (ty - camY) * Math.min(1, dt * 3);
        for (const p of parts) { p.vy -= 3 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; } parts = parts.filter((p) => p.life > 0);
      },
      draw(ctx) {
        const dist = maxX, dayT = clamp(dist / 900, 0, 1);
        const top = `rgb(${Math.round(90 + dayT * 120)},${Math.round(170 - dayT * 60)},${Math.round(255 - dayT * 120)})`, bot = `rgb(${Math.round(200 + dayT * 50)},${Math.round(232 - dayT * 60)},${Math.round(255 - dayT * 110)})`;
        sky(ctx, a.w, a.h, top, bot);
        const horizon = a.h * 0.55 + (camY) * 4;
        ctx.fillStyle = "#fff6c5"; ctx.beginPath(); ctx.arc(a.w * 0.78, 80 + dayT * 120, 24, 0, 7); ctx.fill();
        for (let i = 0; i < 4; i++) { const x = ((i * 150 - camX * 8 + a.S.t * 4) % (a.w + 200) + a.w + 200) % (a.w + 200) - 100; ctx.fillStyle = "#ffffffaa"; ctx.beginPath(); ctx.ellipse(x, 70 + (i % 2) * 40, 48, 13, 0, 0, 7); ctx.ellipse(x + 22, 62 + (i % 2) * 40, 30, 15, 0, 0, 7); ctx.fill(); }
        const ridge = (col, par, base, amp, f) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, a.h); for (let x = 0; x <= a.w + 8; x += 8) ctx.lineTo(x, horizon + base - Math.abs(Math.sin((x + camX * par * SC) / f)) * amp - Math.sin((x + camX * par * SC) / (f * 0.37)) * amp * 0.2); ctx.lineTo(a.w, a.h); ctx.fill(); };
        ridge("#8fb4d9", 0.12, -30, 90, 90); ridge("#6a9fc4", 0.25, 0, 60, 70); ridge("#4f8a6a", 0.5, 30, 40, 55);
        const X = (x) => (x - camX) * SC + a.w * 0.36, Y = (y) => a.h * 0.62 - (y - camY) * SC;
        // terrain
        ctx.beginPath(); ctx.moveTo(0, a.h);
        const x0 = camX - a.w * 0.36 / SC - 1, x1 = camX + a.w * 0.64 / SC + 1;
        for (let x = x0; x <= x1; x += 0.25) ctx.lineTo(X(x), Y(H(x)));
        ctx.lineTo(a.w + 10, a.h); ctx.closePath();
        const gg = ctx.createLinearGradient(0, a.h * 0.4, 0, a.h); gg.addColorStop(0, "#8a6a45"); gg.addColorStop(1, "#4a3622"); ctx.fillStyle = gg; ctx.fill();
        ctx.strokeStyle = "#5fcf55"; ctx.lineWidth = 7; ctx.lineJoin = "round"; ctx.beginPath(); for (let x = x0; x <= x1; x += 0.25) { const px = X(x), py = Y(H(x)); x === x0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); } ctx.stroke();
        ctx.strokeStyle = "#3da83a"; ctx.lineWidth = 2; ctx.beginPath(); for (let x = x0; x <= x1; x += 0.25) { const px = X(x), py = Y(H(x)) + 4; x === x0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); } ctx.stroke();
        ctx.fillStyle = "#00000018"; for (let x = Math.floor(x0); x < x1; x += 1.3) { ctx.fillRect(X(x), Y(H(x)) + 16 + ((x * 7) % 5) * 9, 12, 4); }
        // kicker markers + distance flags
        for (const kx of kickers) if (kx > x0 && kx < x1 + 2) { ctx.fillStyle = "#ffb300"; ctx.fillRect(X(kx - 3.6), Y(H(kx - 3.6)) - 8, 3, 8); ctx.fillStyle = "#e53935"; ctx.fillRect(X(kx - 3.6) + 3, Y(H(kx - 3.6)) - 8, 10, 6); }
        for (let m = 100; m < maxX + 40; m += 100) { const fx = m + 2; if (fx < x0 || fx > x1) continue; const px = X(fx), py = Y(H(fx)); ctx.fillStyle = "#fff"; ctx.fillRect(px, py - 60, 3, 60); ctx.fillStyle = "#ffd24a"; ctx.beginPath(); ctx.moveTo(px + 3, py - 60); ctx.lineTo(px + 46, py - 50); ctx.lineTo(px + 3, py - 40); ctx.fill(); ctx.fillStyle = "#3a2300"; ctx.font = "800 11px system-ui"; ctx.textAlign = "left"; ctx.fillText(m, px + 8, py - 46); }
        // items
        for (const it of items) { if (it.got || it.x < x0 || it.x > x1) continue; const px = X(it.x), py = Y(H(it.x) + 1.25) + Math.sin(a.S.t * 4 + it.x) * 3; if (it.kind === "coin") { const w = Math.abs(Math.cos(a.S.t * 4 + it.x)) * 8 + 2; ctx.fillStyle = "#ffd24a"; ctx.beginPath(); ctx.ellipse(px, py, w, 9, 0, 0, 7); ctx.fill(); ctx.strokeStyle = "#c79200"; ctx.lineWidth = 2; ctx.stroke(); } else { ctx.fillStyle = "#29b6f6"; ctx.beginPath(); ctx.roundRect(px - 7, py - 11, 14, 22, 4); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillRect(px - 4, py - 4, 8, 4); ctx.fillStyle = "#ff5252"; ctx.fillRect(px - 3, py - 15, 6, 4); } }
        // particles
        for (const p of parts) { ctx.globalAlpha = clamp(p.life, 0, 1); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), p.s * SC, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
        // bike
        const rx = X(R.x), ry = Y(R.y), fx = X(F.x), fy = Y(F.y), px = (F.x - R.x) / L, py = (F.y - R.y) / L, qx = -py, qy = px;
        const P = (u, v) => [X((R.x + F.x) / 2 + px * u + qx * v), Y((R.y + F.y) / 2 + py * u + qy * v)];
        const wheel = (cx, cy, ang) => { ctx.strokeStyle = "#1b1b1b"; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, RW * SC - 2, 0, 7); ctx.stroke(); ctx.strokeStyle = "#cfd8dc"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, RW * SC - 5.5, 0, 7); ctx.stroke(); ctx.strokeStyle = "#90a4ae"; ctx.lineWidth = 1; for (let i = 0; i < 8; i++) { const an = ang * -1 + i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(an) * (RW * SC - 5), cy - Math.sin(an) * (RW * SC - 5)); ctx.stroke(); } ctx.fillStyle = "#455a64"; ctx.beginPath(); ctx.arc(cx, cy, 2.4, 0, 7); ctx.fill(); };
        ctx.fillStyle = "#00000030"; ctx.beginPath(); ctx.ellipse((rx + fx) / 2, Y(H((R.x + F.x) / 2)) + 3, 40, 5, 0, 0, 7); ctx.fill();
        wheel(rx, ry, R.ang); wheel(fx, fy, F.ang);
        const bb = P(-0.05, 0.18), seat = P(-0.3, 0.72), head_ = P(0.42, 0.66), bar = P(0.5, 0.88), rA = [rx, ry], fA = [fx, fy];
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        const line = (pts, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); };
        line([rA, bb, head_, seat, bb], "#e53935", 3.2); line([rA, seat], "#e53935", 3); line([head_, fA], "#b0bec5", 3); line([head_, bar], "#37474f", 3);
        line([seat, P(-0.38, 0.76)], "#222", 5);
        // rider
        const hip = P(-0.28, 0.82), sh = P(0.1, 1.38), hd = P(0.2, 1.62), hand = P(0.52, 0.9);
        const cr = 0.17, pedal = [bb[0] + Math.cos(crank) * cr * SC, bb[1] + Math.sin(crank) * cr * SC], pedal2 = [bb[0] - Math.cos(crank) * cr * SC, bb[1] - Math.sin(crank) * cr * SC];
        const ik = (A_, B_, l1, l2, dir) => { const dx = B_[0] - A_[0], dy = B_[1] - A_[1]; let d = Math.hypot(dx, dy); d = Math.min(d, l1 + l2 - 0.5); const aa = Math.atan2(dy, dx), cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), an = aa + dir * Math.acos(cosA); return [A_[0] + Math.cos(an) * l1, A_[1] + Math.sin(an) * l1]; };
        const th = 0.44 * SC, shn = 0.42 * SC;
        const kneeB = ik(hip, pedal2, th, shn, -1), kneeA = ik(hip, pedal, th, shn, -1);
        line([hip, kneeB, pedal2], "#1a237e", 5); line([hip, kneeA, pedal], "#283593", 5);
        line([hip, sh], "#ffb300", 8); line([sh, ik(sh, hand, 0.3 * SC, 0.3 * SC, 1), hand], "#ffcc80", 4);
        ctx.fillStyle = "#ffcc80"; ctx.beginPath(); ctx.arc(hd[0], hd[1], 7, 0, 7); ctx.fill();
        ctx.fillStyle = "#e53935"; ctx.beginPath(); ctx.arc(hd[0], hd[1] - 1, 8, Math.PI * 1.05, Math.PI * 2.0); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillRect(hd[0] - 1, hd[1] - 9, 3, 4);
        // effects: speed lines
        const spd = Math.hypot(R.vx, R.vy);
        if (spd > 9) { ctx.strokeStyle = `rgba(255,255,255,${(spd - 9) / 14})`; ctx.lineWidth = 2; for (let i = 0; i < 7; i++) { const y = (i * 71 + a.S.t * 900) % a.h, x = (i * 53) % a.w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 34, y); ctx.stroke(); } }
        // HUD overlays
        ctx.fillStyle = "#0008"; ctx.beginPath(); ctx.roundRect(12, a.h - 30, 120, 12, 6); ctx.fill(); const g2 = ctx.createLinearGradient(12, 0, 132, 0); g2.addColorStop(0, "#ff7043"); g2.addColorStop(1, "#ffd54f"); ctx.fillStyle = g2; ctx.beginPath(); ctx.roundRect(12, a.h - 30, 120 * stamina / 100, 12, 6); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.font = "700 10px system-ui"; ctx.textAlign = "left"; ctx.fillText("ENERGY", 16, a.h - 21);
        ctx.fillStyle = "#ffffffaa"; ctx.font = "600 11px system-ui"; ctx.textAlign = "right"; ctx.fillText("◀ BRAKE / lean fwd    GAS / lean back ▶", a.w - 10, a.h - 20);
        if (t0 < 5) { ctx.fillStyle = "#000a"; ctx.beginPath(); ctx.roundRect(20, 80, a.w - 40, 44, 12); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "700 13px system-ui"; ctx.textAlign = "center"; ctx.fillText("Hold RIGHT to pedal · LEFT to brake", a.w / 2, 98); ctx.fillText("In the air: gas = lean back, brake = lean forward", a.w / 2, 116); }
        if (msgT > 0) { ctx.globalAlpha = clamp(msgT, 0, 1); ctx.font = "900 30px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#000b"; ctx.fillText(msg, a.w / 2 + 2, 172); ctx.fillStyle = "#ffd24a"; ctx.fillText(msg, a.w / 2, 170); ctx.globalAlpha = 1; }
      },
    };
  });
  addEventListener("keydown", (e) => { window.__hcKeys = window.__hcKeys || {}; if (e.key === "ArrowRight" || e.key === "d") window.__hcKeys.right = true; if (e.key === "ArrowLeft" || e.key === "a") window.__hcKeys.left = true; });
  addEventListener("keyup", (e) => { window.__hcKeys = window.__hcKeys || {}; if (e.key === "ArrowRight" || e.key === "d") window.__hcKeys.right = false; if (e.key === "ArrowLeft" || e.key === "a") window.__hcKeys.left = false; });
})();
