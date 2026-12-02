/* Fox Dash: a side-scrolling platformer in the classic run-and-jump style (original hero, art and levels).
   One-touch controls: the fox auto-runs, tap to jump (hold = higher), stomp enemies, grab coins, reach the flag. */
(function () {
  const HUB = window.HUB, A = HUB.arc, games = A.games, mk = A.mk;
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ri = (a, b) => Math.floor(rnd(a, b + 1));
  const VW = 340, VH = 520, T = 17, GR = 19, OY = 340 - GR * T, ROWS = 32;
  const txt = (ctx, t, x, y, size, col, al) => { ctx.font = `900 ${size}px system-ui`; ctx.textAlign = al || "center"; ctx.fillStyle = col || "#fff"; ctx.fillText(t, x, y); };

  games.foxdash = mk("foxdash", "🦊 Fox Dash", VW, VH, (a) => {
    const tiles = new Map(), coins = [], foes = [], flags = [], parts = [], texts = [];
    let genC = 0, genLv = 0, lvl = 0, score = 0, hearts = 3, inv = 0, t = 0, banner = null, cleared = 0, passed = 0, combo = 0, over = false;
    const P = { x: 4 * T, y: GR * T + OY - 1, vx: 0, vy: 0, ground: false, jumpHeld: false, coyote: 0, buffer: 0, face: 1, anim: 0, bounce: 0 };
    const col = (c) => { let r = tiles.get(c); if (!r) { r = new Uint8Array(ROWS); tiles.set(c, r); } return r; };
    const solid = (c, r) => { const k = tiles.get(c); return !!k && (k[r] === 1 || k[r] === 2); };
    const hud = () => a.live(score) || a.hud(`🦊 ${score}   ${"❤️".repeat(Math.max(0, hearts))}   Lv ${lvl + 1}`);
    const speedOf = () => (5.4 + Math.min(3.0, lvl * 0.4)) * T;
    const ground = (c0, c1, h) => { for (let c = c0; c < c1; c++) { const k = col(c); for (let r = GR - (h || 0); r < ROWS; r++) k[r] = 1; } };
    const coinLine = (c0, n, row, step) => { for (let i = 0; i < n; i++) coins.push({ x: (c0 + i * (step || 1) + 0.5) * T, y: row * T + OY + T / 2, got: false, ph: Math.random() * 6 }); };
    const coinArc = (c0, n, row, hgt) => { for (let i = 0; i < n; i++) { const u = i / (n - 1 || 1); coins.push({ x: (c0 + i * 0.9 + 0.5) * T, y: (row - Math.sin(u * Math.PI) * hgt) * T + OY + T / 2, got: false, ph: i }); } };
    const foe = (c, h) => foes.push({ x: (c + 0.5) * T, y: (GR - (h || 0)) * T + OY, vx: -T * (1.4 + Math.min(1.2, lvl * 0.15)), dead: 0, ph: Math.random() * 6 });
    const genLevel = () => {
      let c = genC; const lg = genLv++; const len = 52 + Math.min(60, lg * 6);
      if (c === 0) { ground(0, 12, 0); c = 12; } else { ground(c, c + 6, 0); c += 6; }
      const end = c + len;
      while (c < end) {
        const roll = Math.random(), d = Math.min(1, lg / 8);
        if (roll < 0.22 + d * 0.1) { const w = ri(2, 3 + (lg > 3 ? 1 : 0)); coinArc(c - 1, w + 2, GR - 1, 2.6); c += w; const n = ri(4, 6); ground(c, c + n, 0); c += n; }
        else if (roll < 0.40) { const w = ri(2, 3), h = ri(1, 2); ground(c, c + 3, 0); c += 3; ground(c, c + w, h); coinLine(c, w, GR - h - 2); c += w; ground(c, c + 3, 0); c += 3; }
        else if (roll < 0.56) { const n = ri(4, 7); ground(c, c + n + 2, 0); foe(c + n - 1, 0); if (Math.random() < 0.5) foe(c + 2, 0); coinLine(c + 1, 3, GR - 4); c += n + 2; }
        else if (roll < 0.68) { const n = ri(1, 2 + (lg > 2 ? 1 : 0)); ground(c, c + 3, 0); c += 3; for (let i = 0; i < n; i++) { ground(c, c + 1, 0); col(c)[GR - 1] = 3; c += 1; } coinArc(c - n - 1, n + 3, GR - 1, 2.8); ground(c, c + 3, 0); c += 3; }
        else if (roll < 0.80) { ground(c, c + 9, 0); const pc = c + 2, pr = GR - 4; for (let i = 0; i < 4; i++) col(pc + i)[pr] = 2; coinLine(pc, 4, pr - 1); if (lg > 1) foe(c + 7, 0); c += 9; }
        else if (roll < 0.90) { ground(c, c + 2, 0); c += 2; for (let i = 1; i <= 3; i++) { ground(c, c + 1, i); c += 1; } coinLine(c - 3, 3, GR - 5); for (let i = 2; i >= 0; i--) { ground(c, c + 1, i); c += 1; } ground(c, c + 2, 0); c += 2; }
        else { const n = ri(5, 8); ground(c, c + n, 0); coinLine(c, n, GR - 1); c += n; }
      }
      ground(c, c + 12, 0); flags.push({ c: c + 5, lvl: lg, done: false }); genC = c + 12;
    };
    const ensure = () => { while (genC < P.x / T + 70) genLevel(); };
    genLevel();
    const burst = (x, y, c, n) => a.burst(x - camX(), y, c, n, 140);
    const camX = () => Math.max(0, P.x - 96);
    const hurt = () => {
      if (inv > 0 || over) return; hearts--; inv = 1.6; combo = 0; a.sfx("bad"); a.shake(8); HUB.haptic("heavy"); P.vy = -13 * T; hud();
      if (hearts <= 0) { over = true; a.finish(score); }
    };
    const respawn = () => {
      let c = Math.floor(P.x / T) + 1; for (let g = 0; g < 80; g++, c++) if (solid(c, GR) && solid(c + 1, GR) && solid(c + 2, GR) && !solid(c, GR - 1)) break;
      P.x = c * T + T / 2; P.y = GR * T + OY - 1; P.vx = 0; P.vy = 0; inv = 1.5;
    };
    const jump = () => { if (P.coyote > 0) { P.vy = -19.6 * T; P.coyote = 0; P.ground = false; P.jumpHeld = true; a.tone(520, 0.08, "square", 0.06); P.bounce = 0; } else P.buffer = 0.12; };
    const gen2 = () => { ensure(); };
    a.dbg = { state: () => ({ x: P.x / T, y: P.y, score, hearts, lvl: lvl + 1, over }), jump };
    (A.dbg = A.dbg || {}).foxdash = a.dbg;
    hud();
    return {
      down() { P.jumpHeld = true; jump(); },
      up() { P.jumpHeld = false; if (P.vy < -7 * T) P.vy *= 0.45; },
      key(k) { if (k === " " || k === "ArrowUp") { P.jumpHeld = true; jump(); setTimeout(() => { P.jumpHeld = false; if (P.vy < -7 * T) P.vy *= 0.45; }, 160); } },
      update(dt) {
        if (over) return; t += dt;
        if (HUB.arc.showdown && t > 90) { over = true; a.finish(score); return; } inv = Math.max(0, inv - dt); P.anim += dt * 12;
        gen2();
        for (let s = 0; s < 2; s++) {
          const h = dt / 2, sp = speedOf();
          P.vx = sp;
          const g = (P.vy < 0 ? (P.jumpHeld ? 36 : 70) : 70) * T;
          P.vy = Math.min(P.vy + g * h, 26 * T);
          // horizontal
          const hw = T * 0.32, hh = T * 0.9;
          let nx = P.x + P.vx * h;
          const rows0 = Math.floor((P.y - hh + 1) / T - OY / T), rows1 = Math.floor((P.y - 1) / T - OY / T);
          let blocked = false;
          for (let r = rows0; r <= rows1; r++) { const c = Math.floor((nx + hw) / T); if (solid(c, r)) { nx = c * T - hw - 0.01; blocked = true; break; } }
          P.x = nx; P.blocked = blocked;
          // vertical
          let ny = P.y + P.vy * h; P.ground = false;
          const cl = Math.floor((P.x - hw + 1) / T), cr = Math.floor((P.x + hw - 1) / T);
          if (P.vy >= 0) { const r = Math.floor((ny - OY) / T); for (let c = cl; c <= cr; c++) if (solid(c, r) && P.y - OY <= r * T + 3) { ny = r * T + OY; P.vy = 0; P.ground = true; break; } }
          else { const r = Math.floor((ny - hh - OY) / T); for (let c = cl; c <= cr; c++) if (solid(c, r)) { ny = (r + 1) * T + OY + hh + 0.01; P.vy = 0; a.sfx("step"); break; } }
          P.y = ny;
          if (P.ground) { P.coyote = 0.1; if (P.buffer > 0) { P.buffer = 0; jump(); } } else P.coyote = Math.max(0, P.coyote - h);
        }
        P.buffer = Math.max(0, P.buffer - dt);
        // spikes
        const cc = Math.floor(P.x / T), rr = Math.floor((P.y - 3 - OY) / T);
        if (tiles.get(cc) && tiles.get(cc)[rr] === 3) hurt();
        // pit
        if (P.y > VH + 60) { hearts--; a.sfx("bad"); a.shake(10); hud(); if (hearts <= 0) { over = true; a.finish(score); return; } respawn(); }
        // coins
        for (const k of coins) { if (k.got) continue; if (Math.abs(k.x - P.x) < T * 0.9 && Math.abs(k.y - (P.y - T * 0.45)) < T * 0.95) { k.got = true; score += 10; a.sfx("coin"); hud(); texts.push({ s: "+10", x: k.x, y: k.y, l: 0.7 }); burst(k.x, k.y, "#ffd54a", 5); } }
        // enemies
        for (const f of foes) {
          if (f.dead) { f.dead += dt; continue; }
          f.x += f.vx * dt; const c = Math.floor((f.x + Math.sign(f.vx) * T * 0.4) / T);
          if (solid(c, GR - 1) || !solid(c, GR)) f.vx *= -1;
          const dx = Math.abs(f.x - P.x), dy = (P.y - T * 0.45) - (f.y - T * 0.4);
          if (dx < T * 0.75 && Math.abs(dy) < T * 0.85) {
            if (P.vy > 40 && P.y - T * 0.5 < f.y - T * 0.35) { f.dead = 0.001; P.vy = (P.jumpHeld ? -17 : -12) * T; combo++; const pts = 50 * Math.min(4, combo); score += pts; a.sfx("capture"); a.shake(4); burst(f.x, f.y - 6, "#c26bff", 12); texts.push({ s: `+${pts}`, x: f.x, y: f.y - 20, l: 0.9 }); hud(); }
            else hurt();
          }
        }
        if (P.ground) combo = 0;
        for (let i = foes.length - 1; i >= 0; i--) if (foes[i].dead > 0.5 || foes[i].x < P.x - 400) foes.splice(i, 1);
        for (let i = coins.length - 1; i >= 0; i--) if (coins[i].x < P.x - 300) coins.splice(i, 1);
        // progress + flag
        const col0 = Math.floor(P.x / T); if (col0 > passed) { score += col0 - passed; passed = col0; if (!(col0 % 4)) hud(); }
        for (const f of flags) if (!f.done && P.x > f.c * T) { f.done = true; cleared++; const bonus = 100 + 25 * f.lvl; score += bonus; lvl = f.lvl + 1; a.sfx("win"); HUB.confetti && HUB.confetti(20); banner = { t: 2, a: `LEVEL ${f.lvl + 1} CLEAR!`, b: `+${bonus}  ·  faster next` }; hud(); }
        for (let i = flags.length - 1; i >= 0; i--) if (flags[i].c * T < P.x - 500) flags.splice(i, 1);
        for (const k of tiles.keys()) if (k < P.x / T - 30) tiles.delete(k);
        texts.forEach((q) => { q.l -= dt; q.y -= 24 * dt; }); for (let i = texts.length - 1; i >= 0; i--) if (texts[i].l <= 0) texts.splice(i, 1);
        if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
      },
      draw(ctx) {
        ctx.save(); ctx.scale(a.w / VW, a.w / VW);
        const cx = camX();
        const sky = ctx.createLinearGradient(0, 0, 0, 340); sky.addColorStop(0, "#4fb3ff"); sky.addColorStop(1, "#bfe9ff"); ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
        // parallax hills + clouds
        ctx.fillStyle = "#8ed99c"; ctx.beginPath(); ctx.moveTo(0, 340); for (let x = 0; x <= VW; x += 10) ctx.lineTo(x, 300 - 36 * Math.abs(Math.sin((x + cx * 0.25) / 70))); ctx.lineTo(VW, 340); ctx.fill();
        ctx.fillStyle = "#5fc07a"; ctx.beginPath(); ctx.moveTo(0, 340); for (let x = 0; x <= VW; x += 10) ctx.lineTo(x, 318 - 22 * Math.abs(Math.sin((x + cx * 0.5) / 45 + 1))); ctx.lineTo(VW, 340); ctx.fill();
        ctx.fillStyle = "#ffffffd0"; for (let i = 0; i < 5; i++) { const x = ((i * 130 - cx * 0.12) % 520 + 520) % 520 - 90, y = 50 + (i * 37) % 120; ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.arc(x + 16, y - 6, 18, 0, 7); ctx.arc(x + 34, y, 13, 0, 7); ctx.fill(); }
        // tiles
        const c0 = Math.floor(cx / T) - 1, c1 = c0 + Math.ceil(VW / T) + 3;
        for (let c = c0; c <= c1; c++) {
          const k = tiles.get(c); if (!k) continue; const x = c * T - cx;
          for (let r = 0; r < ROWS; r++) {
            const v = k[r]; if (!v) continue; const y = r * T + OY; if (y > VH) break;
            if (v === 1) { const top = !(k[r - 1] === 1 || k[r - 1] === 2); ctx.fillStyle = "#9a6a3b"; ctx.fillRect(x, y, T + 0.6, T + 0.6); ctx.fillStyle = "#83572d"; ctx.fillRect(x + 3, y + 5, 3, 3); ctx.fillRect(x + 10, y + 11, 3, 3); if (top) { ctx.fillStyle = "#4fcf57"; ctx.fillRect(x, y, T + 0.6, 5); ctx.fillStyle = "#38b043"; ctx.fillRect(x, y + 4, T + 0.6, 2); } }
            else if (v === 2) { ctx.fillStyle = "#d9823b"; ctx.fillRect(x, y, T, T); ctx.strokeStyle = "#8d4a16"; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, T - 1.5, T - 1.5); ctx.beginPath(); ctx.moveTo(x, y + T / 2); ctx.lineTo(x + T, y + T / 2); ctx.moveTo(x + T / 2, y); ctx.lineTo(x + T / 2, y + T / 2); ctx.stroke(); }
            else if (v === 3) { ctx.fillStyle = "#cfd8e3"; ctx.beginPath(); ctx.moveTo(x + 1, y + T); ctx.lineTo(x + T / 4, y + 2); ctx.lineTo(x + T / 2, y + T); ctx.lineTo(x + T * 0.75, y + 2); ctx.lineTo(x + T - 1, y + T); ctx.fill(); ctx.strokeStyle = "#6b7a8c"; ctx.lineWidth = 1; ctx.stroke(); }
          }
        }
        // flags
        for (const f of flags) { const x = f.c * T - cx; if (x < -30 || x > VW + 30) continue; ctx.fillStyle = "#eee"; ctx.fillRect(x, GR * T + OY - 8 * T, 3, 8 * T); ctx.fillStyle = "#ff4d6d"; ctx.beginPath(); ctx.moveTo(x + 3, GR * T + OY - 8 * T); ctx.lineTo(x + 30, GR * T + OY - 7 * T + Math.sin(t * 6) * 2); ctx.lineTo(x + 3, GR * T + OY - 6 * T); ctx.fill(); ctx.fillStyle = "#ffd54a"; ctx.beginPath(); ctx.arc(x + 1.5, GR * T + OY - 8 * T, 4, 0, 7); ctx.fill(); }
        // coins
        for (const k of coins) { if (k.got) continue; const x = k.x - cx; if (x < -20 || x > VW + 20) continue; const w = Math.abs(Math.cos(t * 4 + k.ph)) * 5 + 1.5; ctx.fillStyle = "#ffd54a"; ctx.strokeStyle = "#c28a00"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, k.y, w, 6.5, 0, 0, 7); ctx.fill(); ctx.stroke(); }
        // enemies (purple slimes)
        for (const f of foes) { const x = f.x - cx; if (x < -30 || x > VW + 30) continue; const sq = f.dead ? 0.35 : 1 + Math.sin(t * 9 + f.ph) * 0.08; ctx.fillStyle = "#a45cf0"; ctx.beginPath(); ctx.ellipse(x, f.y - 6 * sq, 8.5, 7 * sq * (f.dead ? 0.45 : 1), 0, Math.PI, 0); ctx.lineTo(x + 8.5, f.y); ctx.lineTo(x - 8.5, f.y); ctx.fill(); if (!f.dead) { ctx.fillStyle = "#fff"; ctx.fillRect(x - 5, f.y - 10, 4, 4); ctx.fillRect(x + 1, f.y - 10, 4, 4); ctx.fillStyle = "#222"; ctx.fillRect(x - 4 + (f.vx < 0 ? -1 : 1), f.y - 9, 2, 3); ctx.fillRect(x + 2 + (f.vx < 0 ? -1 : 1), f.y - 9, 2, 3); } }
        // hero: a little orange fox
        if (!(inv > 0 && Math.floor(t * 18) % 2)) {
          const x = P.x - cx, y = P.y, run = P.ground ? Math.sin(P.anim) : 0.8, ang = P.ground ? 0 : clamp(P.vy / (22 * T), -0.4, 0.5);
          ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
          ctx.fillStyle = "#0003"; ctx.beginPath(); ctx.ellipse(0, 1, 8, 2.5, 0, 0, 7); ctx.fill();
          ctx.fillStyle = "#ff8a2b"; ctx.beginPath(); ctx.moveTo(-8, -6); ctx.quadraticCurveTo(-18, -14 + run * 3, -13, -20); ctx.quadraticCurveTo(-9, -12, -5, -10); ctx.fill();      // tail
          ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-13, -19, 2.5, 0, 7); ctx.fill();
          ctx.fillStyle = "#3b2a20"; ctx.fillRect(-4 + run * 4, -4, 4, 4); ctx.fillRect(1 - run * 4, -4, 4, 4);                                                    // feet
          ctx.fillStyle = "#ff8a2b"; rrect(ctx, -7, -17, 14, 14, 5); ctx.fill();                                                                                    // body
          ctx.fillStyle = "#fff4e0"; rrect(ctx, -3, -11, 9, 8, 4); ctx.fill();
          ctx.fillStyle = "#ff8a2b"; ctx.beginPath(); ctx.arc(2, -20, 8, 0, 7); ctx.fill();                                                                         // head
          ctx.beginPath(); ctx.moveTo(-3, -25); ctx.lineTo(-1, -32); ctx.lineTo(3, -26); ctx.fill(); ctx.beginPath(); ctx.moveTo(4, -26); ctx.lineTo(8, -32); ctx.lineTo(9, -24); ctx.fill();
          ctx.fillStyle = "#fff4e0"; ctx.beginPath(); ctx.ellipse(6, -17, 5, 3.5, 0, 0, 7); ctx.fill();
          ctx.fillStyle = "#222"; ctx.fillRect(5, -22, 2.5, 3.5); ctx.beginPath(); ctx.arc(10.5, -18, 1.6, 0, 7); ctx.fill();
          ctx.restore();
        }
        texts.forEach((q) => { ctx.globalAlpha = clamp(q.l * 1.4, 0, 1); txt(ctx, q.s, q.x - cx, q.y, 14, "#fff"); }); ctx.globalAlpha = 1;
        if (banner) { ctx.fillStyle = "#000a"; ctx.fillRect(0, 180, VW, 90); txt(ctx, banner.a, VW / 2, 222, 26, "#ffd54a"); txt(ctx, banner.b, VW / 2, 250, 14, "#fff"); }
        if (inv > 1.3) { ctx.fillStyle = "rgba(255,60,60,.18)"; ctx.fillRect(0, 0, VW, VH); }
        ctx.restore();
      },
    };
    function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  });
})();
