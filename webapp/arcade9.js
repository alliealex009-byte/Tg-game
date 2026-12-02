/* Batch 9: six physics arcade games on one small shared core (circle/segment collisions, rotating flippers).
   Plinko Drop, Air Hockey, Mini Golf, Pocket Pool, Pinball, Lunar Lander. All art and code original. */
(function () {
  const HUB = window.HUB, A = HUB.arc, games = A.games, mk = A.mk;
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const VW = 340, VH = 520;
  const sky = (ctx, a, b) => { const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); };
  const txt = (ctx, t, x, y, size, col, al) => { ctx.font = `800 ${size}px system-ui`; ctx.textAlign = al || "center"; ctx.fillStyle = col || "#fff"; ctx.fillText(t, x, y); };
  const glow = (ctx, col, blur) => { ctx.shadowColor = col; ctx.shadowBlur = blur; };
  const noglow = (ctx) => { ctx.shadowBlur = 0; };

  /* ---------- shared physics core ---------- */
  const PH = {
    /* push circle b (pos,vel,r) out of segment p-q and reflect. sv = surface velocity at contact (optional). Returns true on hit. */
    circSeg(b, ax, ay, bx, by, e, sv) {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
      const t = clamp(((b.x - ax) * dx + (b.y - ay) * dy) / l2, 0, 1), cx = ax + dx * t, cy = ay + dy * t;
      let nx = b.x - cx, ny = b.y - cy, d = Math.hypot(nx, ny);
      if (d >= b.r) return false;
      if (d < 1e-6) { const L = Math.sqrt(l2); nx = -dy / L; ny = dx / L; d = 0; } else { nx /= d; ny /= d; }
      b.x += nx * (b.r - d); b.y += ny * (b.r - d);
      const svx = sv ? sv[0] : 0, svy = sv ? sv[1] : 0, vn = (b.vx - svx) * nx + (b.vy - svy) * ny;
      if (vn < 0) { const j = -(1 + e) * vn; b.vx += j * nx; b.vy += j * ny; b.hitN = -vn; return true; }
      return false;
    },
    /* equal-ish mass circle/circle (m = mass ratio via .m), elastic restitution e */
    circCirc(a, b, e) {
      const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr || d2 === 0) return false;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ma = a.m || 1, mb = b.m || 1, ov = rr - d;
      const ia = a.fixed ? 0 : 1 / ma, ib = b.fixed ? 0 : 1 / mb, is = ia + ib || 1;
      a.x -= nx * ov * ia / is; a.y -= ny * ov * ia / is; b.x += nx * ov * ib / is; b.y += ny * ov * ib / is;
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (vn < 0) { const j = -(1 + e) * vn / is; a.vx -= j * ia * nx; a.vy -= j * ia * ny; b.vx += j * ib * nx; b.vy += j * ib * ny; a.hitN = b.hitN = -vn; return true; }
      return false;
    },
    /* keep circle inside rect [x0,y0,x1,y1] with restitution e */
    box(b, x0, y0, x1, y1, e) {
      let hit = false;
      if (b.x < x0 + b.r) { b.x = x0 + b.r; if (b.vx < 0) { b.vx *= -e; hit = true; } }
      if (b.x > x1 - b.r) { b.x = x1 - b.r; if (b.vx > 0) { b.vx *= -e; hit = true; } }
      if (b.y < y0 + b.r) { b.y = y0 + b.r; if (b.vy < 0) { b.vy *= -e; hit = true; } }
      if (b.y > y1 - b.r) { b.y = y1 - b.r; if (b.vy > 0) { b.vy *= -e; hit = true; } }
      return hit;
    },
  };
  window.PH9 = PH;
  const pointer = (a) => { const k = a.w / VW; return { k, X: (x) => x / k, Y: (y) => y / k }; };
  const begin = (ctx, a) => { ctx.save(); ctx.scale(a.w / VW, a.w / VW); };

  /* =========================== PLINKO DROP =========================== */
  games.plinko = mk("plinko", "🔮 Plinko Drop", VW, VH, (a) => {
    const R = 7, SLOTS = 7, SW = VW / SLOTS, VAL = [10, 4, 2, 1, 2, 4, 10], BY = 452;
    const pegs = []; for (let r = 0; r < 9; r++) { const n = r % 2 ? SLOTS : SLOTS + 1, off = r % 2 ? SW / 2 : 0; for (let i = 0; i < n; i++) pegs.push({ x: off + i * SW, y: 120 + r * 38, r: 5.5, glow: 0 }); }
    let balls = [], left = 10, score = 0, aimX = VW / 2, mult = 3, multT = 0, texts = [], slotFlash = new Array(SLOTS).fill(0), done = false, cool = 0;
    const hud = () => a.hud(`🔮 ${score}   balls ${left}`);
    hud();
    const drop = (x) => { if (left <= 0 || cool > 0 || balls.length >= 3) return; left--; cool = 0.35; balls.push({ x: clamp(x, 16, VW - 16), y: 62, vx: rnd(-8, 8), vy: 0, r: R, trail: [] }); a.sfx("turn"); hud(); };
    return {
      down(x) { aimX = x / (a.w / VW); drop(aimX); },
      move(x) { aimX = x / (a.w / VW); },
      update(dt) {
        cool -= dt; multT += dt; if (multT > 3.2) { multT = 0; mult = (mult + 1 + (Math.random() * 3 | 0)) % SLOTS; }
        for (let s = 0; s < 4; s++) {
          const h = dt / 4;
          for (const b of balls) {
            b.vy += 900 * h; b.x += b.vx * h; b.y += b.vy * h;
            if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.6; } if (b.x > VW - b.r) { b.x = VW - b.r; b.vx = -Math.abs(b.vx) * 0.6; }
            for (const p of pegs) if (PH.circCirc({ x: p.x, y: p.y, r: p.r, vx: 0, vy: 0, fixed: 1 }, b, 0.5)) { p.glow = 1; if (b.hitN > 60) { a.tone(520 + (p.x % 7) * 70 + b.hitN * 0.4, 0.05, "sine", 0.05); } }
            if (b.y > BY) for (let i = 1; i < SLOTS; i++) PH.circSeg(b, i * SW, BY, i * SW, VH, 0.35);
            if (b.y > BY && Math.random() < 0.0) b.vx *= 0.99;
          }
        }
        for (const b of balls) { b.trail.push([b.x, b.y]); if (b.trail.length > 9) b.trail.shift(); }
        for (const p of pegs) p.glow = Math.max(0, p.glow - dt * 3);
        for (let i = 0; i < SLOTS; i++) slotFlash[i] = Math.max(0, slotFlash[i] - dt * 2);
        for (const b of balls) if (b.y > VH - 18 && !b.in) {
          b.in = true; const i = clamp(Math.floor(b.x / SW), 0, SLOTS - 1), v = VAL[i] * (i === mult ? 2 : 1); score += v; slotFlash[i] = 1;
          texts.push({ t: "+" + v, x: i * SW + SW / 2, y: BY, life: 1.2 }); a.sfx(v >= 8 ? "win" : v >= 4 ? "good" : "pop"); if (v >= 8) { a.burst(i * SW + SW / 2, BY, "#ffd24a", 20, 160); a.shake(5); } hud();
        }
        balls = balls.filter((b) => !(b.in && b.y > VH + 20));
        for (const t of texts) { t.life -= dt; t.y -= dt * 40; } texts = texts.filter((t) => t.life > 0);
        if (!done && left <= 0 && !balls.length) { done = true; a.finish(score); }
      },
      draw(ctx) {
        begin(ctx, a); sky(ctx, "#1b1040", "#3a1670");
        for (let i = 0; i < SLOTS; i++) { const x = i * SW, f = slotFlash[i]; ctx.fillStyle = i === mult ? `rgba(255,210,60,${0.35 + f * 0.4})` : `rgba(255,255,255,${0.06 + f * 0.4})`; ctx.fillRect(x + 2, BY, SW - 4, VH - BY); txt(ctx, (i === mult ? "×2 " : "") + VAL[i], x + SW / 2, VH - 22, 17, VAL[i] >= 8 ? "#ffd24a" : "#fff"); }
        ctx.strokeStyle = "#ffffff55"; ctx.lineWidth = 3; for (let i = 1; i < SLOTS; i++) { ctx.beginPath(); ctx.moveTo(i * SW, BY); ctx.lineTo(i * SW, VH); ctx.stroke(); }
        for (const p of pegs) { glow(ctx, "#6bd6ff", p.glow * 16); ctx.fillStyle = p.glow > 0.05 ? "#ffffff" : "#8ec7ff"; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); } noglow(ctx);
        if (left > 0) { ctx.strokeStyle = "#ffffff44"; ctx.setLineDash([5, 6]); ctx.beginPath(); ctx.moveTo(aimX, 70); ctx.lineTo(aimX, 110); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = "#ffd24a"; ctx.beginPath(); ctx.arc(clamp(aimX, 16, VW - 16), 58, R, 0, 7); ctx.fill(); }
        for (const b of balls) { b.trail.forEach((q, i) => { ctx.globalAlpha = i / 14; ctx.fillStyle = "#ffd24a"; ctx.beginPath(); ctx.arc(q[0], q[1], R * i / 10, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1; glow(ctx, "#ffd24a", 12); ctx.fillStyle = "#ffe27a"; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); noglow(ctx); }
        for (const t of texts) { ctx.globalAlpha = Math.min(1, t.life); txt(ctx, t.t, t.x, t.y, 20, "#fff"); } ctx.globalAlpha = 1;
        txt(ctx, "tap to drop · the gold slot pays ×2", VW / 2, 26, 13, "#ffffffaa");
        ctx.restore();
      },
    };
  });

  /* =========================== AIR HOCKEY =========================== */
  games.airhockey = mk("airhockey", "🏒 Air Hockey", VW, VH, (a) => {
    const GW = 120, M = 14, PR = 26, UR = 15;
    const me = { x: VW / 2, y: VH - 90, r: PR, vx: 0, vy: 0, m: 6, tx: VW / 2, ty: VH - 90 }, ai = { x: VW / 2, y: 90, r: PR, vx: 0, vy: 0, m: 6 };
    const puck = { x: VW / 2, y: VH / 2, r: UR, vx: 0, vy: 0, m: 1 };
    let sc = [0, 0], timeLeft = 75, serve = 1, serveT = 0.9, trail = [], flash = 0, done = false, msg = "", msgT = 0;
    const hud = () => a.hud(`🏒 You ${sc[0]} – ${sc[1]} CPU   ⏱ ${Math.ceil(timeLeft)}`);
    const reset = (dir) => { puck.x = VW / 2; puck.y = VH / 2 + dir * 40; puck.vx = puck.vy = 0; serveT = 0.8; trail = []; };
    hud();
    const goalScored = (who) => {
      sc[who]++; flash = 1; a.sfx(who === 0 ? "win" : "bad"); a.shake(8); a.burst(VW / 2, who === 0 ? 4 : VH - 4, who === 0 ? "#6bff9a" : "#ff6b6b", 26, 200);
      msg = who === 0 ? "GOAL!" : "CPU SCORES"; msgT = 1.1; hud(); reset(who === 0 ? -1 : 1);
      if (sc[0] >= 5 || sc[1] >= 5) fin();
    };
    const fin = () => { if (done) return; done = true; const s = sc[0] * 20 + (sc[0] > sc[1] ? 40 : 0); msg = sc[0] > sc[1] ? "YOU WIN" : sc[0] === sc[1] ? "DRAW" : "CPU WINS"; msgT = 5; a.finish(s); };
    const paddleHit = (p) => {
      const dx = puck.x - p.x, dy = puck.y - p.y, d = Math.hypot(dx, dy), rr = p.r + puck.r;
      if (d >= rr || d === 0) return;
      const nx = dx / d, ny = dy / d; puck.x = p.x + nx * rr; puck.y = p.y + ny * rr;
      const rv = (puck.vx - p.vx) * nx + (puck.vy - p.vy) * ny;
      if (rv < 0) { puck.vx -= 1.9 * rv * nx; puck.vy -= 1.9 * rv * ny; const sp = Math.hypot(puck.vx, puck.vy); if (sp > 900) { puck.vx *= 900 / sp; puck.vy *= 900 / sp; } a.sfx("pop"); a.tone(300 + sp * 0.3, 0.06, "triangle", 0.08); }
    };
    return {
      down(x, y) { const k = a.w / VW; me.tx = x / k; me.ty = y / k; },
      move(x, y) { const k = a.w / VW; me.tx = x / k; me.ty = y / k; },
      update(dt) {
        if (done) { msgT -= dt; return; }
        timeLeft -= dt; msgT -= dt; flash = Math.max(0, flash - dt * 2); if (timeLeft <= 0) { timeLeft = 0; fin(); } if (Math.floor(timeLeft * 2) !== Math.floor((timeLeft + dt) * 2)) hud();
        if (serveT > 0) { serveT -= dt; }
        // player paddle: follow finger, limited speed, bottom half only
        const px = me.x, py = me.y, tx = clamp(me.tx, M + PR, VW - M - PR), ty = clamp(me.ty, VH / 2 + PR + 4, VH - M - PR), mv = 1100 * dt;
        let ddx = tx - me.x, ddy = ty - me.y, dd = Math.hypot(ddx, ddy); if (dd > mv) { ddx *= mv / dd; ddy *= mv / dd; } me.x += ddx; me.y += ddy; me.vx = (me.x - px) / dt; me.vy = (me.y - py) / dt;
        // AI paddle
        const ax0 = ai.x, ay0 = ai.y; let gx = VW / 2, gy = 70;
        if (puck.y < VH / 2 + 10 || Math.abs(puck.vy) < 40) { if (puck.y < ai.y - 6 && Math.abs(puck.x - ai.x) < 90) { gx = puck.x; gy = puck.y - 18; } else { gx = puck.x; gy = Math.min(puck.y - 30, 130); } if (puck.vy < 0 && puck.y > ai.y) { gx = puck.x + puck.vx * 0.1; gy = clamp(puck.y - 35, 40, 160); } }
        else { gx = clamp(puck.x + puck.vx * 0.12, VW / 2 - 80, VW / 2 + 80); gy = 64; }
        gx = clamp(gx, M + PR, VW - M - PR); gy = clamp(gy, M + PR, VH / 2 - PR - 2);
        const am = (330 + Math.min(120, sc[0] * 25)) * dt; let ex = gx - ai.x, ey = gy - ai.y, ed = Math.hypot(ex, ey); if (ed > am) { ex *= am / ed; ey *= am / ed; } ai.x += ex; ai.y += ey; ai.vx = (ai.x - ax0) / dt; ai.vy = (ai.y - ay0) / dt;
        // puck
        for (let s = 0; s < 3 && serveT <= 0; s++) {
          const h = dt / 3; puck.x += puck.vx * h; puck.y += puck.vy * h; puck.vx *= Math.pow(0.9992, h * 1000); puck.vy *= Math.pow(0.9992, h * 1000);
          paddleHit(me); paddleHit(ai);
          const inGoal = puck.x > VW / 2 - GW / 2 && puck.x < VW / 2 + GW / 2;
          if (puck.x < M + puck.r) { puck.x = M + puck.r; puck.vx = Math.abs(puck.vx) * 0.95; a.sfx("step"); } if (puck.x > VW - M - puck.r) { puck.x = VW - M - puck.r; puck.vx = -Math.abs(puck.vx) * 0.95; a.sfx("step"); }
          if (puck.y < M + puck.r && !inGoal) { puck.y = M + puck.r; puck.vy = Math.abs(puck.vy) * 0.95; a.sfx("step"); }
          if (puck.y > VH - M - puck.r && !inGoal) { puck.y = VH - M - puck.r; puck.vy = -Math.abs(puck.vy) * 0.95; a.sfx("step"); }
          if (puck.y < -puck.r) { goalScored(0); break; } if (puck.y > VH + puck.r) { goalScored(1); break; }
        }
        trail.push([puck.x, puck.y]); if (trail.length > 10) trail.shift();
      },
      draw(ctx) {
        begin(ctx, a); ctx.fillStyle = "#0b3b57"; ctx.fillRect(0, 0, VW, VH);
        ctx.fillStyle = "#0e5d86"; ctx.fillRect(M, M, VW - 2 * M, VH - 2 * M);
        ctx.strokeStyle = "#7fe1ff88"; ctx.lineWidth = 3; ctx.strokeRect(M, M, VW - 2 * M, VH - 2 * M);
        ctx.beginPath(); ctx.moveTo(M, VH / 2); ctx.lineTo(VW - M, VH / 2); ctx.stroke(); ctx.beginPath(); ctx.arc(VW / 2, VH / 2, 44, 0, 7); ctx.stroke();
        ctx.fillStyle = "#04202e"; ctx.fillRect(VW / 2 - GW / 2, 0, GW, M); ctx.fillRect(VW / 2 - GW / 2, VH - M, GW, M);
        if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.25})`; ctx.fillRect(0, 0, VW, VH); }
        trail.forEach((q, i) => { ctx.globalAlpha = i / 18; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(q[0], q[1], puck.r * i / 10, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
        const paddle = (p, c1, c2) => { ctx.fillStyle = "#0006"; ctx.beginPath(); ctx.arc(p.x + 3, p.y + 5, p.r, 0, 7); ctx.fill(); ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.55, 0, 7); ctx.fill(); ctx.fillStyle = "#fff5"; ctx.beginPath(); ctx.arc(p.x - 6, p.y - 7, 5, 0, 7); ctx.fill(); };
        paddle(ai, "#ff5a5a", "#c62828"); paddle(me, "#3fe08a", "#12a15a");
        glow(ctx, "#fff", 10); ctx.fillStyle = "#f4f4f4"; ctx.beginPath(); ctx.arc(puck.x, puck.y, puck.r, 0, 7); ctx.fill(); noglow(ctx); ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(puck.x, puck.y, puck.r * 0.45, 0, 7); ctx.fill();
        if (msgT > 0) { ctx.globalAlpha = Math.min(1, msgT); txt(ctx, msg, VW / 2, VH / 2 + 12, 34, "#fff"); ctx.globalAlpha = 1; }
        txt(ctx, `${sc[1]}`, 30, VH / 2 - 14, 22, "#ffffff77", "left"); txt(ctx, `${sc[0]}`, 30, VH / 2 + 34, 22, "#ffffff77", "left");
        ctx.restore();
      },
    };
  });

  /* =========================== MINI GOLF =========================== */
  games.minigolf = mk("minigolf", "⛳ Mini Golf", VW, VH, (a) => {
    const HOLES = 5, M = 22, BR = 7, HR = 12;
    let hole = 0, strokes = 0, score = 0, ball, cup, walls, tee, spinners, drag = null, sunk = 0, msg = "", msgT = 0, done = false, moving = false, trail = [], resetT = 0;
    const hud = () => a.hud(`⛳ Hole ${hole + 1}/${HOLES}   Strokes ${strokes}   Score ${score}`);
    const rectSegs = (x, y, w, h) => [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]];
    const build = () => {
      strokes = 0; sunk = 0; moving = false; trail = []; tee = [VW / 2 + rnd(-60, 60), VH - 70]; cup = [rnd(70, VW - 70), 70 + rnd(0, 20)];
      ball = { x: tee[0], y: tee[1], vx: 0, vy: 0, r: BR }; walls = rectSegs(M, M, VW - 2 * M, VH - 2 * M); spinners = [];
      const nb = Math.min(4, 1 + (hole >> 1) + (hole > 3 ? 1 : 0));
      for (let i = 0; i < nb; i++) { const w = rnd(60, 100), h = 14, x = rnd(M + 24, VW - M - 24 - w), y = 150 + i * (230 / nb) + rnd(-12, 12); if (Math.abs(x + w / 2 - tee[0]) < 40 && y > 360) continue; walls.push(...rectSegs(x, y, w, h)); }
      if (hole >= 2) spinners.push({ x: VW / 2 + rnd(-50, 50), y: 270 + rnd(-30, 20), len: 52, ang: rnd(0, 3), w: hole % 2 ? 1.6 : -1.9 });
      hud();
    };
    build();
    return {
      down(x, y) { if (moving || done || resetT > 0) return; const k = a.w / VW, bx = x / k, by = y / k; if (Math.hypot(bx - ball.x, by - ball.y) < 50) drag = { x: bx, y: by }; },
      move(x, y) { if (!drag) return; const k = a.w / VW; drag.x = x / k; drag.y = y / k; },
      up() {
        if (!drag) return; const dx = ball.x - drag.x, dy = ball.y - drag.y, d = Math.min(130, Math.hypot(dx, dy)); drag = null;
        if (d < 8) return; const p = d / 130, sp = 120 + p * 640, L = Math.hypot(dx, dy); ball.vx = dx / L * sp; ball.vy = dy / L * sp; strokes++; moving = true; a.sfx("pop"); a.tone(180 + p * 300, 0.1, "triangle", 0.1); hud();
      },
      update(dt) {
        if (done) return; msgT -= dt;
        for (const sp of spinners) sp.ang += sp.w * dt;
        if (resetT > 0) { resetT -= dt; if (resetT <= 0) { if (hole >= HOLES) { done = true; a.finish(score); } else build(); } return; }
        if (!moving) return;
        for (let s = 0; s < 4; s++) {
          const h = dt / 4; ball.x += ball.vx * h; ball.y += ball.vy * h; const f = Math.exp(-0.85 * h); ball.vx *= f; ball.vy *= f;
          for (const w of walls) if (PH.circSeg(ball, w[0], w[1], w[2], w[3], 0.82) && ball.hitN > 90) { a.sfx("step"); }
          for (const sp of spinners) { const dx = Math.cos(sp.ang) * sp.len, dy = Math.sin(sp.ang) * sp.len; PH.circSeg(ball, sp.x - dx, sp.y - dy, sp.x + dx, sp.y + dy, 0.9, [-(ball.y - sp.y) * sp.w, (ball.x - sp.x) * sp.w]); }
          const dc = Math.hypot(ball.x - cup[0], ball.y - cup[1]), sp = Math.hypot(ball.vx, ball.vy);
          if (dc < HR + 2 && sp < 330) { sunk = 1; moving = false; ball.vx = ball.vy = 0; ball.x = cup[0]; ball.y = cup[1]; const pts = strokes === 1 ? 25 : Math.max(2, 10 + (3 - strokes) * 5); score += pts; msg = strokes === 1 ? "HOLE IN ONE! +25" : `+${pts}`; msgT = 1.4; a.sfx("win"); a.burst(cup[0], cup[1], "#ffd24a", 24, 150); hole++; resetT = 1.4; hud(); return; }
          else if (dc < HR + 18 && sp < 330) { ball.vx += (cup[0] - ball.x) * 3 * h; ball.vy += (cup[1] - ball.y) * 3 * h; }
        }
        trail.push([ball.x, ball.y]); if (trail.length > 12) trail.shift();
        if (Math.hypot(ball.vx, ball.vy) < 9) { ball.vx = ball.vy = 0; moving = false; if (strokes >= 6) { msg = "Too many strokes"; msgT = 1.3; hole++; resetT = 1.3; a.sfx("bad"); hud(); } }
      },
      draw(ctx) {
        begin(ctx, a); ctx.fillStyle = "#2f8f4a"; ctx.fillRect(0, 0, VW, VH);
        for (let i = 0; i < 26; i++) { ctx.fillStyle = i % 2 ? "#2d8946" : "#329651"; ctx.fillRect(0, i * 20, VW, 20); }
        ctx.fillStyle = "#6b4a2a"; ctx.fillRect(0, 0, VW, M); ctx.fillRect(0, VH - M, VW, M); ctx.fillRect(0, 0, M, VH); ctx.fillRect(VW - M, 0, M, VH);
        ctx.strokeStyle = "#e9d7b1"; ctx.lineWidth = 4; ctx.lineCap = "round"; for (const w of walls) { ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke(); }
        ctx.fillStyle = "#c9a66b"; for (let i = 0; i < walls.length; i += 4) { const w = walls[i]; if (i < 4) continue; ctx.fillRect(w[0], w[1], walls[i + 1][0] - w[0], walls[i + 1][3] - w[1]); }
        for (const sp of spinners) { const dx = Math.cos(sp.ang) * sp.len, dy = Math.sin(sp.ang) * sp.len; ctx.strokeStyle = "#d7433a"; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(sp.x - dx, sp.y - dy); ctx.lineTo(sp.x + dx, sp.y + dy); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(sp.x, sp.y, 6, 0, 7); ctx.fill(); }
        ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(cup[0], cup[1], HR, 0, 7); ctx.fill(); ctx.fillStyle = "#0008"; ctx.beginPath(); ctx.arc(cup[0], cup[1] + 2, HR - 3, 0, 7); ctx.fill();
        ctx.strokeStyle = "#ddd"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cup[0], cup[1]); ctx.lineTo(cup[0], cup[1] - 34); ctx.stroke(); ctx.fillStyle = "#ff4f4f"; ctx.beginPath(); ctx.moveTo(cup[0], cup[1] - 34); ctx.lineTo(cup[0] + 18, cup[1] - 28 + Math.sin(a.S.t * 5) * 2); ctx.lineTo(cup[0], cup[1] - 21); ctx.fill();
        trail.forEach((q, i) => { ctx.globalAlpha = i / 24; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(q[0], q[1], BR * i / 14, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
        if (!sunk) { ctx.fillStyle = "#0004"; ctx.beginPath(); ctx.ellipse(ball.x + 2, ball.y + 4, BR, BR * 0.6, 0, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ball.x, ball.y, BR, 0, 7); ctx.fill(); ctx.fillStyle = "#ddd"; ctx.beginPath(); ctx.arc(ball.x - 2, ball.y - 2, 2.5, 0, 7); ctx.fill(); }
        if (drag) { const dx = ball.x - drag.x, dy = ball.y - drag.y, d = Math.min(130, Math.hypot(dx, dy)), L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L; ctx.strokeStyle = "#ffffffcc"; ctx.lineWidth = 3; ctx.setLineDash([6, 7]); ctx.beginPath(); ctx.moveTo(ball.x, ball.y); ctx.lineTo(ball.x + ux * (40 + d * 1.2), ball.y + uy * (40 + d * 1.2)); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = `hsl(${120 - d}deg 90% 55%)`; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(ball.x, ball.y); ctx.lineTo(ball.x - ux * d * 0.6, ball.y - uy * d * 0.6); ctx.stroke(); }
        if (msgT > 0) { ctx.globalAlpha = Math.min(1, msgT); txt(ctx, msg, VW / 2, VH / 2, 30, "#fff"); ctx.globalAlpha = 1; } else if (!moving && !drag && strokes === 0 && !done) txt(ctx, "drag back from the ball & release", VW / 2, VH - 34, 14, "#ffffffcc");
        ctx.restore();
      },
    };
  });

  /* =========================== POCKET POOL =========================== */
  games.pool = mk("pool", "🎱 Pocket Pool", VW, VH, (a) => {
    const L = 24, T = 54, R_ = VW - 24, B = VH - 24, BR = 10, PR = 19, SHOTS = 14, COLS = ["#e63946", "#f4a300", "#2a9d8f", "#6a4dd8", "#ff7a00", "#1f7ae0", "#9b2226", "#1d1d1d"];
    const pockets = [[L, T], [R_, T], [L, (T + B) / 2], [R_, (T + B) / 2], [L, B], [R_, B]];
    let balls = [], cue, drag = null, shots = SHOTS, score = 0, potted = 0, moving = false, shotPots = 0, msg = "", msgT = 0, done = false, resetCue = false, fell = [];
    const hud = () => a.hud(`🎱 ${score}   shots ${shots}   left ${balls.length}`);
    const setup = () => {
      cue = { x: VW / 2, y: B - 100, vx: 0, vy: 0, r: BR, m: 1, cue: true }; balls = []; let n = 0;
      for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) { balls.push({ x: VW / 2 + (i - row / 2) * (BR * 2 + 0.5), y: T + 120 + row * (BR * 1.75), vx: 0, vy: 0, r: BR, m: 1, col: COLS[n % COLS.length], n: ++n }); }
      balls.push({ x: VW / 2 - BR - 0.3, y: T + 120 + 4 * BR * 1.75, vx: 0, vy: 0, r: BR, m: 1, col: COLS[4], n: ++n });
      hud();
    };
    setup();
    const ray = () => { // first ball the aim line hits (ghost ball)
      const dx = cue.x - drag.x, dy = cue.y - drag.y, Ln = Math.hypot(dx, dy) || 1, ux = dx / Ln, uy = dy / Ln; let best = 1e9, hit = null;
      for (const b of balls) { const px = b.x - cue.x, py = b.y - cue.y, t = px * ux + py * uy; if (t < 0) continue; const d2 = px * px + py * py - t * t, rr = 2 * BR; if (d2 > rr * rr) continue; const tt = t - Math.sqrt(rr * rr - d2); if (tt < best) { best = tt; hit = b; } }
      let wall = 1e9; if (ux > 0) wall = Math.min(wall, (R_ - BR - cue.x) / ux); if (ux < 0) wall = Math.min(wall, (L + BR - cue.x) / ux); if (uy > 0) wall = Math.min(wall, (B - BR - cue.y) / uy); if (uy < 0) wall = Math.min(wall, (T + BR - cue.y) / uy);
      const t = Math.min(best, wall); return { ux, uy, t, hit: best < wall ? hit : null };
    };
    return {
      down(x, y) { if (moving || done || resetCue) return; const k = a.w / VW, bx = x / k, by = y / k; drag = { x: bx, y: by }; },
      move(x, y) { if (!drag) return; const k = a.w / VW; drag.x = x / k; drag.y = y / k; },
      up() {
        if (!drag) return; const dx = cue.x - drag.x, dy = cue.y - drag.y, d = Math.min(150, Math.hypot(dx, dy)); const dd = drag; drag = null;
        if (d < 10) return; const sp = 150 + d / 150 * 900, Ln = Math.hypot(dx, dy); cue.vx = dx / Ln * sp; cue.vy = dy / Ln * sp; shots--; moving = true; shotPots = 0; a.sfx("pop"); a.tone(140, 0.08, "square", 0.12); hud();
      },
      update(dt) {
        if (done) return; msgT -= dt; fell.forEach((f) => { f.t -= dt * 3; }); fell = fell.filter((f) => f.t > 0);
        if (!moving) { if (resetCue) { resetCue = false; } return; }
        const all = () => [cue, ...balls];
        for (let s = 0; s < 6; s++) {
          const h = dt / 6, arr = all();
          for (const b of arr) { b.x += b.vx * h; b.y += b.vy * h; const f = Math.exp(-0.75 * h); b.vx *= f; b.vy *= f; if (Math.hypot(b.vx, b.vy) < 5) { b.vx *= 0.9; b.vy *= 0.9; } }
          for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) if (PH.circCirc(arr[i], arr[j], 0.95) && arr[i].hitN > 80) a.tone(360 + arr[i].hitN * 0.5, 0.04, "sine", 0.06);
          for (const b of arr) {
            let near = false; for (const p of pockets) if (Math.hypot(b.x - p[0], b.y - p[1]) < PR) { near = p; break; }
            if (near) { fell.push({ x: near[0], y: near[1], col: b.col || "#fff", t: 1 }); if (b.cue) { score = Math.max(0, score - 5); msg = "Scratch! −5"; msgT = 1.2; cue.x = VW / 2; cue.y = B - 100; cue.vx = cue.vy = 0; a.sfx("bad"); } else { b.dead = true; potted++; shotPots++; const pts = 10 + (shotPots - 1) * 5; score += pts; msg = shotPots > 1 ? `COMBO ×${shotPots}  +${pts}` : `+${pts}`; msgT = 1.0; a.sfx("good"); a.burst(near[0], near[1], b.col, 12, 120); } continue; }
            if (b.x < L + BR) { b.x = L + BR; b.vx = Math.abs(b.vx) * 0.82; } if (b.x > R_ - BR) { b.x = R_ - BR; b.vx = -Math.abs(b.vx) * 0.82; } if (b.y < T + BR) { b.y = T + BR; b.vy = Math.abs(b.vy) * 0.82; } if (b.y > B - BR) { b.y = B - BR; b.vy = -Math.abs(b.vy) * 0.82; }
          }
          balls = balls.filter((b) => !b.dead);
        }
        if (all().every((b) => Math.hypot(b.vx, b.vy) < 8)) {
          for (const b of all()) b.vx = b.vy = 0; moving = false; hud();
          if (!balls.length) { const bonus = 30 + shots * 3; score += bonus; msg = `TABLE CLEARED! +${bonus}`; msgT = 3; a.sfx("win"); done = true; a.finish(score); }
          else if (shots <= 0) { done = true; msg = "OUT OF SHOTS"; msgT = 3; a.finish(score); }
        }
      },
      draw(ctx) {
        begin(ctx, a); ctx.fillStyle = "#4a2c15"; ctx.fillRect(0, 0, VW, VH); ctx.fillStyle = "#1f7a47"; ctx.fillRect(L - 6, T - 6, R_ - L + 12, B - T + 12);
        const gr = ctx.createRadialGradient(VW / 2, VH / 2, 40, VW / 2, VH / 2, 330); gr.addColorStop(0, "#2e9a5c"); gr.addColorStop(1, "#176339"); ctx.fillStyle = gr; ctx.fillRect(L, T, R_ - L, B - T);
        ctx.strokeStyle = "#ffffff22"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(L, B - 100); ctx.lineTo(R_, B - 100); ctx.stroke();
        for (const p of pockets) { ctx.fillStyle = "#050505"; ctx.beginPath(); ctx.arc(p[0], p[1], PR - 2, 0, 7); ctx.fill(); }
        for (const f of fell) { ctx.globalAlpha = f.t; ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, f.y, BR * f.t, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
        const ball = (b, col) => { ctx.fillStyle = "#0004"; ctx.beginPath(); ctx.ellipse(b.x + 2, b.y + 4, BR, BR * 0.7, 0, 0, 7); ctx.fill(); const g2 = ctx.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, BR); g2.addColorStop(0, "#fff"); g2.addColorStop(0.25, col); g2.addColorStop(1, "#000a"); ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(b.x, b.y, BR, 0, 7); ctx.fill(); };
        for (const b of balls) { ball(b, b.col); } ball(cue, "#f4f4ee");
        if (drag && !moving) {
          const r = ray(); ctx.strokeStyle = "#ffffffcc"; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(cue.x, cue.y); ctx.lineTo(cue.x + r.ux * r.t, cue.y + r.uy * r.t); ctx.stroke(); ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(cue.x + r.ux * r.t, cue.y + r.uy * r.t, BR, 0, 7); ctx.stroke();
          if (r.hit) { const gx = cue.x + r.ux * r.t, gy = cue.y + r.uy * r.t, nx = r.hit.x - gx, ny = r.hit.y - gy, nl = Math.hypot(nx, ny) || 1; ctx.strokeStyle = "#ffe27a"; ctx.beginPath(); ctx.moveTo(r.hit.x, r.hit.y); ctx.lineTo(r.hit.x + nx / nl * 46, r.hit.y + ny / nl * 46); ctx.stroke(); }
          const d = Math.min(150, Math.hypot(cue.x - drag.x, cue.y - drag.y)); ctx.strokeStyle = "#c9955a"; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(cue.x - r.ux * (BR + 6 + d * 0.5), cue.y - r.uy * (BR + 6 + d * 0.5)); ctx.lineTo(cue.x - r.ux * (BR + 6 + d * 0.5 + 120), cue.y - r.uy * (BR + 6 + d * 0.5 + 120)); ctx.stroke();
          ctx.fillStyle = "#222"; ctx.fillRect(14, VH - 16, 312, 8); ctx.fillStyle = `hsl(${120 - d * 0.8}deg 85% 50%)`; ctx.fillRect(14, VH - 16, 312 * d / 150, 8);
        }
        if (msgT > 0) { ctx.globalAlpha = Math.min(1, msgT); txt(ctx, msg, VW / 2, VH / 2, 26, "#fff"); ctx.globalAlpha = 1; } else if (!moving && !drag && shots === 14) txt(ctx, "pull back from anywhere & release", VW / 2, T - 16, 13, "#ffffffcc");
        ctx.restore();
      },
    };
  });

  /* =========================== PINBALL =========================== */
  games.pinball = mk("pinball", "📍 Neon Pinball", VW, VH, (a) => {
    const BR = 8, G = 760, FL = 58;
    const FX = [[104, 470], [236, 470]], REST = [0.52, -0.52 + Math.PI], UP = [-0.5, -0.5 + Math.PI];     // flipper angles (pivot -> tip); left rests down-right
    const fl = [{ px: 104, py: 462, a: 0.5, rest: 0.5, up: -0.5, dir: 1, w: 0, on: false }, { px: 236, py: 462, a: Math.PI - 0.5, rest: Math.PI - 0.5, up: Math.PI + 0.5, dir: -1, w: 0, on: false }];
    const walls = [[18, 520, 18, 120], [18, 120, 60, 40], [60, 40, 280, 40], [280, 40, 322, 120], [322, 120, 322, 520], [18, 400, 104, 462], [322, 400, 236, 462]];
    const bumpers = [{ x: 110, y: 170, r: 20, glow: 0 }, { x: 230, y: 170, r: 20, glow: 0 }, { x: 170, y: 245, r: 20, glow: 0 }, { x: 80, y: 290, r: 13, glow: 0 }, { x: 260, y: 290, r: 13, glow: 0 }];
    const targets = [{ x: 90, y: 88, r: 9, lit: false, g: 0 }, { x: 170, y: 76, r: 9, lit: false, g: 0 }, { x: 250, y: 88, r: 9, lit: false, g: 0 }];
    const slings = [[[40, 350, 78, 410]], [[300, 350, 262, 410]]];
    let ball, lives = 3, score = 0, texts = [], save = 0, mult = 1, launching = true, ltimer = 0, done = false, trail = [];
    const hud = () => a.hud(`📍 ${score}   balls ${lives}   ×${mult}`);
    const spawn = () => { ball = { x: 300 + rnd(-6, 6), y: 120, vx: rnd(-60, -20), vy: 60, r: BR }; trail = []; launching = false; save = 3.5; hud(); };
    spawn();
    const add = (p, x, y) => { score += p * mult; texts.push({ t: "+" + p * mult, x, y, life: 0.9 }); hud(); };
    const side = (x) => { const k = a.w / VW; const px = x / k; fl.forEach((f, i) => { if ((i === 0 && px < VW / 2) || (i === 1 && px >= VW / 2)) f.on = true; }); };
    return {
      down(x) { side(x); a.sfx("step"); },
      move(x) { }, up() { fl.forEach((f) => { f.on = false; }); },
      key(k) { if (k === "ArrowLeft" || k === "a") fl[0].on = true; if (k === "ArrowRight" || k === "d") fl[1].on = true; },
      update(dt) {
        if (done) return; save -= dt;
        for (const f of fl) { const target = f.on ? f.up : f.rest, d = target - f.a, st = 20 * dt; const old = f.a; f.a = Math.abs(d) < st ? target : f.a + Math.sign(d) * st; f.w = (f.a - old) / dt; }
        for (let s = 0; s < 6; s++) {
          const h = dt / 6; ball.vy += G * h; ball.x += ball.vx * h; ball.y += ball.vy * h; const sp = Math.hypot(ball.vx, ball.vy); if (sp > 1100) { ball.vx *= 1100 / sp; ball.vy *= 1100 / sp; }
          for (const w of walls) PH.circSeg(ball, w[0], w[1], w[2], w[3], 0.5);
          for (const sl of slings) for (const w of sl) if (PH.circSeg(ball, w[0], w[1], w[2], w[3], 1.0) && ball.hitN > 120) { add(10, ball.x, ball.y); a.sfx("pop"); }
          for (const f of fl) { const tx = f.px + Math.cos(f.a) * FL, ty = f.py + Math.sin(f.a) * FL; const sv = [-(ball.y - f.py) * f.w, (ball.x - f.px) * f.w]; if (PH.circSeg(ball, f.px, f.py, tx, ty, 0.35, sv) && Math.abs(f.w) > 2) a.sfx("step"); }
          for (const b of bumpers) { const dx = ball.x - b.x, dy = ball.y - b.y, d = Math.hypot(dx, dy); if (d < b.r + BR) { const nx = dx / d, ny = dy / d; ball.x = b.x + nx * (b.r + BR); ball.y = b.y + ny * (b.r + BR); const vn = ball.vx * nx + ball.vy * ny; ball.vx += nx * (Math.max(0, -vn) + 380); ball.vy += ny * (Math.max(0, -vn) + 380); b.glow = 1; add(b.r > 15 ? 100 : 150, b.x, b.y - 24); a.sfx("good"); a.tone(500 + Math.random() * 400, 0.07, "square", 0.08); a.shake(2); } }
          for (const t of targets) { const d = Math.hypot(ball.x - t.x, ball.y - t.y); if (d < t.r + BR) { const nx = (ball.x - t.x) / d, ny = (ball.y - t.y) / d; ball.x = t.x + nx * (t.r + BR); ball.y = t.y + ny * (t.r + BR); const vn = ball.vx * nx + ball.vy * ny; if (vn < 0) { ball.vx -= 1.8 * vn * nx; ball.vy -= 1.8 * vn * ny; } t.g = 1; if (!t.lit) { t.lit = true; add(250, t.x, t.y + 20); a.sfx("win"); } if (targets.every((q) => q.lit)) { add(1000, VW / 2, 120); mult = Math.min(5, mult + 1); targets.forEach((q) => { q.lit = false; }); save = 4; a.burst(VW / 2, 80, "#ffd24a", 30, 220); hud(); } } }
        }
        trail.push([ball.x, ball.y]); if (trail.length > 10) trail.shift();
        for (const b of bumpers) b.glow = Math.max(0, b.glow - dt * 3); for (const t of targets) t.g = Math.max(0, t.g - dt * 3);
        for (const t of texts) { t.life -= dt; t.y -= dt * 30; } texts = texts.filter((t) => t.life > 0);
        if (ball.y > VH + 30) {
          if (save > 0) { spawn(); } else { lives--; mult = 1; a.sfx("bad"); if (lives <= 0) { done = true; a.finish(score / 40); } else { spawn(); } hud(); }
        }
      },
      draw(ctx) {
        begin(ctx, a); sky(ctx, "#0b0620", "#1c0b47"); ctx.strokeStyle = "#ffffff0d"; ctx.lineWidth = 1; for (let i = 0; i < 30; i++) { ctx.beginPath(); ctx.moveTo(0, i * 18); ctx.lineTo(VW, i * 18); ctx.stroke(); }
        glow(ctx, "#00e5ff", 10); ctx.strokeStyle = "#00e5ff"; ctx.lineWidth = 4; ctx.lineCap = "round"; for (const w of walls) { ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke(); }
        ctx.strokeStyle = "#ff3df0"; glow(ctx, "#ff3df0", 10); for (const sl of slings) for (const w of sl) { ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke(); } noglow(ctx);
        for (const b of bumpers) { glow(ctx, "#ffb300", 8 + b.glow * 22); ctx.fillStyle = b.glow > 0.1 ? "#fff6c8" : "#ff9f1a"; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + b.glow * 3, 0, 7); ctx.fill(); ctx.fillStyle = "#7a3b00"; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.55, 0, 7); ctx.fill(); } noglow(ctx);
        for (const t of targets) { glow(ctx, t.lit ? "#6bff9a" : "#ff3d6b", 12 + t.g * 14); ctx.fillStyle = t.lit ? "#6bff9a" : "#ff3d6b"; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fill(); } noglow(ctx);
        for (const f of fl) { const tx = f.px + Math.cos(f.a) * FL, ty = f.py + Math.sin(f.a) * FL; ctx.strokeStyle = f.on ? "#ffe27a" : "#ffd24a"; glow(ctx, "#ffd24a", f.on ? 18 : 8); ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke(); } noglow(ctx);
        trail.forEach((q, i) => { ctx.globalAlpha = i / 14; ctx.fillStyle = "#cfe8ff"; ctx.beginPath(); ctx.arc(q[0], q[1], BR * i / 10, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
        glow(ctx, "#fff", 12); const g2 = ctx.createRadialGradient(ball.x - 2, ball.y - 3, 1, ball.x, ball.y, BR); g2.addColorStop(0, "#fff"); g2.addColorStop(1, "#8fb4d8"); ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(ball.x, ball.y, BR, 0, 7); ctx.fill(); noglow(ctx);
        for (const t of texts) { ctx.globalAlpha = Math.min(1, t.life * 1.5); txt(ctx, t.t, t.x, t.y, 16, "#fff"); } ctx.globalAlpha = 1;
        if (save > 0 && lives > 0) txt(ctx, "BALL SAVE", VW / 2, 392, 12, "#6bff9a");
        txt(ctx, "tap left / right to flip", VW / 2, VH - 10, 11, "#ffffff77");
        ctx.restore();
      },
    };
  });

  /* =========================== LUNAR LANDER =========================== */
  games.lander = mk("lander", "🚀 Lunar Lander", VW, VH, (a) => {
    let level = 0, score = 0, ship, terr, pad, fuel, stars = [], flame = [], wind = 0, state = "fly", stateT = 0, hold = false, tx = 0, msg = "", done = false, shipTilt = 0;
    for (let i = 0; i < 70; i++) stars.push([rnd(0, VW), rnd(0, VH), rnd(0.5, 1.6)]);
    const hud = () => a.hud(`🚀 ${score}   Lv ${level + 1}   ⛽ ${Math.max(0, fuel | 0)}   alt ${Math.max(0, (pad.y - ship.y - 16) | 0)}`);
    const gen = () => {
      const pw = Math.max(46, 78 - level * 6), px = rnd(40, VW - 40 - pw), py = rnd(400, 470); pad = { x: px, w: pw, y: py, m: level > 1 ? 2 : 1 };
      terr = []; let y = py; for (let x = 0; x <= VW; x += 20) { const inPad = x >= px - 4 && x <= px + pw + 4; if (!inPad) y = clamp(y + rnd(-26, 26), 330, 500); else y = py; terr.push([x, y]); }
      for (let i = 0; i < terr.length; i++) if (terr[i][0] >= px - 2 && terr[i][0] <= px + pw + 2) terr[i][1] = py; terr.push([VW, terr[terr.length - 1][1]]);
      ship = { x: rnd(60, VW - 60), y: 60, vx: rnd(-20, 20), vy: 0, ang: 0 }; fuel = 100 - level * 8; wind = level > 0 ? rnd(-12, 12) * Math.min(1, level / 2) : 0; state = "fly"; stateT = 0; hold = false; tx = ship.x; flame = []; hud();
    };
    gen();
    const groundAt = (x) => { for (let i = 0; i < terr.length - 1; i++) if (x >= terr[i][0] && x <= terr[i + 1][0]) { const t = (x - terr[i][0]) / (terr[i + 1][0] - terr[i][0]); return terr[i][1] + (terr[i + 1][1] - terr[i][1]) * t; } return 500; };
    return {
      down(x) { hold = true; tx = x / (a.w / VW); }, move(x) { tx = x / (a.w / VW); }, up() { hold = false; },
      key(k) { if (k === "ArrowUp" || k === " ") hold = !hold; if (k === "ArrowLeft") tx = ship.x - 80; if (k === "ArrowRight") tx = ship.x + 80; },
      update(dt) {
        if (done) return; stateT += dt;
        if (state === "fly") {
          const want = clamp((tx - ship.x) / 110, -0.9, 0.9); shipTilt = want; ship.ang += (want - ship.ang) * Math.min(1, dt * 7);
          ship.vy += 38 * dt; ship.vx += wind * dt;
          if (hold && fuel > 0) { const T = 118; ship.vx += Math.sin(ship.ang) * T * dt; ship.vy -= Math.cos(ship.ang) * T * dt; fuel -= 11 * dt; for (let i = 0; i < 2; i++) flame.push({ x: ship.x - Math.sin(ship.ang) * 14, y: ship.y + Math.cos(ship.ang) * 14, vx: -Math.sin(ship.ang) * 90 + rnd(-25, 25), vy: Math.cos(ship.ang) * 90 + rnd(-10, 10), life: 0.5 }); if (Math.random() < 0.1) a.tone(90, 0.05, "sawtooth", 0.05); }
          ship.x += ship.vx * dt; ship.y += ship.vy * dt; if (ship.x < 10) { ship.x = 10; ship.vx = Math.abs(ship.vx) * 0.5; } if (ship.x > VW - 10) { ship.x = VW - 10; ship.vx = -Math.abs(ship.vx) * 0.5; } if (ship.y < 10) { ship.y = 10; ship.vy = Math.abs(ship.vy) * 0.3; }
          const gy = Math.min(groundAt(ship.x - 9), groundAt(ship.x + 9), groundAt(ship.x));
          if (ship.y + 13 >= gy) {
            const onPad = ship.x - 9 >= pad.x - 2 && ship.x + 9 <= pad.x + pad.w + 2;
            if (onPad && ship.vy < 52 && Math.abs(ship.vx) < 34 && Math.abs(ship.ang) < 0.3) {
              const smooth = Math.round((52 - ship.vy) * 0.8), pts = (30 + smooth + Math.round(fuel * 0.4)) * pad.m; score += pts; msg = `LANDED  +${pts}${pad.m > 1 ? "  (×2 pad)" : ""}`; state = "landed"; stateT = 0; ship.y = pad.y - 13; ship.vx = ship.vy = 0; a.sfx("win"); a.burst(ship.x, ship.y, "#ffd24a", 26, 150);
            } else { state = "crash"; stateT = 0; msg = onPad ? "TOO HARD!" : "CRASHED"; a.sfx("bad"); a.shake(14); a.burst(ship.x, ship.y, "#ff8a3d", 40, 240); }
            hud();
          }
          if (fuel <= 0 && !hold) { /* out of fuel: still falling */ }
          hud();
        } else if (state === "landed" && stateT > 1.6) { level++; gen(); }
        else if (state === "crash" && stateT > 1.8) { done = true; a.finish(score); }
        for (const f of flame) { f.x += f.vx * dt; f.y += f.vy * dt; f.life -= dt * 1.6; } flame = flame.filter((f) => f.life > 0);
      },
      draw(ctx) {
        begin(ctx, a); sky(ctx, "#02030a", "#101638"); for (const s of stars) { ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(a.S.t * s[2] + s[0])); ctx.fillStyle = "#fff"; ctx.fillRect(s[0], s[1], s[2], s[2]); } ctx.globalAlpha = 1;
        ctx.fillStyle = "#8d8d98"; ctx.beginPath(); ctx.moveTo(0, VH); terr.forEach((p) => ctx.lineTo(p[0], p[1])); ctx.lineTo(VW, VH); ctx.fill(); ctx.strokeStyle = "#c9c9d6"; ctx.lineWidth = 2; ctx.beginPath(); terr.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
        ctx.fillStyle = pad.m > 1 ? "#ffd24a" : "#6bff9a"; ctx.fillRect(pad.x, pad.y - 3, pad.w, 5); if (pad.m > 1) txt(ctx, "×2", pad.x + pad.w / 2, pad.y + 18, 12, "#ffd24a"); const bl = Math.sin(a.S.t * 6) > 0; ctx.fillStyle = bl ? "#ff4d4d" : "#7a1b1b"; ctx.fillRect(pad.x - 2, pad.y - 10, 4, 8); ctx.fillRect(pad.x + pad.w - 2, pad.y - 10, 4, 8);
        for (const f of flame) { ctx.globalAlpha = f.life; ctx.fillStyle = f.life > 0.3 ? "#ffd24a" : "#ff6a1a"; ctx.beginPath(); ctx.arc(f.x, f.y, 2 + f.life * 5, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
        if (state !== "crash") { ctx.save(); ctx.translate(ship.x, ship.y); ctx.rotate(ship.ang); ctx.fillStyle = "#e9edf7"; ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(9, 4); ctx.lineTo(-9, 4); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#7ac8ff"; ctx.beginPath(); ctx.arc(0, -3, 4.5, 0, 7); ctx.fill(); ctx.strokeStyle = "#b9c3d8"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-8, 4); ctx.lineTo(-13, 13); ctx.moveTo(8, 4); ctx.lineTo(13, 13); ctx.stroke(); ctx.restore(); }
        const fw = 120; ctx.fillStyle = "#0008"; ctx.fillRect(12, VH - 22, fw, 10); ctx.fillStyle = fuel > 25 ? "#6bff9a" : "#ff6b6b"; ctx.fillRect(12, VH - 22, fw * Math.max(0, fuel) / 100, 10);
        txt(ctx, `vy ${ship.vy | 0}  vx ${ship.vx | 0}`, VW - 12, VH - 13, 12, Math.abs(ship.vy) < 52 && Math.abs(ship.vx) < 34 ? "#6bff9a" : "#ff9a6b", "right");
        if (wind) txt(ctx, `wind ${wind > 0 ? "→" : "←"} ${Math.abs(wind) | 0}`, VW / 2, 24, 12, "#ffffffaa");
        if ((state === "landed" || state === "crash")) txt(ctx, msg, VW / 2, VH / 2 - 40, 28, state === "landed" ? "#fff" : "#ff8a8a");
        else if (stateT < 4 && level === 0) txt(ctx, "hold = thrust · slide to tilt · land softly on the pad", VW / 2, 56, 12, "#ffffffcc");
        ctx.restore();
      },
    };
  });
})();
