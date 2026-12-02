/* Flagship batch B: Gem Match (match-3 with levels, stars and special gems) and Highway Racer (pseudo-3D road with
   curves, traffic, checkpoints and nitro). Portrait 340x520 canvases. Original art, drawn procedurally. */
(function () {
  const HUB = window.HUB, A = HUB.arc, games = A.games, mk = A.mk;
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ri = (a, b) => Math.floor(rnd(a, b + 1));
  const VW = 340, VH = 520;
  const begin = (ctx, a) => { ctx.save(); ctx.scale(a.w / VW, a.w / VW); };
  const txt = (ctx, t, x, y, size, col, al) => { ctx.font = `900 ${size}px system-ui`; ctx.textAlign = al || "center"; ctx.fillStyle = col || "#fff"; ctx.fillText(t, x, y); };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };

  /* =========================== GEM MATCH =========================== */
  const GEM = [
    { c: "#ff4d6d", d: "#a0123a", n: 4 }, { c: "#ffb020", d: "#a86100", n: 6 }, { c: "#2ee59d", d: "#0a7a52", n: 5 },
    { c: "#3d8bff", d: "#1237a8", n: 0 }, { c: "#b36bff", d: "#5a1fa8", n: 3 }, { c: "#e6f6ff", d: "#7fa6c4", n: 8 },
  ];
  games.match3 = mk("match3", "💎 Gem Match", VW, VH, (a) => {
    const N = 8, CS = 40, GX = 10, GY = 156;
    let lv = Math.max(1, lsGet("m3_level", 1)), stars = lsGet("m3_stars", {});
    let g = [], moves = 0, lscore = 0, total = 0, target = 0, ntypes = 5, phase = "idle", timer = 0, sel = null, casc = 0, down = null, idle = 0, hintMv = null, floaters = [], banner = null, lastSwap = null, pend = null, t = 0;
    const key = (r, c) => r * N + c;
    const params = () => { ntypes = lv < 3 ? 5 : 6; moves = clamp(22 - Math.floor(lv / 3), 14, 22); target = 550 + 330 * (lv - 1) + (lv > 10 ? 150 * (lv - 10) : 0); };
    const gem = (r, c, t0) => ({ t: t0 == null ? ri(0, ntypes - 1) : t0, s: 0, x: c, y: r, sc: 1, dead: false });
    const hud = () => a.live(total) || a.hud(`💎 Lv ${lv}   ⭐ ${total}`);
    const typeAt = (r, c) => (r < 0 || c < 0 || r >= N || c >= N || !g[r][c] || g[r][c].dead ? -1 : g[r][c].t);
    const fill = () => {
      g = [];
      for (let r = 0; r < N; r++) { g.push([]); for (let c = 0; c < N; c++) { let m = gem(r, c); while ((c >= 2 && typeAt(r, c - 1) === m.t && typeAt(r, c - 2) === m.t) || (r >= 2 && g[r - 1][c].t === m.t && g[r - 2][c].t === m.t)) m.t = ri(0, ntypes - 1); g[r].push(m); m.y = r - N - 2; } }
    };
    const newLevel = () => { params(); lscore = 0; casc = 0; fill(); phase = "falling"; timer = 0.9; sel = null; hintMv = null; hud(); };
    const runs = () => {
      const cells = new Set(), sp = [];
      const scan = (get, horiz) => {
        for (let i = 0; i < N; i++) {
          let j = 0;
          while (j < N) {
            const t0 = get(i, j); let k = j + 1;
            if (t0 >= 0) while (k < N && get(i, k) === t0) k++;
            const len = k - j;
            if (t0 >= 0 && len >= 3) {
              const run = []; for (let q = j; q < k; q++) run.push(horiz ? [i, q] : [q, i]);
              run.forEach(([r, c]) => cells.add(key(r, c)));
              if (len >= 4) { let at = run.find(([r, c]) => lastSwap && lastSwap.some((p) => p[0] === r && p[1] === c)) || run[len >> 1]; sp.push({ r: at[0], c: at[1], s: len >= 5 ? 3 : horiz ? 2 : 1 }); }
            }
            j = Math.max(k, j + 1);
          }
        }
      };
      scan((r, c) => typeAt(r, c), true); scan((c, r) => typeAt(r, c), false);
      return { cells, sp };
    };
    const hasMatch = () => runs().cells.size > 0;
    const swapCells = (p, q) => { const A1 = g[p[0]][p[1]], B1 = g[q[0]][q[1]]; g[p[0]][p[1]] = B1; g[q[0]][q[1]] = A1; };
    const findMove = () => {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const r2 = r + dr, c2 = c + dc; if (r2 >= N || c2 >= N) continue;
        if (g[r][c].s === 3 || g[r2][c2].s === 3) return [[r, c], [r2, c2]];
        swapCells([r, c], [r2, c2]); const ok = hasMatch(); swapCells([r, c], [r2, c2]); if (ok) return [[r, c], [r2, c2]];
      }
      return null;
    };
    const float = (x, y, s, col) => floaters.push({ x, y, s, col: col || "#fff", life: 1 });
    const clearSet = (cells, specials) => {
      const set = new Set(cells), q = [...cells], made = [];
      while (q.length) {
        const k = q.pop(), r = Math.floor(k / N), c = k % N, m = g[r][c]; if (!m) continue;
        const add = (rr2, cc) => { const kk = key(rr2, cc); if (!set.has(kk) && g[rr2][cc]) { set.add(kk); q.push(kk); } };
        if (m.s === 1) for (let cc = 0; cc < N; cc++) add(r, cc);
        else if (m.s === 2) for (let rr2 = 0; rr2 < N; rr2++) add(rr2, c);
        else if (m.s === 3) for (let r2 = 0; r2 < N; r2++) for (let c2 = 0; c2 < N; c2++) if (g[r2][c2] && g[r2][c2].t === m.t) add(r2, c2);
      }
      (specials || []).forEach((s) => { const m = g[s.r][s.c]; if (m && m.s === 0) { made.push(s); set.delete(key(s.r, s.c)); } });
      let n = 0;
      set.forEach((k) => { const r = Math.floor(k / N), c = k % N, m = g[r][c]; if (!m) return; m.dead = true; n++; a.burst(GX + c * CS + CS / 2, GY + r * CS + CS / 2, GEM[m.t].c, 5, 120); });
      made.forEach((s) => { const m = g[s.r][s.c]; m.s = s.s; m.sc = 1.5; a.sfx("coin"); });
      const pts = n * 10 * (casc + 1) + made.length * 40 + (n >= 8 ? 120 : 0);
      lscore += pts; total += pts; hud();
      float(VW / 2, GY + 150, `+${pts}${casc ? "  x" + (casc + 1) : ""}`, casc ? "#ffd54a" : "#fff");
      a.tone(380 + Math.min(casc, 6) * 90, 0.12, "triangle", 0.08);
      if (n >= 6 || casc >= 2) a.shake(4 + casc);
      phase = "clearing"; timer = 0.26;
    };
    const gravity = () => {
      for (let c = 0; c < N; c++) {
        const col = []; for (let r = N - 1; r >= 0; r--) if (g[r][c] && !g[r][c].dead) col.push(g[r][c]);
        let miss = N - col.length;
        for (let r = N - 1, i = 0; r >= 0; r--, i++) {
          if (i < col.length) g[r][c] = col[i]; else { const m = gem(r, c); m.y = -1 - (r - 0) * 0.0 - (N - 1 - r) * 0; m.y = -1 - (miss--); g[r][c] = m; }
        }
      }
      phase = "falling"; timer = 0.4;
    };
    const afterSettle = () => {
      const m = runs();
      if (m.cells.size) { casc++; lastSwap = null; clearSet([...m.cells], m.sp); return; }
      casc = 0; lastSwap = null;
      if (moves <= 0) {
        if (lscore >= target) {
          const st = lscore >= target * 2 ? 3 : lscore >= target * 1.5 ? 2 : 1; stars[lv] = Math.max(stars[lv] || 0, st);
          lv++; lsSet("m3_level", lv); lsSet("m3_stars", stars);
          total += 100 * st; a.sfx("win"); banner = { t: 2.4, a: `LEVEL CLEAR  ${"★".repeat(st)}${"☆".repeat(3 - st)}`, b: `Next: level ${lv}`, win: true }; phase = "win"; timer = 2.4; hud();
        } else { phase = "lose"; timer = 1.4; banner = { t: 1.4, a: "OUT OF MOVES", b: `Level ${lv}: ${lscore}/${target}`, win: false }; a.sfx("bad"); }
        return;
      }
      if (!findMove()) { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) g[r][c].t = ri(0, ntypes - 1); if (hasMatch() || !findMove()) { fill(); } banner = { t: 1.2, a: "SHUFFLE", b: "", win: true }; phase = "falling"; timer = 0.9; return; }
      phase = "idle"; idle = 0; hintMv = null;
    };
    const trySwap = (p, q) => {
      if (phase !== "idle" || Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) !== 1) return;
      const m1 = g[p[0]][p[1]], m2 = g[q[0]][q[1]];
      moves--; hud(); swapCells(p, q); lastSwap = [p, q]; sel = null; idle = 0; hintMv = null;
      if (m1.s === 3 || m2.s === 3) {
        // colour bomb: clears every gem of the other colour (or the board if both are bombs)
        const cells = [];
        const other = m1.s === 3 ? m2 : m1, bomb = m1.s === 3 ? m1 : m2;
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (g[r][c] && (g[r][c] === bomb || (m1.s === 3 && m2.s === 3) || g[r][c].t === other.t)) cells.push(key(r, c));
        pend = { bomb: cells }; phase = "swap"; timer = 0.2; return;
      }
      pend = { p, q }; phase = "swap"; timer = 0.2; a.tone(500, 0.05, "sine", 0.06);
    };
    const cellAt = (x, y) => { const c = Math.floor((x - GX) / CS), r = Math.floor((y - GY) / CS); return r >= 0 && c >= 0 && r < N && c < N ? [r, c] : null; };
    newLevel();
    a.dbg = { phase: () => phase, move: () => (phase === "idle" ? findMove() : null), total: () => total, lv: () => lv, moves: () => moves, lscore: () => lscore, target: () => target, CS, GX, GY, special: () => g.flat().filter((m) => m.s).length };
    (HUB.arc.dbg = HUB.arc.dbg || {}).match3 = a.dbg;
    return {
      down(x0, y0) { const k = a.w / VW, p = cellAt(x0 / k, y0 / k); if (!p || phase !== "idle") return; down = { p, x: x0 / k, y: y0 / k }; if (sel && Math.abs(sel[0] - p[0]) + Math.abs(sel[1] - p[1]) === 1) { trySwap(sel, p); down = null; } else sel = p; },
      move(x0, y0) {
        if (!down || phase !== "idle") return; const k = a.w / VW, dx = x0 / k - down.x, dy = y0 / k - down.y;
        if (Math.hypot(dx, dy) > 14) { const q = Math.abs(dx) > Math.abs(dy) ? [down.p[0], down.p[1] + Math.sign(dx)] : [down.p[0] + Math.sign(dy), down.p[1]]; const p = down.p; down = null; if (q[0] >= 0 && q[1] >= 0 && q[0] < N && q[1] < N) trySwap(p, q); }
      },
      up() { down = null; },
      update(dt) {
        t += dt; timer -= dt;
        if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const m = g[r][c]; if (!m) continue; const k = Math.min(1, dt * 13); m.x += (c - m.x) * k; m.y += (r - m.y) * k; if (m.dead) m.sc = Math.max(0, m.sc - dt * 5); else m.sc += (1 - m.sc) * Math.min(1, dt * 10); }
        floaters = floaters.filter((f) => ((f.life -= dt * 0.9), (f.y -= dt * 30), f.life > 0));
        if (phase === "swap" && timer <= 0) {
          if (pend.bomb) { casc = 0; clearSet(pend.bomb, []); a.shake(8); }
          else if (hasMatch()) { casc = 0; const m = runs(); clearSet([...m.cells], m.sp); }
          else { moves++; hud(); swapCells(pend.p, pend.q); a.sfx("bad"); phase = "swapback"; timer = 0.2; }
        } else if (phase === "swapback" && timer <= 0) { phase = "idle"; idle = 0; }
        else if (phase === "clearing" && timer <= 0) { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (g[r][c] && g[r][c].dead) g[r][c] = null; gravity(); }
        else if (phase === "falling" && timer <= 0) afterSettle();
        else if (phase === "win" && timer <= 0) newLevel();
        else if (phase === "lose" && timer <= 0) { phase = "over"; a.finish(total); }
        else if (phase === "idle" && HUB.arc.showdown && t > 110) { phase = "over"; a.finish(total); }
        else if (phase === "idle") { idle += dt; if (idle > 5 && !hintMv) hintMv = findMove(); }
      },
      draw(ctx) {
        begin(ctx, a);
        const bg = ctx.createLinearGradient(0, 0, 0, VH); bg.addColorStop(0, "#2a1458"); bg.addColorStop(1, "#0e0a26"); ctx.fillStyle = bg; ctx.fillRect(0, 0, VW, VH);
        for (let i = 0; i < 18; i++) { ctx.fillStyle = `rgba(255,255,255,${0.15 + 0.15 * Math.sin(t * 2 + i)})`; ctx.fillRect((i * 83) % VW, (i * 47) % 140, 2, 2); }
        // top panel
        txt(ctx, `LEVEL ${lv}`, VW / 2, 34, 22, "#ffd54a");
        const done = clamp(lscore / (target * 2), 0, 1); rr(ctx, 30, 60, 280, 16, 8); ctx.fillStyle = "#ffffff1c"; ctx.fill();
        const pg = ctx.createLinearGradient(30, 0, 310, 0); pg.addColorStop(0, "#34d399"); pg.addColorStop(1, "#22d3ee"); rr(ctx, 30, 60, Math.max(10, 280 * done), 16, 8); ctx.fillStyle = pg; ctx.fill();
        [0.5, 0.75, 1].forEach((p, i) => { const sx = 30 + 280 * p; txt(ctx, "★", sx, 56, 16, lscore >= target * (i === 0 ? 1 : i === 1 ? 1.5 : 2) ? "#ffd54a" : "#ffffff55"); });
        txt(ctx, `${lscore} / ${target}`, VW / 2, 100, 14, "#cfe4ff");
        txt(ctx, `${Math.max(0, moves)}`, 48, 132, 34, moves <= 3 ? "#ff6b6b" : "#fff"); txt(ctx, "MOVES", 48, 146, 10, "#9fb3d9");
        txt(ctx, `${total}`, VW - 48, 132, 24, "#fff"); txt(ctx, "TOTAL", VW - 48, 146, 10, "#9fb3d9");
        // board
        rr(ctx, GX - 4, GY - 4, CS * N + 8, CS * N + 8, 14); ctx.fillStyle = "#0b0720cc"; ctx.fill(); ctx.strokeStyle = "#7c5cff66"; ctx.lineWidth = 2; ctx.stroke();
        ctx.save(); rr(ctx, GX - 4, GY - 4, CS * N + 8, CS * N + 8, 14); ctx.clip();
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { if ((r + c) % 2) { ctx.fillStyle = "#ffffff08"; ctx.fillRect(GX + c * CS, GY + r * CS, CS, CS); } }
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const m = g[r][c]; if (!m || m.sc <= 0.02) continue;
          const px = GX + m.x * CS + CS / 2, py = GY + m.y * CS + CS / 2;
          const pulse = hintMv && hintMv.some((q) => q[0] === r && q[1] === c) ? 1 + 0.12 * Math.sin(t * 9) : 1;
          drawGem(ctx, m, px, py, CS * 0.42 * m.sc * pulse, t);
          if (sel && sel[0] === r && sel[1] === c && phase === "idle") { ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; rr(ctx, GX + c * CS + 2, GY + r * CS + 2, CS - 4, CS - 4, 8); ctx.stroke(); }
        }
        ctx.restore();
        floaters.forEach((f) => { ctx.globalAlpha = clamp(f.life, 0, 1); txt(ctx, f.s, f.x, f.y, 24, f.col); }); ctx.globalAlpha = 1;
        if (banner) { ctx.fillStyle = "#000a"; ctx.fillRect(0, 210, VW, 120); txt(ctx, banner.a, VW / 2, 262, 26, banner.win ? "#ffd54a" : "#ff6b6b"); if (banner.b) txt(ctx, banner.b, VW / 2, 298, 15, "#fff"); }
        ctx.restore();
      },
    };
    function drawGem(ctx, m, x, y, R, tt) {
      const G = GEM[m.t]; ctx.save(); ctx.translate(x, y);
      ctx.shadowColor = G.c; ctx.shadowBlur = m.s ? 14 + 6 * Math.sin(tt * 6) : 6;
      const gr = ctx.createRadialGradient(-R * 0.35, -R * 0.4, 1, 0, 0, R * 1.15); gr.addColorStop(0, "#fff"); gr.addColorStop(0.25, G.c); gr.addColorStop(1, G.d);
      ctx.fillStyle = gr; ctx.beginPath();
      if (G.n === 0) ctx.arc(0, 0, R, 0, 7);
      else { const rot = G.n === 4 ? Math.PI / 4 : G.n === 3 ? -Math.PI / 2 : G.n === 8 ? Math.PI / 8 : -Math.PI / 2; for (let i = 0; i < G.n; i++) { const q = rot + (i / G.n) * 6.283, rad = G.n === 4 ? R * 1.15 : R; ctx.lineTo(Math.cos(q) * rad, Math.sin(q) * rad); } ctx.closePath(); }
      ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = "#ffffff77"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = "#ffffff99"; ctx.beginPath(); ctx.ellipse(-R * 0.3, -R * 0.38, R * 0.3, R * 0.15, -0.6, 0, 7); ctx.fill();
      if (m.s === 1 || m.s === 2) { ctx.fillStyle = "#fff"; for (let i = -1; i <= 1; i++) { if (m.s === 1) ctx.fillRect(-R * 0.8, i * R * 0.36 - 1.5, R * 1.6, 3); else ctx.fillRect(i * R * 0.36 - 1.5, -R * 0.8, 3, R * 1.6); } }
      if (m.s === 3) { ctx.strokeStyle = `hsl(${(tt * 200) % 360},95%,65%)`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, R * 0.72, 0, 7); ctx.stroke(); ctx.fillStyle = "#fff"; txt(ctx, "✦", 0, 6, 17, "#fff"); }
      ctx.restore();
    }
  });

  /* =========================== HIGHWAY RACER (pseudo-3D) =========================== */
  games.highway = mk("highway", "🏎 Highway Racer", VW, VH, (a) => {
    const HY = 170, BASE = 350, ROADW = 210, S = 120, VX = VW / 2;
    const LANES = [-0.75, -0.25, 0.25, 0.75];
    const curveAt = (z) => Math.sin(z / 1500) * 1.0 + 0.55 * Math.sin(z / 560 + 1.3) + 0.3 * Math.sin(z / 2600 + 4);
    const hillAt = (z) => Math.sin(z / 1900 + 0.5) * 22 + Math.sin(z / 700) * 8;
    let pz = 0, px = 0, speed = 120, tleft = 40, score = 0, overtakes = 0, nitro = 0, nitroT = 0, cars = [], texts = [], hit = 0, alive = true, t = 0, cp = 1, nextCp = 2600, steer = 0, target = null, tapT = null, flash = 0, xs = new Float32Array(VH + 2), hw = new Float32Array(VH + 2), spawnZ = 900, lean = 0;
    const COL = ["#ff3b6b", "#27c1ff", "#ffd23f", "#8cf24a", "#ffffff", "#b66bff", "#ff8a2b"];
    const hud = () => a.live(Math.floor(score)) || a.hud(`🏎 ${Math.floor(score)}   ⏱ ${Math.max(0, tleft).toFixed(0)}s   ⚡ ${Math.round(nitro * 100)}%`);
    hud();
    const spawn = () => {
      const lane = ri(0, 3); cars.push({ z: spawnZ, x: LANES[lane], v: rnd(70, 150), col: COL[ri(0, COL.length - 1)], pass: false, big: Math.random() < 0.18 });
      if (Math.random() < 0.3) { const l2 = (lane + ri(1, 3)) % 4; if (!cars.some((c) => c.z > spawnZ - 200 && Math.abs(c.x - LANES[l2]) < 0.1)) cars.push({ z: spawnZ + rnd(0, 60), x: LANES[l2], v: rnd(70, 150), col: COL[ri(0, COL.length - 1)], pass: false }); }
      spawnZ += rnd(260, 520) - Math.min(120, pz / 400);
    };
    const toast = (s, col) => texts.push({ s, col: col || "#fff", life: 1.4 });
    const drawCar = (ctx, x, y, w, col, rear, big) => {
      const h = w * (big ? 0.9 : 0.62);
      ctx.fillStyle = "#0006"; ctx.beginPath(); ctx.ellipse(x, y, w * 0.62, w * 0.12, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#111"; ctx.fillRect(x - w * 0.5, y - h * 0.22, w * 0.16, h * 0.26); ctx.fillRect(x + w * 0.34, y - h * 0.22, w * 0.16, h * 0.26);
      const body = ctx.createLinearGradient(0, y - h, 0, y); body.addColorStop(0, col); body.addColorStop(1, "#000000aa");
      ctx.fillStyle = col; rr(ctx, x - w * 0.5, y - h * 0.62, w, h * 0.5, w * 0.08); ctx.fill();
      ctx.fillStyle = body; rr(ctx, x - w * 0.5, y - h * 0.62, w, h * 0.5, w * 0.08); ctx.fill();
      ctx.fillStyle = col; rr(ctx, x - w * 0.36, y - h, w * 0.72, h * 0.46, w * 0.1); ctx.fill();
      ctx.fillStyle = "#12203a"; rr(ctx, x - w * 0.3, y - h * 0.93, w * 0.6, h * 0.3, w * 0.06); ctx.fill();
      ctx.fillStyle = "#ffffff30"; ctx.fillRect(x - w * 0.28, y - h * 0.9, w * 0.56, h * 0.08);
      ctx.fillStyle = "#ff1744"; ctx.shadowColor = "#ff1744"; ctx.shadowBlur = w * 0.25; ctx.fillRect(x - w * 0.46, y - h * 0.5, w * 0.2, h * 0.12); ctx.fillRect(x + w * 0.26, y - h * 0.5, w * 0.2, h * 0.12); ctx.shadowBlur = 0;
      ctx.fillStyle = "#000"; ctx.fillRect(x - w * 0.12, y - h * 0.22, w * 0.24, h * 0.07);
    };
    const tree = (ctx, x, y, s, kind) => {
      if (kind) { ctx.fillStyle = "#5b4636"; ctx.fillRect(x - s * 0.04, y - s * 0.6, s * 0.08, s * 0.6); ctx.fillStyle = "#1f8a4c"; ctx.beginPath(); ctx.moveTo(x - s * 0.3, y - s * 0.55); ctx.lineTo(x + s * 0.3, y - s * 0.55); ctx.lineTo(x, y - s * 1.2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - s * 0.24, y - s * 0.85); ctx.lineTo(x + s * 0.24, y - s * 0.85); ctx.lineTo(x, y - s * 1.45); ctx.fill(); }
      else { ctx.fillStyle = "#444"; ctx.fillRect(x - s * 0.025, y - s * 1.1, s * 0.05, s * 1.1); ctx.fillStyle = "#ffe08a"; ctx.shadowColor = "#ffe08a"; ctx.shadowBlur = s * 0.3; ctx.beginPath(); ctx.arc(x, y - s * 1.12, s * 0.07, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
    };
    const crash = (c) => {
      hit = 1; speed *= 0.35; nitroT = 0; a.shake(12); a.sfx("bad"); HUB.haptic("heavy"); c.v = 40; flash = 1;
      a.burst(VX + px * ROADW * 0.9, 500, "#ffb020", 22, 200); score = Math.max(0, score - 20);
    };
    a.dbg = { state: () => ({ pz, px, speed, tleft, score, overtakes, cp, alive }) };
    (HUB.arc.dbg = HUB.arc.dbg || {}).highway = a.dbg;
    const setTarget = (x) => { target = clamp((x / (a.w / VW) - VX) / (ROADW * 0.9), -1.15, 1.15); };
    return {
      down(x, y) { setTarget(x); tapT = { x, y, t: 0, moved: false }; },
      move(x) { if (target == null) return; if (tapT && Math.abs(x - tapT.x) > 14) tapT.moved = true; setTarget(x); },
      up() { if (tapT && !tapT.moved && tapT.t < 0.3 && nitro >= 0.99 && nitroT <= 0) { nitroT = 2.6; nitro = 0; a.sfx("win"); toast("NITRO!", "#7ee0ff"); } target = null; tapT = null; },
      key(k) { if (k === "ArrowLeft") px -= 0.18; if (k === "ArrowRight") px += 0.18; if (k === " " && nitro >= 0.99) { nitroT = 2.6; nitro = 0; toast("NITRO!", "#7ee0ff"); } },
      update(dt) {
        t += dt; if (tapT) tapT.t += dt; hit = Math.max(0, hit - dt);
        const boost = nitroT > 0; if (boost) nitroT -= dt;
        const vmax = boost ? 560 : Math.min(390, 270 + pz / 220), off = Math.abs(px) > 1.0;
        const acc = boost ? 420 : hit > 0 ? 40 : 130;
        speed += ((off ? Math.min(vmax, 110) : vmax) - speed) * Math.min(1, (speed < (off ? 110 : vmax) ? acc : 260) * dt / Math.max(60, vmax));
        if (off) { a.shake(2); if (Math.random() < 0.3) a.burst(VX + px * ROADW, 505, "#8a6a3a", 1, 60); }
        pz += speed * dt; score += speed * dt / 12; tleft -= dt;
        const c0 = curveAt(pz + 60);
        if (target != null) px += (target - px) * Math.min(1, dt * 7); px -= c0 * (speed / 400) * dt * 0.85; px = clamp(px, -1.35, 1.35);
        lean += ((target != null ? clamp((target - px) * 3, -1, 1) : 0) - lean) * Math.min(1, dt * 8);
        if (!boost) nitro = Math.min(1, nitro + 0.0 * dt);
        while (spawnZ < pz + 3400) spawn();
        for (const c of cars) {
          c.z += c.v * dt; const dz = c.z - pz;
          if (dz < 22 && dz > -14 && Math.abs(c.x - px) < (c.big ? 0.34 : 0.3) && hit <= 0) { if (boost) { c.v = 600; c.hit = 1; a.burst(VX + px * ROADW * 0.9, 480, "#fff", 14, 220); score += 30; a.sfx("coin"); } else crash(c); }
          if (!c.pass && dz < -14) { c.pass = true; if (hit <= 0) { overtakes++; score += 40; const close = Math.abs(c.x - px) < 0.5; nitro = Math.min(1, nitro + (close ? 0.3 : 0.14)); if (close) { toast("CLOSE CALL +", "#ffd54a"); a.tone(880, 0.07, "square", 0.05); score += 40; } if (nitro >= 0.99) toast("NITRO READY - TAP!", "#7ee0ff"); } }
        }
        cars = cars.filter((c) => c.z > pz - 150 && c.z < pz + 4200);
        if (pz >= nextCp) { tleft += Math.max(12, 22 - cp * 1.2); cp++; nextCp += 2600 + cp * 150; a.sfx("win"); toast(`CHECKPOINT +${Math.round(Math.max(12, 22 - (cp - 1) * 1.2))}s`, "#7dff9a"); score += 150; }
        texts = texts.filter((x) => ((x.life -= dt), x.life > 0));
        if (HUB.arc.showdown && t > 80) tleft = 0;     // showdown runs are capped so rooms end on time
        if (tleft <= 0) { alive = false; tleft = 0; a.finish(score); }
        hud();
      },
      draw(ctx) {
        begin(ctx, a);
        const hz = hillAt(pz + 300) * 0.0 + (HY + (hillAt(pz + 600) - hillAt(pz)) * 0.5);
        // sky
        const sky = ctx.createLinearGradient(0, 0, 0, HY + 30); sky.addColorStop(0, "#1b0f4d"); sky.addColorStop(0.55, "#ff4d8d"); sky.addColorStop(1, "#ffb86b"); ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, HY + 40);
        const sunY = hz - 30; ctx.fillStyle = "#ffe59a"; ctx.beginPath(); ctx.arc(VX - c0shift(pz) * 0.4, sunY, 34, 0, 7); ctx.fill();
        ctx.fillStyle = "#3a1d5c"; ctx.beginPath(); ctx.moveTo(0, hz); const mo = -c0shift(pz) * 1.4; for (let x = 0; x <= VW; x += 20) ctx.lineTo(x, hz - 16 - 18 * Math.abs(Math.sin((x + mo) / 52)) - 8 * Math.sin((x + mo) / 17)); ctx.lineTo(VW, hz); ctx.fill();
        ctx.fillStyle = "#0d6e3a"; ctx.fillRect(0, hz - 1, VW, VH);
        // road rows, far to near accumulate from near to far
        let x = 0, dx = 0;
        const rows = [];
        for (let y = VH; y > HY + 2; y--) {
          const d = BASE / (y - HY), wz = pz + (d - 1) * S;
          dx += curveAt(wz) * 0.0034 * (1 + 0.0); x += dx;
          xs[y] = VX + x - dx * 0 - 0; hw[y] = ROADW * (y - HY) / BASE; rows.push([y, d, wz]);
        }
        const x0 = xs[VH]; for (let y = HY + 3; y <= VH; y++) xs[y] -= x0 - VX;   // anchor the bottom row to the centre
        for (let i = rows.length - 1; i >= 0; i--) {
          const [y, d, wz] = rows[i], cx = xs[y], w = hw[y], band = Math.floor(wz / 90) % 2 === 0, yy = y + (hz - HY) * (1 - (y - HY) / BASE) * 0.0;
          ctx.fillStyle = band ? "#118045" : "#0d6e3a"; ctx.fillRect(0, yy, VW, 1.6);
          ctx.fillStyle = Math.floor(wz / 60) % 2 ? "#ff3b3b" : "#f4f4f4"; ctx.fillRect(cx - w * 1.08, yy, w * 0.16, 1.6); ctx.fillRect(cx + w * 0.92, yy, w * 0.16, 1.6);
          ctx.fillStyle = band ? "#3b3d4a" : "#34363f"; ctx.fillRect(cx - w, yy, w * 2, 1.6);
          if (Math.floor(wz / 70) % 2 === 0) { ctx.fillStyle = "#ffffffcc"; for (const l of [-0.5, 0, 0.5]) ctx.fillRect(cx + l * w - w * 0.012, yy, w * 0.024, 1.6); }
        }
        // sprites far to near
        const list = []; const i0 = Math.floor(pz / 180);
        for (let i = i0; i < i0 + 24; i++) { const d = (i * 180 - pz) / S + 1; if (d > 1.05) list.push({ d, k: "deco", i }); }
        for (const c of cars) { const d = (c.z - pz) / S + 1; if (d > 0.8 && d < 32) list.push({ d, k: "car", c }); }
        list.sort((p, q) => q.d - p.d);
        for (const o of list) {
          const y = Math.round(HY + BASE / o.d); if (y > VH || y < HY + 4) continue;
          const cx = xs[y], w = hw[y];
          if (o.k === "deco") { const side = o.i % 2 ? 1 : -1, off = 1.45 + (o.i % 3) * 0.35; tree(ctx, cx + side * w * off, y, 140 * (y - HY) / BASE, o.i % 4 !== 0); }
          else { const c = o.c, sc = (y - HY) / BASE; ctx.save(); if (c.hit) ctx.globalAlpha = 0.6; drawCar(ctx, cx + c.x * w * 0.9, y, 0.5 * w * (c.big ? 0.62 : 0.52) * 1.0 * 2 * 0.62, c.col, true, c.big); ctx.restore(); }
        }
        // player car
        const pxs = VX + px * ROADW * 0.9, bob = Math.sin(t * 40) * (speed / 400) * 0.8;
        if (nitroT > 0) { ctx.fillStyle = "#7ee0ff"; ctx.shadowColor = "#7ee0ff"; ctx.shadowBlur = 20; for (const sx of [-14, 14]) { ctx.beginPath(); ctx.moveTo(pxs + sx - 6, 496); ctx.lineTo(pxs + sx + 6, 496); ctx.lineTo(pxs + sx, 496 + 30 + Math.random() * 14); ctx.fill(); } ctx.shadowBlur = 0; }
        ctx.save(); ctx.translate(pxs, 0); ctx.rotate(lean * 0.06); ctx.translate(-pxs, 0); if (hit > 0 && Math.floor(t * 20) % 2) ctx.globalAlpha = 0.45; drawCar(ctx, pxs, 505 + bob, 84, "#ff2d55", true, false); ctx.restore();
        // speed lines
        if (speed > 300 || nitroT > 0) { ctx.strokeStyle = "#ffffff44"; ctx.lineWidth = 1.5; for (let i = 0; i < 10; i++) { const sx = (i * 37 + t * 900) % VW, sy = HY + ((i * 53 + t * 700) % (VH - HY)); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + (sx - VX) * 0.1, sy + 24); ctx.stroke(); } }
        // hud
        const kmh = Math.round(speed * 0.55);
        txt(ctx, `${kmh}`, 52, 500, 34, "#fff", "center"); txt(ctx, "KM/H", 52, 514, 10, "#cfe4ff");
        rr(ctx, VW - 112, 486, 100, 12, 6); ctx.fillStyle = "#ffffff22"; ctx.fill(); rr(ctx, VW - 112, 486, Math.max(6, 100 * nitro), 12, 6); ctx.fillStyle = nitro >= 0.99 ? `hsl(${190 + Math.sin(t * 10) * 20},100%,65%)` : "#38bdf8"; ctx.fill(); txt(ctx, "NITRO", VW - 62, 512, 10, "#cfe4ff");
        const tc = tleft < 8 ? "#ff6b6b" : "#fff"; txt(ctx, `${Math.max(0, tleft).toFixed(1)}`, VX, 36, 30, tc); txt(ctx, `CP ${cp}`, VX, 52, 10, "#ffe9b3");
        texts.forEach((q, i) => { ctx.globalAlpha = clamp(q.life, 0, 1); txt(ctx, q.s, VX, 110 + i * 28 - (1.4 - q.life) * 18, 20, q.col); }); ctx.globalAlpha = 1;
        if (flash > 0) { ctx.fillStyle = `rgba(255,80,80,${flash * 0.35})`; ctx.fillRect(0, 0, VW, VH); flash = Math.max(0, flash - 0.05); }
        ctx.restore();
      },
    };
    function c0shift(z) { return curveAt(z + 60) * 30; }
  });
})();
