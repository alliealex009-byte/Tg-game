/* Flagship batch A: Neon Runner (perspective 3D endless runner) and Fruit Slash (swipe slicer with combos).
   Original art and code, drawn procedurally on canvas. */
(function () {
  const HUB = window.HUB, A = HUB.arc, games = A.games, mk = A.mk;
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ri = (a, b) => Math.floor(rnd(a, b + 1));
  const VW = 340, VH = 520;
  const begin = (ctx, a) => { ctx.save(); ctx.scale(a.w / VW, a.w / VW); };
  const txt = (ctx, t, x, y, size, col, al) => { ctx.font = `900 ${size}px system-ui`; ctx.textAlign = al || "center"; ctx.fillStyle = col || "#fff"; ctx.fillText(t, x, y); };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const ptr = (a, x, y) => { const k = a.w / VW; return [x / k, y / k]; };

  /* =========================== NEON RUNNER (perspective 3D) =========================== */
  games.runner3d = mk("runner3d", "🏃 Neon Runner", VW, VH, (a) => {
    const HY = 150, VX = 170, D = 170, LANEW = 92, Z0 = 52, FAR = 1500;
    const kOf = (z) => D / (z + D);                                    // perspective scale for depth z
    const sy = (z) => HY + (VH + 20 - HY) * kOf(z);                    // screen y of the road at depth z
    const sx = (x, z) => VX + x * LANEW * kOf(z);                      // screen x for lane offset x (lane units)
    let obs = [], coins = [], pw = [], parts = [], buildings = [], lane = 1, laneX = 0, jump = 0, vy = 0, slide = 0, speed = 480, dist = 0, coinN = 0, score = 0, alive = true, t = 0, spawnZ = 900, shield = 0, magnet = 0, dbl = 0, shake = 0, deadT = 0, near = 0, combo = 0, texts = [], sx0 = 0, sy0 = 0, sw = false, hint = 5, flash = 0;
    for (let i = 0; i < 16; i++) buildings.push({ z: i * 110, side: i % 2 ? 1 : -1, h: rnd(60, 190), w: rnd(50, 90), hue: [300, 190, 270, 330][i % 4] });
    const hud = () => a.live(score) || a.hud(`🏃 ${score}   🪙 ${coinN}${shield > 0 ? "  🛡" : ""}${magnet > 0 ? "  🧲" : ""}${dbl > 0 ? "  ×2" : ""}`);
    hud();
    const act = (k) => {
      if (!alive) return;
      if (k === "L" && lane > 0) { lane--; a.tone(440, 0.05, "sine", 0.06); } else if (k === "R" && lane < 2) { lane++; a.tone(520, 0.05, "sine", 0.06); }
      else if (k === "U" && jump <= 0.01) { vy = 640; slide = 0; a.sfx("step"); a.tone(660, 0.12, "triangle", 0.08); } else if (k === "D") { if (jump > 0.01) vy = -900; slide = 0.65; a.tone(220, 0.08, "sawtooth", 0.06); }
    };
    const spawn = () => {
      const r = Math.random(), z = spawnZ;
      if (r < 0.2) { const l = ri(0, 2); for (let i = 0; i < 6; i++) coins.push({ l, z: z + i * 55, y: 0 }); }
      else if (r < 0.34) { const l = ri(0, 2); for (let i = 0; i < 8; i++) coins.push({ l, z: z + i * 45, y: Math.sin(i / 7 * Math.PI) * 70 }); obs.push({ l, z: z + 4 * 45, t: "low" }); }
      else if (r < 0.52) { const l = ri(0, 2); obs.push({ l, z, t: "low" }); if (Math.random() < 0.5) obs.push({ l: (l + ri(1, 2)) % 3, z, t: "low" }); }
      else if (r < 0.68) { const l = ri(0, 2); obs.push({ l, z, t: "high" }); if (Math.random() < 0.5) obs.push({ l: (l + 1) % 3, z, t: "high" }); }
      else if (r < 0.9) { const free = ri(0, 2); for (let l = 0; l < 3; l++) if (l !== free) obs.push({ l, z, t: "block" }); for (let i = 0; i < 4; i++) coins.push({ l: free, z: z + i * 50, y: 0 }); }
      else { pw.push({ l: ri(0, 2), z, k: ["magnet", "shield", "x2"][ri(0, 2)] }); }
      spawnZ += rnd(260, 420) * (speed > 800 ? 1.15 : 1);
    };
    const die = () => {
      alive = false; deadT = 0; shake = 14; flash = 1; a.sfx("bad"); a.burst(VX + (lane - 1) * LANEW * kOf(Z0), sy(Z0) - 30, "#ff4d8d", 36, 240); HUB.haptic("heavy");
    };
    return {
      down(x, y) { [sx0, sy0] = ptr(a, x, y); sw = false; },
      move(x, y) { if (sw || !alive) return; const [px, py] = ptr(a, x, y), dx = px - sx0, dy = py - sy0; if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy)) { act(dx > 0 ? "R" : "L"); sw = true; } else if (Math.abs(dy) > 26) { act(dy < 0 ? "U" : "D"); sw = true; } },
      up() { if (!sw && alive) act("U"); sw = true; },                // a plain tap jumps
      key(k) { if (k === "ArrowLeft" || k === "a") act("L"); else if (k === "ArrowRight" || k === "d") act("R"); else if (k === "ArrowUp" || k === "w" || k === " ") act("U"); else if (k === "ArrowDown" || k === "s") act("D"); },
      update(dt) {
        t += dt; hint -= dt; flash = Math.max(0, flash - dt * 2);
        if (!alive) { deadT += dt; shake *= 0.9; if (deadT > 1.1) { deadT = -999; a.finish(score); } for (const q of parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 500 * dt; q.life -= dt; } parts = parts.filter((q) => q.life > 0); return; }
        speed = Math.min(1100, 480 + dist * 0.0105); dist += speed * dt; score = Math.floor(dist / 80) + coinN * 3; if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) hud();
        laneX += (lane - 1 - laneX) * Math.min(1, dt * 14);
        if (jump > 0 || vy > 0) { vy -= 1800 * dt; jump = Math.max(0, jump + vy * dt); if (jump === 0 && vy < 0) { vy = 0; a.burst(sx(laneX, Z0), sy(Z0), "#ffffff", 5, 60); } }
        slide = Math.max(0, slide - dt); shield = Math.max(0, shield - dt); magnet = Math.max(0, magnet - dt); dbl = Math.max(0, dbl - dt); shake *= 0.9;
        while (spawnZ < FAR) spawn();
        const mv = speed * dt; spawnZ -= mv;
        for (const o of obs) o.z -= mv; for (const c of coins) c.z -= mv; for (const p of pw) p.z -= mv; for (const b of buildings) { b.z -= mv; if (b.z < -60) { b.z += 1760; b.h = rnd(60, 200); b.w = rnd(50, 90); b.hue = [300, 190, 270, 330][ri(0, 3)]; } }
        // collisions (player at depth Z0)
        for (const o of obs) {
          if (o.z > Z0 + 16 || o.z < Z0 - 22 || o.l !== lane || o.hit) continue;
          const clear = (o.t === "low" && jump > 26) || (o.t === "high" && slide > 0.02);
          if (clear) { if (!o.pass) { o.pass = true; near++; texts.push({ t: "NEAR +5", x: VX + (o.l - 1) * LANEW * 0.9, y: 330, life: 0.8 }); dist += 400; a.tone(900, 0.06, "sine", 0.06); } continue; }
          if (shield > 0) { shield = 0; o.hit = true; a.sfx("hit"); shake = 10; a.burst(sx(laneX, Z0), sy(Z0) - 30, "#6bd6ff", 24, 200); texts.push({ t: "SHIELD!", x: VX, y: 300, life: 1 }); } else { die(); return; }
        }
        for (const c of coins) {
          if (c.got) continue;
          const mg = magnet > 0 && c.z < 520 && c.z > Z0; if (mg) { c.z += (Z0 - c.z) * Math.min(1, dt * 7); c.l += ((lane) - c.l) * Math.min(1, dt * 7); }
          if (Math.abs(c.z - Z0) < 20 && Math.abs(c.l - lane) < 0.55 && Math.abs(c.y - jump) < 60) { c.got = true; coinN += dbl > 0 ? 2 : 1; a.sfx("pop"); a.tone(1100 + Math.min(600, coinN * 8), 0.05, "sine", 0.07); a.burst(sx(c.l - 1, c.z), sy(c.z) - 30, "#ffd24a", 5, 90); }
        }
        for (const p of pw) if (!p.got && Math.abs(p.z - Z0) < 24 && p.l === lane) { p.got = true; if (p.k === "magnet") magnet = 8; else if (p.k === "shield") shield = 12; else dbl = 10; a.sfx("win"); texts.push({ t: p.k.toUpperCase() + "!", x: VX, y: 300, life: 1.1 }); hud(); }
        obs = obs.filter((o) => o.z > -60); coins = coins.filter((c) => c.z > -40 && !c.got); pw = pw.filter((p) => p.z > -40 && !p.got);
        for (const q of texts) { q.life -= dt; q.y -= dt * 30; } texts = texts.filter((q) => q.life > 0);
      },
      draw(ctx) {
        begin(ctx, a); ctx.save(); if (shake > 0.5) ctx.translate(rnd(-shake, shake), rnd(-shake, shake));
        const sk = ctx.createLinearGradient(0, 0, 0, HY + 20); sk.addColorStop(0, "#12052e"); sk.addColorStop(0.55, "#5b1a8a"); sk.addColorStop(1, "#ff5fa2"); ctx.fillStyle = sk; ctx.fillRect(-10, -10, VW + 20, HY + 40);
        for (let i = 0; i < 30; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.5 * Math.abs(Math.sin(t * 2 + i))})`; ctx.fillRect((i * 97) % VW, (i * 53) % (HY - 30), 1.5, 1.5); }
        const sg = ctx.createLinearGradient(0, HY - 90, 0, HY); sg.addColorStop(0, "#ffe66d"); sg.addColorStop(1, "#ff4d8d"); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(VX, HY - 18, 62, Math.PI, 0); ctx.fill();
        ctx.fillStyle = "#5b1a8a"; for (let i = 0; i < 5; i++) ctx.fillRect(VX - 62, HY - 22 - i * 11, 124, 2 + i * 0.9);
        ctx.fillStyle = "#1a0a3a"; ctx.fillRect(-10, HY, VW + 20, VH - HY + 20);
        // side buildings (back to front)
        const bs = buildings.slice().sort((p, q) => q.z - p.z);
        for (const b of bs) { if (b.z < 4) continue; const k = kOf(b.z), x = sx(b.side * 2.55, b.z), w = b.w * k * 1.5, h = b.h * k * 1.9, y = sy(b.z), left = b.side > 0 ? x : x - w; ctx.fillStyle = `hsl(${b.hue} 55% ${14 + k * 8}%)`; ctx.fillRect(left, y - h, w, h); ctx.fillStyle = `hsl(${b.hue} 100% 65%)`; ctx.fillRect(left, y - h, w, Math.max(1, 2.5 * k)); for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) if ((r * 7 + c * 3 + Math.floor(b.z / 200)) % 3) { ctx.fillStyle = `hsla(${b.hue} 100% 75%,0.8)`; ctx.fillRect(left + w * (0.12 + c * 0.3), y - h + h * (0.12 + r * 0.14), w * 0.16, h * 0.07); } }
        // road: perspective bands
        const roadW = (z) => 1.5 * LANEW * kOf(z), N = 40;
        for (let i = N; i > 0; i--) {
          const z1 = FAR * Math.pow(i / N, 2.2), z2 = FAR * Math.pow((i - 1) / N, 2.2), y1 = sy(z1), y2 = sy(z2), band = Math.floor((z1 + dist) / 70) % 2;
          ctx.fillStyle = band ? "#2a2540" : "#332d4d"; ctx.beginPath(); ctx.moveTo(VX - roadW(z1), y1); ctx.lineTo(VX + roadW(z1), y1); ctx.lineTo(VX + roadW(z2), y2); ctx.lineTo(VX - roadW(z2), y2); ctx.fill();
          if (band) { ctx.fillStyle = "#ffffff30"; for (const e of [-0.5, 0.5]) { const xa = sx(e, z1), xb = sx(e, z2); ctx.beginPath(); ctx.moveTo(xa - 1.5 * kOf(z1), y1); ctx.lineTo(xa + 1.5 * kOf(z1), y1); ctx.lineTo(xb + 1.5 * kOf(z2), y2); ctx.lineTo(xb - 1.5 * kOf(z2), y2); ctx.fill(); } }
        }
        for (const s of [-1, 1]) { ctx.strokeStyle = s < 0 ? "#00e5ff" : "#ff3df0"; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx(s * 1.5, FAR), sy(FAR)); ctx.lineTo(sx(s * 1.5, 0), sy(0)); ctx.stroke(); ctx.shadowBlur = 0; }
        // world objects, far to near
        const items = [];
        for (const o of obs) items.push({ z: o.z, d: () => drawObs(ctx, o) }); for (const c of coins) items.push({ z: c.z, d: () => drawCoin(ctx, c) }); for (const p of pw) items.push({ z: p.z, d: () => drawPw(ctx, p) });
        items.push({ z: Z0, d: () => drawRunner(ctx) }); items.sort((p, q) => q.z - p.z); for (const it of items) if (it.z > -30 && it.z < FAR) it.d();
        for (const q of parts) { ctx.globalAlpha = clamp(q.life * 2, 0, 1); ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
        for (const q of texts) { ctx.globalAlpha = clamp(q.life * 2, 0, 1); txt(ctx, q.t, q.x, q.y, 18, "#fff"); } ctx.globalAlpha = 1;
        if (flash > 0) { ctx.fillStyle = `rgba(255,60,120,${flash * 0.4})`; ctx.fillRect(-10, -10, VW + 20, VH + 20); }
        if (hint > 0 && alive) txt(ctx, "swipe ◀ ▶ lanes · ▲ jump · ▼ slide", VX, VH - 14, 12, "#ffffffcc");
        const mph = Math.round(speed / 6); txt(ctx, mph + " km/h", VW - 8, 22, 12, "#ffffff99", "right");
        ctx.restore(); ctx.restore();
      },
    };
    function drawObs(ctx, o) {
      const k = kOf(o.z), x = sx(o.l - 1, o.z), y = sy(o.z), w = LANEW * 0.82 * k;
      if (o.t === "low") { ctx.fillStyle = "#0008"; ctx.fillRect(x - w / 2, y - 2 * k, w, 4 * k); const h = 34 * k; ctx.fillStyle = "#ff3d6b"; ctx.shadowColor = "#ff3d6b"; ctx.shadowBlur = 10 * k; ctx.fillRect(x - w / 2, y - h, w, h * 0.55); ctx.fillStyle = "#fff"; for (let i = 0; i < 4; i++) ctx.fillRect(x - w / 2 + i * w / 4, y - h, w / 8, h * 0.55); ctx.shadowBlur = 0; ctx.fillStyle = "#552"; ctx.fillRect(x - w / 2, y - h * 0.45, 3 * k, h * 0.45); ctx.fillRect(x + w / 2 - 3 * k, y - h * 0.45, 3 * k, h * 0.45); }
      else if (o.t === "high") { const h = 100 * k, top = y - h; ctx.fillStyle = "#222"; ctx.fillRect(x - w / 2, top, 4 * k, h); ctx.fillRect(x + w / 2 - 4 * k, top, 4 * k, h); ctx.fillStyle = "#ffb300"; ctx.shadowColor = "#ffb300"; ctx.shadowBlur = 10 * k; ctx.fillRect(x - w / 2, top, w, 22 * k); ctx.shadowBlur = 0; ctx.fillStyle = "#111"; for (let i = 0; i < 5; i++) ctx.fillRect(x - w / 2 + i * w / 5, top, w / 10, 22 * k); }
      else { const h = 92 * k; ctx.fillStyle = "#0008"; ctx.fillRect(x - w / 2, y - 2 * k, w, 5 * k); const g = ctx.createLinearGradient(0, y - h, 0, y); g.addColorStop(0, "#00e5ff"); g.addColorStop(1, "#4b2fa0"); ctx.fillStyle = g; ctx.fillRect(x - w / 2, y - h, w, h); ctx.fillStyle = "#ffffff30"; for (let i = 1; i < 4; i++) ctx.fillRect(x - w / 2, y - h + i * h / 4, w, 2 * k); ctx.fillStyle = "#fff"; ctx.fillRect(x - w / 2 + 4 * k, y - h * 0.8, w * 0.3, h * 0.18); ctx.fillRect(x + w * 0.1, y - h * 0.8, w * 0.3, h * 0.18); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2 * k; ctx.strokeRect(x - w / 2, y - h, w, h); }
    }
    function drawCoin(ctx, c) { const k = kOf(c.z), x = sx(c.l - 1, c.z), y = sy(c.z) - 26 * k - c.y * k, r = 11 * k, sq = Math.abs(Math.cos(t * 4 + c.z * 0.02)); ctx.fillStyle = "#ffd24a"; ctx.shadowColor = "#ffd24a"; ctx.shadowBlur = 8 * k; ctx.beginPath(); ctx.ellipse(x, y, Math.max(1, r * sq), r, 0, 0, 7); ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = "#fff6b0"; ctx.beginPath(); ctx.ellipse(x - r * 0.2 * sq, y - r * 0.25, Math.max(0.5, r * 0.3 * sq), r * 0.3, 0, 0, 7); ctx.fill(); }
    function drawPw(ctx, p) { const k = kOf(p.z), x = sx(p.l - 1, p.z), y = sy(p.z) - 40 * k - Math.sin(t * 4) * 6 * k, r = 17 * k, col = p.k === "magnet" ? "#ff4d8d" : p.k === "shield" ? "#6bd6ff" : "#ffd24a"; ctx.fillStyle = col + "55"; ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, 7); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = `900 ${Math.max(8, 15 * k)}px system-ui`; ctx.textAlign = "center"; ctx.fillText(p.k === "magnet" ? "U" : p.k === "shield" ? "S" : "×2", x, y + 5 * k); }
    function drawRunner(ctx) {
      const k = kOf(Z0), x = sx(laneX, Z0), gy = sy(Z0), jy = jump * k * 0.9, y = gy - jy, run = t * 14, sl = slide > 0 && jump < 5, S = 40 * k;
      ctx.fillStyle = "#0007"; ctx.beginPath(); ctx.ellipse(x, gy, S * 0.55 * (1 - jy / 160), S * 0.16, 0, 0, 7); ctx.fill();
      if (shield > 0) { ctx.strokeStyle = "#6bd6ff"; ctx.shadowColor = "#6bd6ff"; ctx.shadowBlur = 14; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - S * 1.15, S * 1.3, 0, 7); ctx.stroke(); ctx.shadowBlur = 0; }
      ctx.save(); ctx.translate(x, y); if (!alive) ctx.rotate(Math.min(1.4, deadT * 4));
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      const limb = (x1, y1, x2, y2, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
      if (sl) { limb(-S * 0.7, -S * 0.3, S * 0.5, -S * 0.25, S * 0.5, "#ff4d8d"); ctx.fillStyle = "#ffd9b8"; ctx.beginPath(); ctx.arc(S * 0.62, -S * 0.32, S * 0.26, 0, 7); ctx.fill(); limb(-S * 0.7, -S * 0.3, -S * 1.1, -S * 0.08, S * 0.3, "#2d1b6b"); }
      else {
        const sw = jump > 4 ? 0.9 : Math.sin(run), lh = jump > 4 ? -0.6 : 1;
        limb(-S * 0.1, -S * 0.9, -S * 0.1 + sw * S * 0.5, -S * 0.12 * (jump > 4 ? 2.2 : 1), S * 0.3, "#2d1b6b"); limb(S * 0.1, -S * 0.9, S * 0.1 - sw * S * 0.5, -S * 0.1 * (jump > 4 ? 1.4 : 1), S * 0.3, "#3b2a8a");
        limb(0, -S * 1.45, 0, -S * 0.9, S * 0.55, "#ff4d8d");
        limb(0, -S * 1.35, sw * S * 0.55, -S * 1.0 + (jump > 4 ? -S * 0.5 : 0) * lh, S * 0.2, "#ffd9b8"); limb(0, -S * 1.35, -sw * S * 0.55, -S * 1.0, S * 0.2, "#ffd9b8");
        ctx.fillStyle = "#ffd9b8"; ctx.beginPath(); ctx.arc(0, -S * 1.85, S * 0.3, 0, 7); ctx.fill(); ctx.fillStyle = "#00e5ff"; ctx.beginPath(); ctx.arc(0, -S * 1.93, S * 0.31, Math.PI, 0); ctx.fill(); ctx.fillStyle = "#111"; ctx.fillRect(S * 0.02, -S * 1.88, S * 0.18, S * 0.07);
        ctx.fillStyle = "#00e5ff"; ctx.shadowColor = "#00e5ff"; ctx.shadowBlur = 8; ctx.fillRect(-S * 0.27, -S * 1.28, S * 0.54, S * 0.07); ctx.shadowBlur = 0;
      }
      ctx.restore();
    }
  });

  /* =========================== FRUIT SLASH =========================== */
  const FRUITS = [
    { n: "watermelon", rind: "#2e9d3f", skin: "#3fbf55", inner: "#ff4d6d", seed: "#222", r: 32 },
    { n: "orange", rind: "#e8820c", skin: "#ffa726", inner: "#ffcc66", seed: "#fff", r: 27 },
    { n: "apple", rind: "#b71c1c", skin: "#ef5350", inner: "#fff5d6", seed: "#6b3a1e", r: 26 },
    { n: "kiwi", rind: "#7a5a2a", skin: "#a47b3f", inner: "#9be15d", seed: "#222", r: 24 },
    { n: "lemon", rind: "#c8b400", skin: "#ffee58", inner: "#fff7a8", seed: "#fff", r: 25 },
    { n: "plum", rind: "#4a148c", skin: "#7e3fb8", inner: "#d98bff", seed: "#4a148c", r: 24 },
  ];
  games.fruitslash = mk("fruitslash", "🍉 Fruit Slash", VW, VH, (a) => {
    let fr = [], halves = [], parts = [], stains = [], blade = [], texts = [], score = 0, lives = 3, t = 0, spawnT = 0.6, wave = 0, combo = 0, comboT = 0, comboN = 0, frenzy = 0, shake = 0, flash = 0, alive = true, deadT = 0, down = false, lastP = null, sliced = 0, hint = 5, slow = 0;
    const hud = () => a.live(score) || a.hud(`🍉 ${score}   ${"❤️".repeat(lives)}${"🖤".repeat(Math.max(0, 3 - lives))}${frenzy > 0 ? "  🍌×2" : ""}`);
    hud();
    const launch = (kind) => {
      const x = rnd(50, VW - 50), tgt = VW / 2 + rnd(-70, 70), vy = rnd(640, 760) * (1 + Math.min(0.12, wave * 0.01)), T = 2 * vy / 560, vx = (tgt - x) / T;
      const f = FRUITS[ri(0, FRUITS.length - 1)];
      fr.push({ x, y: VH + 30, vx, vy: -vy, rot: rnd(0, 6), vr: rnd(-4, 4), kind, f, r: kind === "bomb" ? 26 : kind === "banana" ? 24 : f.r, sliced: false, missed: false });
    };
    const lose = () => { lives--; shake = 8; flash = 1; a.sfx("bad"); HUB.haptic("heavy"); hud(); if (lives <= 0) { alive = false; deadT = 0; } };
    const cut = (f, ang) => {
      f.sliced = true; sliced++; a.sfx("pop"); a.tone(700 + Math.random() * 300, 0.06, "triangle", 0.08);
      for (let s = -1; s <= 1; s += 2) halves.push({ x: f.x, y: f.y, vx: f.vx + s * rnd(60, 120) * Math.cos(ang + 1.57) , vy: f.vy * 0.4 - rnd(20, 100), rot: f.rot, vr: s * rnd(2, 6), side: s, ang, f: f.f, r: f.r, life: 2 });
      stains.push({ x: f.x, y: f.y, r: f.r * 1.5, c: f.f.inner, life: 4 });
      for (let i = 0; i < 14; i++) { const q = rnd(0, 6.28), v = rnd(60, 280); parts.push({ x: f.x, y: f.y, vx: Math.cos(q) * v, vy: Math.sin(q) * v - 60, life: rnd(0.4, 0.9), c: i % 3 ? f.f.inner : f.f.skin, r: rnd(2, 4.5) }); }
    };
    const slice = (x0, y0, x1, y1) => {
      const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-6, ang = Math.atan2(dy, dx);
      for (const f of fr) {
        if (f.sliced) continue;
        const u = clamp(((f.x - x0) * dx + (f.y - y0) * dy) / l2, 0, 1), d = Math.hypot(f.x - (x0 + dx * u), f.y - (y0 + dy * u));
        if (d > f.r + 3 || Math.hypot(dx, dy) < 4) continue;
        if (f.kind === "bomb") { f.sliced = true; lose(); a.burst(f.x * a.w / VW, f.y * a.w / VW, "#ff6a1a", 30, 260); combo = 0; texts.push({ t: "BOOM!", x: f.x, y: f.y, life: 1, col: "#ff6a1a" }); continue; }
        cut(f, ang);
        if (f.kind === "banana") { frenzy = 5; slow = 0.35; texts.push({ t: "FRENZY ×2!", x: VW / 2, y: 200, life: 1.3, col: "#ffee58" }); a.sfx("win"); }
        const pts = (frenzy > 0 ? 2 : 1); score += pts; comboT = 0.22; comboN++; hud();
      }
      if (comboT > 0 && comboN >= 3 && combo !== comboN) { combo = comboN; const bonus = comboN; score += bonus; texts.push({ t: `COMBO ×${comboN}  +${bonus}`, x: clamp(x1, 70, VW - 70), y: clamp(y1 - 30, 60, 400), life: 1, col: "#6bff9a" }); a.sfx("good"); hud(); }
    };
    return {
      down(x, y) { down = true; const [px, py] = [x / (a.w / VW), y / (a.w / VW)]; lastP = [px, py]; blade = [[px, py, t]]; },
      move(x, y) { if (!down || !alive) return; const px = x / (a.w / VW), py = y / (a.w / VW); if (lastP) slice(lastP[0], lastP[1], px, py); blade.push([px, py, t]); lastP = [px, py]; },
      up() { down = false; lastP = null; comboN = 0; combo = 0; },
      update(dt0) {
        const dt = dt0 * (slow > 0 ? 0.55 : 1); t += dt0; slow = Math.max(0, slow - dt0); hint -= dt0; flash = Math.max(0, flash - dt0 * 2); shake *= 0.88;
        if (comboT > 0) { comboT -= dt0; if (comboT <= 0) { comboN = 0; combo = 0; } }
        if (!alive) { deadT += dt0; if (deadT > 1.3 && deadT < 50) { deadT = 99; a.finish(score); } }
        else {
          frenzy = Math.max(0, frenzy - dt0); spawnT -= dt0;
          if (spawnT <= 0) { wave++; const n = frenzy > 0 ? ri(3, 5) : ri(1, Math.min(4, 1 + Math.floor(wave / 6))); for (let i = 0; i < n; i++) { const r = Math.random(); launch(frenzy > 0 ? "fruit" : r < Math.min(0.2, 0.06 + wave * 0.006) ? "bomb" : r > 0.97 ? "banana" : "fruit"); } spawnT = frenzy > 0 ? 0.55 : Math.max(0.55, 1.25 - wave * 0.016) + rnd(0, 0.35); }
        }
        for (const f of fr) { f.vy += 560 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; if (!f.sliced && !f.missed && f.y > VH + 40 && f.vy > 0) { f.missed = true; if (f.kind !== "bomb" && alive) lose(); } }
        fr = fr.filter((f) => !f.sliced && !(f.y > VH + 60 && f.vy > 0));
        for (const h of halves) { h.vy += 560 * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt; h.life -= dt; } halves = halves.filter((h) => h.life > 0 && h.y < VH + 60);
        for (const p of parts) { p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; } parts = parts.filter((p) => p.life > 0);
        for (const s of stains) s.life -= dt0; stains = stains.filter((s) => s.life > 0);
        for (const q of texts) { q.life -= dt0; q.y -= dt0 * 30; } texts = texts.filter((q) => q.life > 0);
        blade = blade.filter((b) => t - b[2] < 0.22);
      },
      draw(ctx) {
        begin(ctx, a); ctx.save(); if (shake > 0.5) ctx.translate(rnd(-shake, shake), rnd(-shake, shake));
        const bg = ctx.createLinearGradient(0, 0, 0, VH); bg.addColorStop(0, frenzy > 0 ? "#5a3a00" : "#3b2410"); bg.addColorStop(1, frenzy > 0 ? "#2a1a00" : "#1c110a"); ctx.fillStyle = bg; ctx.fillRect(-10, -10, VW + 20, VH + 20);
        ctx.strokeStyle = "#ffffff0d"; ctx.lineWidth = 6; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(0, i * 62 + 10); ctx.lineTo(VW, i * 62 - 14); ctx.stroke(); }
        for (const s of stains) { ctx.globalAlpha = clamp(s.life / 4, 0, 1) * 0.35; ctx.fillStyle = s.c; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
        for (const f of fr) drawFruit(ctx, f); for (const h of halves) drawHalf(ctx, h);
        for (const p of parts) { ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
        if (blade.length > 1) { for (let i = 1; i < blade.length; i++) { const age = (t - blade[i][2]) / 0.22, w = (1 - age) * 9; ctx.strokeStyle = `rgba(255,255,255,${1 - age})`; ctx.lineWidth = Math.max(1, w); ctx.lineCap = "round"; ctx.shadowColor = "#9be8ff"; ctx.shadowBlur = 12; ctx.beginPath(); ctx.moveTo(blade[i - 1][0], blade[i - 1][1]); ctx.lineTo(blade[i][0], blade[i][1]); ctx.stroke(); } ctx.shadowBlur = 0; }
        for (const q of texts) { ctx.globalAlpha = clamp(q.life * 2, 0, 1); ctx.strokeStyle = "#000a"; ctx.lineWidth = 4; ctx.font = "900 20px system-ui"; ctx.textAlign = "center"; ctx.strokeText(q.t, q.x, q.y); txt(ctx, q.t, q.x, q.y, 20, q.col); } ctx.globalAlpha = 1;
        if (flash > 0) { ctx.fillStyle = `rgba(255,80,60,${flash * 0.35})`; ctx.fillRect(-10, -10, VW + 20, VH + 20); }
        if (hint > 0 && alive) txt(ctx, "swipe to slice · avoid bombs · don't drop fruit", VW / 2, VH - 16, 12, "#ffffffbb");
        if (!alive) { ctx.fillStyle = "#0008"; ctx.fillRect(0, VH / 2 - 40, VW, 80); txt(ctx, "GAME OVER", VW / 2, VH / 2 + 10, 34, "#fff"); }
        ctx.restore(); ctx.restore();
      },
    };
    function drawFruit(ctx, f) {
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot);
      if (f.kind === "bomb") { const g = ctx.createRadialGradient(-8, -8, 3, 0, 0, f.r); g.addColorStop(0, "#666"); g.addColorStop(1, "#111"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, f.r, 0, 7); ctx.fill(); ctx.strokeStyle = "#aaa"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -f.r); ctx.quadraticCurveTo(10, -f.r - 12, 18, -f.r - 8); ctx.stroke(); ctx.fillStyle = Math.sin(t * 20) > 0 ? "#ffcc00" : "#ff5500"; ctx.beginPath(); ctx.arc(18, -f.r - 8, 5, 0, 7); ctx.fill(); ctx.fillStyle = "#e33"; ctx.font = "900 18px system-ui"; ctx.textAlign = "center"; ctx.fillText("☠", 0, 6); }
      else if (f.kind === "banana") { ctx.strokeStyle = "#d4b400"; ctx.lineWidth = 17; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(0, 8, 22, 3.6, 5.8); ctx.stroke(); ctx.strokeStyle = "#ffee58"; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(0, 8, 22, 3.6, 5.8); ctx.stroke(); ctx.fillStyle = "#6b4b13"; ctx.fillRect(-24, -11, 5, 7); }
      else { const g = ctx.createRadialGradient(-f.r * 0.35, -f.r * 0.35, 2, 0, 0, f.r * 1.1); g.addColorStop(0, f.f.skin); g.addColorStop(1, f.f.rind); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, f.r, 0, 7); ctx.fill(); if (f.f.n === "watermelon") { ctx.strokeStyle = "#1f6f2e"; ctx.lineWidth = 3; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(i) * 7 + 3, f.r, 0, -1.4, 1.4); ctx.stroke(); } } ctx.fillStyle = "#ffffff55"; ctx.beginPath(); ctx.ellipse(-f.r * 0.35, -f.r * 0.4, f.r * 0.28, f.r * 0.16, -0.6, 0, 7); ctx.fill(); if (f.f.n === "apple") { ctx.strokeStyle = "#5a3a1e"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -f.r + 3); ctx.lineTo(3, -f.r - 8); ctx.stroke(); ctx.fillStyle = "#4caf50"; ctx.beginPath(); ctx.ellipse(8, -f.r - 4, 8, 4, 0.5, 0, 7); ctx.fill(); } }
      ctx.restore();
    }
    function drawHalf(ctx, h) {
      ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.rot); ctx.globalAlpha = clamp(h.life, 0, 1);
      const a0 = h.side > 0 ? 0 : Math.PI;
      ctx.fillStyle = h.f.skin; ctx.beginPath(); ctx.arc(0, 0, h.r, a0, a0 + Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = h.f.rind; ctx.beginPath(); ctx.arc(0, 0, h.r, a0, a0 + Math.PI); ctx.arc(0, 0, h.r - 4, a0 + Math.PI, a0, true); ctx.closePath(); ctx.fill();
      ctx.fillStyle = h.f.inner; ctx.beginPath(); ctx.arc(0, 0, h.r - 4, a0, a0 + Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = h.f.seed; for (let i = 0; i < 5; i++) { const q = a0 + 0.4 + i * 0.58; ctx.beginPath(); ctx.ellipse(Math.cos(q) * h.r * 0.5, Math.sin(q) * h.r * 0.5, 2.2, 3.4, q, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  });
})();
