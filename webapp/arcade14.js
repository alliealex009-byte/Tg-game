/* Flagship batch C: Sky Hopper, Zigzag Dash, Archery Master, Color Gate. Portrait 340x520, original art, one-finger controls. */
(function () {
  const HUB = window.HUB, A = HUB.arc, games = A.games, mk = A.mk;
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ri = (a, b) => Math.floor(rnd(a, b + 1));
  const VW = 340, VH = 520;
  const begin = (ctx, a) => { ctx.save(); ctx.scale(a.w / VW, a.w / VW); };
  const txt = (ctx, t, x, y, size, col, al) => { ctx.font = `900 ${size}px system-ui`; ctx.textAlign = al || "center"; ctx.fillStyle = col || "#fff"; ctx.fillText(t, x, y); };
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
  const mix = (c1, c2, u) => { const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), a = p(c1), b = p(c2); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * u)).join(",")})`; };

  /* =================== SKY HOPPER =================== */
  games.skyhop = mk("skyhop", "🪂 Sky Hopper", VW, VH, (a) => {
    const G = 1500, JV = -640, SPR = -1000, PW = 62;
    let hero = { x: VW / 2, y: 440, vy: JV, face: 1, sq: 0 }, cam = 0, best = 0, plats = [], coins = [], tx = null, t = 0, over = false, topY = 520, score = 0, parts = [];
    const add = (y) => {
      const lvl = Math.max(0, -y / 3000), gap = clamp(60 + lvl * 35 + rnd(0, 30), 60, 118), kind = Math.random();
      plats.push({ x: rnd(10, VW - PW - 10), y, w: PW, k: kind < 0.1 + lvl * 0.05 ? "move" : kind < 0.2 + lvl * 0.09 ? "crumble" : kind < 0.28 ? "spring" : "norm", ph: rnd(0, 6), vx: rnd(40, 80) * (Math.random() < 0.5 ? -1 : 1), gone: 0 });
      if (Math.random() < 0.3) coins.push({ x: rnd(20, VW - 20), y: y - 40, got: false });
      topY = y - gap;
    };
    plats.push({ x: VW / 2 - 40, y: 480, w: 80, k: "norm", ph: 0, vx: 0, gone: 0 }); topY = 480 - 80; while (topY > -600) add(topY);
    const hud = () => a.live(score) || a.hud(`🪂 ${score}`);
    hud();
    return {
      down(x) { tx = x / (a.w / VW); }, move(x) { if (tx != null) tx = x / (a.w / VW); }, up() { tx = null; },
      key(k) { if (k === "ArrowLeft") hero.x -= 24; if (k === "ArrowRight") hero.x += 24; },
      update(dt) {
        if (over) return; t += dt;
        if (HUB.arc.showdown && t > 90) { over = true; a.finish(score); return; }
        if (tx != null) hero.x += clamp(tx - hero.x, -480 * dt, 480 * dt); if (tx != null) hero.face = Math.sign(tx - hero.x) || hero.face;
        if (hero.x < -10) hero.x = VW + 10; if (hero.x > VW + 10) hero.x = -10;
        const py = hero.y; hero.vy += G * dt; hero.y += hero.vy * dt; hero.sq = Math.max(0, hero.sq - dt * 4);
        if (hero.vy > 0) for (const p of plats) {
          if (p.gone) continue; if (hero.x > p.x - 8 && hero.x < p.x + p.w + 8 && py <= p.y + 4 && hero.y >= p.y) {
            hero.y = p.y; hero.vy = p.k === "spring" ? SPR : JV; hero.sq = 1; a.sfx(p.k === "spring" ? "win" : "step"); a.tone(p.k === "spring" ? 800 : 420, 0.07, "square", 0.05);
            if (p.k === "crumble") p.gone = 0.001; for (let i = 0; i < 6; i++) parts.push({ x: hero.x, y: hero.y, vx: rnd(-70, 70), vy: rnd(0, 60), l: 0.5, c: "#fff" }); break;
          }
        }
        for (const p of plats) { if (p.k === "move") { p.x += p.vx * dt; if (p.x < 0 || p.x + p.w > VW) p.vx *= -1; } if (p.gone) p.gone += dt * 3; }
        for (const c of coins) if (!c.got && Math.hypot(c.x - hero.x, c.y - (hero.y - 14)) < 22) { c.got = true; score += 10; a.sfx("coin"); hud(); }
        if (hero.y < cam + 230) cam = hero.y - 230;
        const h = Math.floor(Math.max(0, 440 - hero.y) / 8); if (h > best) { score += h - best; best = h; hud(); }
        while (topY > cam - 120) add(topY);
        plats = plats.filter((p) => p.y < cam + VH + 30 && p.gone < 1); coins = coins.filter((c) => c.y < cam + VH + 30 && !c.got);
        parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt; }); parts = parts.filter((p) => p.l > 0);
        if (hero.y > cam + VH + 40) { over = true; a.sfx("bad"); a.finish(score); }
      },
      draw(ctx) {
        begin(ctx, a); const alt = clamp(-cam / 6000, 0, 1);
        const sk = ctx.createLinearGradient(0, 0, 0, VH); sk.addColorStop(0, mix("#6ec6ff", "#0a0a2a", alt)); sk.addColorStop(1, mix("#d8f1ff", "#3a2a6a", alt)); ctx.fillStyle = sk; ctx.fillRect(0, 0, VW, VH);
        if (alt > 0.3) { ctx.fillStyle = `rgba(255,255,255,${alt})`; for (let i = 0; i < 40; i++) ctx.fillRect((i * 97) % VW, (i * 53 + cam * 0.1) % VH, 2, 2); }
        ctx.fillStyle = `rgba(255,255,255,${0.8 - alt * 0.6})`; for (let i = 0; i < 5; i++) { const x = (i * 83) % VW, y = ((i * 131 - cam * 0.3) % (VH + 80) + VH + 80) % (VH + 80) - 40; ctx.beginPath(); ctx.ellipse(x, y, 34, 11, 0, 0, 7); ctx.ellipse(x + 16, y - 7, 22, 12, 0, 0, 7); ctx.fill(); }
        ctx.save(); ctx.translate(0, -cam);
        for (const p of plats) {
          ctx.globalAlpha = p.gone ? 1 - p.gone : 1; const cl = p.k === "crumble" ? ["#c9a27a", "#8a6a45"] : p.k === "move" ? ["#7cc4ff", "#3b82c4"] : p.k === "spring" ? ["#ffd54a", "#c28a00"] : ["#7ee06a", "#3ba33a"];
          ctx.fillStyle = cl[1]; rr(ctx, p.x, p.y + 3, p.w, 12, 6); ctx.fill(); ctx.fillStyle = cl[0]; rr(ctx, p.x, p.y, p.w, 10, 6); ctx.fill();
          if (p.k === "spring") { ctx.fillStyle = "#e84a4a"; ctx.fillRect(p.x + p.w / 2 - 8, p.y - 9, 16, 9); ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.moveTo(p.x + p.w / 2 - 6, p.y - 5); ctx.lineTo(p.x + p.w / 2 + 6, p.y - 5); ctx.stroke(); }
          if (p.k === "crumble") { ctx.strokeStyle = "#5a3f20"; ctx.beginPath(); ctx.moveTo(p.x + 18, p.y); ctx.lineTo(p.x + 24, p.y + 10); ctx.moveTo(p.x + 40, p.y); ctx.lineTo(p.x + 34, p.y + 10); ctx.stroke(); }
        } ctx.globalAlpha = 1;
        for (const c of coins) { const w = Math.abs(Math.cos(t * 4 + c.x)) * 6 + 2; ctx.fillStyle = "#ffd54a"; ctx.strokeStyle = "#c28a00"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(c.x, c.y, w, 8, 0, 0, 7); ctx.fill(); ctx.stroke(); }
        parts.forEach((p) => { ctx.globalAlpha = p.l * 2; ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 3, 3); }); ctx.globalAlpha = 1;
        // hero: a round blue critter with big eyes, squashes on landing
        const sx = 1 + hero.sq * 0.22, sy = 1 - hero.sq * 0.2, st = clamp(-hero.vy / 900, -0.2, 0.25);
        ctx.save(); ctx.translate(hero.x, hero.y); ctx.scale(sx - st * 0.3, sy + st); ctx.fillStyle = "#0003"; ctx.beginPath(); ctx.ellipse(0, 1, 13, 3, 0, 0, 7); ctx.fill();
        const g = ctx.createRadialGradient(-5, -22, 2, 0, -14, 18); g.addColorStop(0, "#9fe0ff"); g.addColorStop(1, "#2b7fd8"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -14, 14, 0, 7); ctx.fill();
        ctx.fillStyle = "#2b7fd8"; ctx.fillRect(-9, -3, 5, 5 + (hero.vy < 0 ? 0 : 3)); ctx.fillRect(4, -3, 5, 5 + (hero.vy < 0 ? 0 : 3));
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-5, -17, 5, 0, 7); ctx.arc(5, -17, 5, 0, 7); ctx.fill(); ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(-4 + hero.face * 1.5, -17, 2.3, 0, 7); ctx.arc(6 + hero.face * 1.5, -17, 2.3, 0, 7); ctx.fill();
        ctx.strokeStyle = "#102a4a"; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, -10, 4, 0.2, Math.PI - 0.2); ctx.stroke(); ctx.restore();
        ctx.restore(); ctx.restore();
      },
    };
  });

  /* =================== ZIGZAG DASH =================== */
  games.zigzag = mk("zigzag", "⚡ Zigzag Dash", VW, VH, (a) => {
    const HW = 22; let pts = [{ x: VW / 2, y: 0 }], dirs = [], ball = { x: VW / 2, y: 0 }, dir = 1, speed = 150, score = 0, gems = [], t = 0, over = false, fall = 0, dist = 0, trail = [];
    const lastDir = () => dirs[dirs.length - 1] || 1;
    const extend = () => { while (pts[pts.length - 1].y > ball.y - 700) { const p = pts[pts.length - 1], d = -lastDir(), len = ri(70, 190), nx = clamp(p.x + d * len, 40, VW - 40), ny = p.y - Math.abs(nx - p.x); const dd = Math.sign(nx - p.x) || d; pts.push({ x: nx, y: ny }); dirs.push(dd); if (Math.random() < 0.5) gems.push({ x: (p.x + nx) / 2, y: (p.y + ny) / 2, got: false }); } };
    const xAt = (y) => { for (let i = 0; i < pts.length - 1; i++) { const a0 = pts[i], b = pts[i + 1]; if (y <= a0.y && y >= b.y) return a0.x + (b.x - a0.x) * ((a0.y - y) / (a0.y - b.y || 1)); } return null; };
    pts.push({ x: VW / 2 + 60, y: -60 }); dirs.push(1); extend();
    const hud = () => a.live(score) || a.hud(`⚡ ${score}`);
    hud();
    const turn = () => { if (!over) { dir = -dir; a.tone(500 + (dir > 0 ? 100 : 0), 0.04, "square", 0.05); } };
    return {
      down() { turn(); }, key(k) { if (k === " " || k === "ArrowLeft" || k === "ArrowRight") turn(); },
      update(dt) {
        t += dt; if (!over && HUB.arc.showdown && t > 90) { over = true; a.finish(score); return; }
        if (over) { fall += dt; ball.y += 200 * dt; return; }
        speed = Math.min(300, 150 + dist / 25); const m = speed * dt; ball.x += dir * m; ball.y -= m; dist += m; trail.push({ x: ball.x, y: ball.y, l: 0.5 }); trail.forEach((q) => (q.l -= dt)); trail = trail.filter((q) => q.l > 0);
        extend(); const px = xAt(ball.y);
        if (px != null && Math.abs(ball.x - px) > HW + 4 && dist > 40) { over = true; a.sfx("bad"); a.shake(6); setTimeout(() => a.finish(score), 700); return; }
        const s0 = Math.floor(dist / 10) + gems.filter((g) => g.got).length * 5; if (s0 !== score) { score = s0; hud(); }
        for (const g of gems) if (!g.got && Math.hypot(g.x - ball.x, g.y - ball.y) < 22) { g.got = true; a.sfx("coin"); }
        while (pts.length > 4 && pts[2].y > ball.y + 400) { pts.shift(); dirs.shift(); } gems = gems.filter((g) => g.y < ball.y + 400);
      },
      draw(ctx) {
        begin(ctx, a); const cy = ball.y - 340; const bg = ctx.createLinearGradient(0, 0, 0, VH); bg.addColorStop(0, "#241a5c"); bg.addColorStop(1, "#5a2d8f"); ctx.fillStyle = bg; ctx.fillRect(0, 0, VW, VH);
        ctx.fillStyle = "#ffffff22"; for (let i = 0; i < 30; i++) ctx.fillRect((i * 71) % VW, ((i * 47 - cy * 0.2) % VH + VH) % VH, 2, 2);
        ctx.save(); ctx.translate(0, -cy); ctx.lineCap = "round"; ctx.lineJoin = "round";
        const path = (off, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y + off) : ctx.moveTo(p.x, p.y + off))); ctx.stroke(); };
        path(14, HW * 2 + 6, "#12082f"); path(8, HW * 2 + 4, "#3d1f8a"); path(0, HW * 2, "#7c5cff"); path(-2, HW * 2 - 10, "#a58bff"); path(-3, 3, "#ffffff66");
        for (const g of gems) if (!g.got) { ctx.save(); ctx.translate(g.x, g.y - 6 + Math.sin(t * 4 + g.x) * 3); ctx.rotate(t * 2); ctx.fillStyle = "#59f0ff"; ctx.shadowColor = "#59f0ff"; ctx.shadowBlur = 10; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(8, 0); ctx.lineTo(0, 9); ctx.lineTo(-8, 0); ctx.fill(); ctx.restore(); }
        trail.forEach((q) => { ctx.globalAlpha = q.l; ctx.fillStyle = "#ffd54a"; ctx.beginPath(); ctx.arc(q.x, q.y, 6 * q.l + 2, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
        const bz = over ? Math.max(0, 1 - fall * 1.2) : 1; ctx.fillStyle = "#0005"; ctx.beginPath(); ctx.ellipse(ball.x, ball.y + 12, 11 * bz, 4 * bz, 0, 0, 7); ctx.fill();
        const gr = ctx.createRadialGradient(ball.x - 4, ball.y - 12, 2, ball.x, ball.y - 6, 14); gr.addColorStop(0, "#fff7c2"); gr.addColorStop(1, "#ff9a2b"); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(ball.x, ball.y - 6 + (over ? fall * 90 : 0), 12 * bz, 0, 7); ctx.fill();
        ctx.restore();
        txt(ctx, "TAP to turn", VW / 2, VH - 24, 13, "#ffffff88"); ctx.restore();
      },
    };
  });

  /* =================== ARCHERY MASTER =================== */
  games.archery = mk("archery", "🏹 Archery Master", VW, VH, (a) => {
    const AX = 54, AY = 410, N = 10, SPD = 700, GRV = 420, WF = 2.5;
    let shot = 0, score = 0, arrow = null, stuck = [], wind = 0, tgt = { x: 270, y: 290, r: 46, vy: 0 }, drag = null, texts = [], t = 0, over = false, doneT = 0, hits = 0, perfect = 0;
    const newRound = () => { wind = rnd(-90, 90) * Math.min(1, 0.4 + shot * 0.1); tgt.x = rnd(235, 300); tgt.y = rnd(210, 360); tgt.vy = shot >= 3 ? rnd(25, 55) * (Math.random() < 0.5 ? -1 : 1) : 0; stuck = []; };
    newRound();
    a.dbg = { st: () => ({ shot, score, arrow: !!arrow, drag: !!drag, over }) }; (A.dbg = A.dbg || {}).archery = a.dbg;
    const hud = () => a.live(score) || a.hud(`🏹 ${score}   🎯 ${Math.min(N, shot + (arrow ? 0 : 0))}/${N}`);
    hud();
    const dragVec = () => (drag ? { dx: clamp(AX - drag.x, -10, 110), dy: clamp(AY - 20 - drag.y, -80, 100) } : null);
    const pow = () => { const v = dragVec(); return v ? Math.min(1, Math.hypot(v.dx, v.dy) / 110) : 0; };
    return {
      down(x, y) { if (!arrow && !over) drag = { x: x / (a.w / VW), y: y / (a.w / VW) }; },
      move(x, y) { if (drag) drag = { x: x / (a.w / VW), y: y / (a.w / VW) }; },
      up() {
        if (!drag) return; const v = dragVec(), p = pow(); drag = null; if (!v || p < 0.15) return;
        const sp = Math.hypot(v.dx, v.dy), s = (p * SPD) / (sp || 1); arrow = { x: AX + 10, y: AY - 20, vx: v.dx * s, vy: v.dy * s, a: 0 }; a.sfx("turn"); a.tone(300, 0.15, "triangle", 0.1);
      },
      update(dt) {
        t += dt; tgt.y += tgt.vy * dt; if (tgt.y < 190 || tgt.y > 370) tgt.vy *= -1;
        texts.forEach((q) => { q.l -= dt; q.y -= 24 * dt; }); texts = texts.filter((q) => q.l > 0);
        if (over) { doneT += dt; return; }
        if (!arrow) return;
        const ar = arrow; ar.vx += wind * WF * dt; ar.vy += GRV * dt; ar.x += ar.vx * dt; ar.y += ar.vy * dt; ar.a = Math.atan2(ar.vy, ar.vx);
        const tipx = ar.x + Math.cos(ar.a) * 14, tipy = ar.y + Math.sin(ar.a) * 14;
        let resolved = null;
        if (tipx >= tgt.x - 3 && ar.x < tgt.x + 30) { const d = Math.abs(tipy - tgt.y); if (d <= tgt.r) { const ring = Math.max(1, 10 - Math.floor((d / tgt.r) * 10)); resolved = { pts: ring * 10 + (ring === 10 ? 50 : 0), ring, x: tgt.x, y: tipy }; } else if (tipx > tgt.x + 4) resolved = { pts: 0 }; }
        else if (tipy > AY + 40 || tipx > VW + 20) resolved = { pts: 0 };
        if (resolved) {
          shot++; score += resolved.pts; arrow = null;
          if (resolved.pts) { stuck.push({ y: resolved.y - tgt.y, a: ar.a }); hits++; a.sfx(resolved.ring >= 9 ? "win" : "good"); a.shake(resolved.ring >= 9 ? 6 : 2); texts.push({ s: resolved.ring === 10 ? "BULLSEYE! +" + resolved.pts : "+" + resolved.pts, x: tgt.x - 30, y: resolved.y - 10, l: 1.2, c: resolved.ring >= 9 ? "#ffd54a" : "#fff" }); a.burst(tgt.x, resolved.y, "#ffd54a", 8, 120); }
          else { a.sfx("bad"); texts.push({ s: "MISS", x: Math.min(VW - 40, tipx), y: Math.min(AY, tipy), l: 1, c: "#ff8a8a" }); }
          hud(); if (shot >= N) { over = true; setTimeout(() => a.finish(score), 1500); } else setTimeout(() => { if (!over) newRound(); }, 700);
        }
      },
      draw(ctx) {
        begin(ctx, a);
        const sk = ctx.createLinearGradient(0, 0, 0, 440); sk.addColorStop(0, "#7ed0ff"); sk.addColorStop(1, "#e6f7ff"); ctx.fillStyle = sk; ctx.fillRect(0, 0, VW, VH);
        ctx.fillStyle = "#9ad6a0"; ctx.beginPath(); ctx.moveTo(0, 400); for (let x = 0; x <= VW; x += 20) ctx.lineTo(x, 380 - 30 * Math.abs(Math.sin(x / 60))); ctx.lineTo(VW, 440); ctx.lineTo(0, 440); ctx.fill();
        ctx.fillStyle = "#5fc15a"; ctx.fillRect(0, 438, VW, VH); ctx.fillStyle = "#3f9a3f"; ctx.fillRect(0, 438, VW, 6);
        // wind
        ctx.fillStyle = "#0006"; rr(ctx, VW / 2 - 70, 44, 140, 30, 15); ctx.fill(); txt(ctx, `WIND ${wind > 0 ? "→" : "←"} ${Math.abs(Math.round(wind / 10))}`, VW / 2, 65, 14, "#fff");
        for (let i = 0; i < 5; i++) { const x = ((t * wind * 0.8 + i * 80) % (VW + 40) + VW + 40) % (VW + 40) - 20; ctx.strokeStyle = "#ffffff77"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 120 + i * 26); ctx.lineTo(x + Math.sign(wind) * 22, 120 + i * 26); ctx.stroke(); }
        // target on stand
        ctx.fillStyle = "#6b4a2a"; ctx.fillRect(tgt.x - 3, tgt.y, 6, 440 - tgt.y); const rings = ["#fff", "#222", "#3d8bff", "#e5483a", "#ffd54a"];
        for (let i = 0; i < 5; i++) { ctx.fillStyle = rings[i]; ctx.beginPath(); ctx.ellipse(tgt.x, tgt.y, 9 + (tgt.r - 9) * (1 - i / 5) * 0.55, tgt.r * (1 - i / 5), 0, 0, 7); ctx.fill(); }
        stuck.forEach((s) => { const y = tgt.y + s.y; ctx.strokeStyle = "#6b4a2a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(tgt.x + 2, y); ctx.lineTo(tgt.x - 34, y - Math.sin(s.a) * 14); ctx.stroke(); ctx.fillStyle = "#e5483a"; ctx.fillRect(tgt.x - 38, y - Math.sin(s.a) * 14 - 3, 6, 6); });
        // archer + bow
        const v = dragVec(), p = pow(), ang = v ? Math.atan2(v.dy * -1, v.dx) : -0.3;
        ctx.fillStyle = "#4b6cb7"; rr(ctx, AX - 12, AY - 12, 24, 30, 8); ctx.fill(); ctx.fillStyle = "#f2c9a0"; ctx.beginPath(); ctx.arc(AX, AY - 24, 10, 0, 7); ctx.fill(); ctx.fillStyle = "#c0392b"; ctx.beginPath(); ctx.arc(AX, AY - 28, 10, Math.PI, 0); ctx.fill(); ctx.fillStyle = "#3b2a20"; ctx.fillRect(AX - 10, AY + 18, 7, 20); ctx.fillRect(AX + 3, AY + 18, 7, 20);
        const bx = AX + 22, by = AY - 14; ctx.save(); ctx.translate(bx, by); ctx.rotate(v ? Math.atan2(v.dy, v.dx) : -0.3); ctx.strokeStyle = "#8b5a2b"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 26, -1.1, 1.1); ctx.stroke(); const pull = p * 22; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(26 * Math.cos(-1.1), 26 * Math.sin(-1.1)); ctx.lineTo(-pull, 0); ctx.lineTo(26 * Math.cos(1.1), 26 * Math.sin(1.1)); ctx.stroke();
        if (!arrow && !over) { ctx.strokeStyle = "#6b4a2a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-pull, 0); ctx.lineTo(30, 0); ctx.stroke(); ctx.fillStyle = "#cfd8e3"; ctx.beginPath(); ctx.moveTo(36, 0); ctx.lineTo(28, -4); ctx.lineTo(28, 4); ctx.fill(); } ctx.restore();
        if (v && p > 0.15 && shot < 3) { for (let i = 1; i < 18; i++) { const tt = i * 0.07, s = (p * SPD) / (Math.hypot(v.dx, v.dy) || 1), x = AX + 10 + v.dx * s * tt + 0.5 * wind * WF * tt * tt, y = AY - 20 + v.dy * s * tt + 0.5 * GRV * tt * tt; ctx.fillStyle = `rgba(255,255,255,${0.9 - i * 0.045})`; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); } }
        if (v) { rr(ctx, 20, 470, 120, 10, 5); ctx.fillStyle = "#0004"; ctx.fill(); rr(ctx, 20, 470, 120 * p, 10, 5); ctx.fillStyle = p > 0.8 ? "#ffd54a" : "#7ee06a"; ctx.fill(); }
        if (arrow) { ctx.save(); ctx.translate(arrow.x, arrow.y); ctx.rotate(arrow.a); ctx.strokeStyle = "#6b4a2a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(14, 0); ctx.stroke(); ctx.fillStyle = "#cfd8e3"; ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(12, -4); ctx.lineTo(12, 4); ctx.fill(); ctx.fillStyle = "#e5483a"; ctx.fillRect(-20, -4, 7, 8); ctx.restore(); }
        texts.forEach((q) => { ctx.globalAlpha = clamp(q.l * 1.5, 0, 1); txt(ctx, q.s, q.x, q.y, 18, q.c); }); ctx.globalAlpha = 1;
        if (shot === 0 && !drag && !arrow) txt(ctx, "Drag back to aim, release to shoot", VW / 2, 500, 13, "#2a3a55");
        ctx.restore();
      },
    };
  });

  /* =================== COLOR GATE =================== */
  games.colorgate = mk("colorgate", "🎨 Color Gate", VW, VH, (a) => {
    const COL = ["#ff3d7f", "#ffd23f", "#3de0ff", "#9a5cff"], R = 7;
    let ball = { x: VW / 2, y: 430, vy: 0, c: 0 }, cam = 0, obs = [], nextY = 300, score = 0, over = false, t = 0, parts = [], started = false;
    const mkObs = (y) => {
      const lvl = Math.floor(-y / 400), r = Math.random(), k = r < 0.55 ? "ring" : r < 0.8 + 0 ? "bar" : "ring2";
      const o = { k, y, c: 0, sp: (Math.random() < 0.5 ? -1 : 1) * (1.1 + Math.min(1.6, lvl * 0.12)), ang: rnd(0, 6.28), done: false };
      obs.push(o); obs.push({ k: "orb", y: y - 120, x: VW / 2, c: ri(0, 3), got: false }); nextY = y - 250;
    };
    obs.push({ k: "orb", y: 360, x: VW / 2, c: 1, got: true }); mkObs(260); while (nextY > -300) mkObs(nextY);
    const hud = () => a.live(score) || a.hud(`🎨 ${score}`);
    hud();
    const flap = () => { if (over) return; started = true; ball.vy = -330; a.tone(560, 0.05, "sine", 0.06); };
    const arcCol = (o, ang, rot) => { let u = (((ang - rot) % 6.2832) + 6.2832) % 6.2832; return Math.floor(u / 1.5708) % 4; };
    return {
      down() { flap(); }, key(k) { if (k === " ") flap(); },
      update(dt) {
        if (over) return; t += dt; if (!started) return;
        if (HUB.arc.showdown && t > 100) { over = true; a.finish(score); return; }
        ball.vy += 900 * dt; ball.y += ball.vy * dt; if (ball.y - cam < 200) cam = ball.y - 200;
        for (const o of obs) {
          if (o.k === "ring" || o.k === "ring2") o.ang += o.sp * dt;
          if (o.k === "bar") o.ang += o.sp * dt;
          if (o.k === "orb") { if (!o.got && Math.hypot(ball.x - o.x, ball.y - o.y) < 18) { o.got = true; ball.c = o.c; a.sfx("coin"); } continue; }
          const dy = ball.y - o.y;
          if (o.k === "ring" || o.k === "ring2") {
            const d = Math.hypot(ball.x - VW / 2, dy), Rr = o.k === "ring" ? 74 : 86;
            const bands = o.k === "ring2" ? [[Rr, 0], [Rr - 26, 1]] : [[Rr, 0]];
            for (const [rad, inv] of bands) if (Math.abs(d - rad) < 7 + R - 2) { const ang = Math.atan2(dy, ball.x - VW / 2); if (arcCol(o, ang, inv ? -o.ang : o.ang) !== ball.c) { over = true; a.sfx("bad"); a.shake(10); for (let i = 0; i < 18; i++) parts.push({ x: ball.x, y: ball.y, vx: rnd(-200, 200), vy: rnd(-250, 150), l: 0.8, c: COL[ball.c] }); setTimeout(() => a.finish(score), 900); return; } }
          } else if (o.k === "bar") {
            const bx = VW / 2 + Math.sin(o.ang) * 110; for (let i = 0; i < 4; i++) { const x0 = bx - 160 + i * 80 - 0; const cx = ((x0 % 320) + 320) % 320 + 10; if (Math.abs(dy) < 7 + R && Math.abs(ball.x - cx) < 40 + R && i !== ball.c) { over = true; a.sfx("bad"); a.shake(10); for (let q = 0; q < 18; q++) parts.push({ x: ball.x, y: ball.y, vx: rnd(-200, 200), vy: rnd(-250, 150), l: 0.8, c: COL[ball.c] }); setTimeout(() => a.finish(score), 900); return; } }
          }
          if (!o.done && (o.k === "ring" || o.k === "ring2" || o.k === "bar") && ball.y < o.y - 100) { o.done = true; score += 10; a.sfx("good"); hud(); }
        }
        if (ball.y > cam + VH + 20) { over = true; a.sfx("bad"); a.finish(score); return; }
        while (nextY > cam - 200) mkObs(nextY);
        obs = obs.filter((o) => o.y < cam + VH + 200); parts.forEach((p) => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt; }); parts = parts.filter((p) => p.l > 0);
      },
      draw(ctx) {
        begin(ctx, a); ctx.fillStyle = "#0d0f1f"; ctx.fillRect(0, 0, VW, VH); ctx.fillStyle = "#ffffff12"; for (let i = 0; i < 30; i++) ctx.fillRect((i * 67) % VW, ((i * 41 - cam * 0.3) % VH + VH) % VH, 2, 2);
        ctx.save(); ctx.translate(0, -cam);
        for (const o of obs) {
          if (o.k === "orb") { if (o.got) continue; ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(t * 2); for (let i = 0; i < 4; i++) { ctx.fillStyle = COL[i]; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 13, i * 1.5708, (i + 1) * 1.5708); ctx.fill(); } ctx.restore(); continue; }
          if (o.k === "ring" || o.k === "ring2") {
            const rads = o.k === "ring2" ? [[86, 1], [60, -1]] : [[74, 1]];
            rads.forEach(([r, sg]) => { for (let i = 0; i < 4; i++) { ctx.strokeStyle = COL[i]; ctx.lineWidth = 14; ctx.shadowColor = COL[i]; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(VW / 2, o.y, r, o.ang * (sg > 0 ? 1 : -1) + i * 1.5708, o.ang * (sg > 0 ? 1 : -1) + (i + 1) * 1.5708); ctx.stroke(); } ctx.shadowBlur = 0; });
          } else if (o.k === "bar") { const bx = VW / 2 + Math.sin(o.ang) * 110; for (let i = 0; i < 4; i++) { const cx = ((bx - 160 + i * 80) % 320 + 320) % 320 + 10; ctx.fillStyle = COL[i]; ctx.shadowColor = COL[i]; ctx.shadowBlur = 8; rr(ctx, cx - 40, o.y - 7, 80, 14, 7); ctx.fill(); } ctx.shadowBlur = 0; }
        }
        parts.forEach((p) => { ctx.globalAlpha = p.l; ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 5, 5); }); ctx.globalAlpha = 1;
        if (!over) { ctx.fillStyle = COL[ball.c]; ctx.shadowColor = COL[ball.c]; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(ball.x, ball.y, R + 1, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
        ctx.restore(); if (!started) txt(ctx, "TAP to bounce. Match the colour to pass!", VW / 2, 480, 13, "#ffffffaa");
        ctx.restore();
      },
    };
  });
})();
