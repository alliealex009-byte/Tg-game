/* Sling Squad: a polished slingshot-physics game (own physics: phys2d.js + siege_core.js, own characters and art).
   Level map with stars, four squad members with powers, robot enemies, hit-stop, squash and stretch, debris. */
(function () {
  const HUB = window.HUB, A = HUB.arc, games = A.games, mk = A.mk;
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const NLEV = 12, SQUAD = {
    pom: { c: ["#ff8fa0", "#d8405a"], r: 0.42, d: 1.4, tip: "SMASH DOWN" }, zip: { c: ["#58e0ff", "#1a8fc9"], r: 0.34, d: 1.1, tip: "SPLIT x3" },
    bolt: { c: ["#ffe96a", "#e0a000"], r: 0.4, d: 1.3, tip: "TURBO" }, boom: { c: ["#7a68b8", "#2b2152"], r: 0.44, d: 1.6, tip: "BLAST" },
  };
  const NAME2 = { red: "pom", blue: "zip", yellow: "bolt", bomb: "boom" };      // map the core's kinds to the squad

  games.slingsquad = mk("slingsquad", "🎯 Sling Squad", 340, 520, (a) => {
    const P2 = window.P2, S = window.SIEGE, G = S.GROUND_Y, SL = S.SLING;
    const sc = a.w / 17, yoff = a.h * 0.8 - G * sc, W = a.w, H = a.h;
    const stars = lsGet("sq_stars", []); let total = 0;
    let mode = "menu", level = 0, world, L, score = 0, queue = [], cur = null, phase = "aim", camX = 0, drag = false, parts = [], rings = [], texts = [], trail = [], evs = [];
    let idleT = 0, flyT = 0, nextWait = 0, ts = 1, tsT = 0, bandT = 0, bandFrom = null, shake = 0, res = null, hintT = 5, t = 0, kills = 0, startBirds = 0, ended = false;
    const T = (type) => SQUAD[NAME2[type] || type];
    const w2s = (x, y) => [(x - camX) * sc, y * sc + yoff];
    const cnt = () => (mode === "result" && res && res.won ? total : total + score);
    const hud = () => a.live(cnt()) || a.hud(mode === "menu" ? "🎯 Pick a level" : `🎯 ${cnt()}   Lv ${level + 1}   ${queue.length ? "●".repeat(queue.length) : "–"}`);
    const unlocked = (i) => i === 0 || (stars[i - 1] || 0) > 0;

    /* ---------- level build with a stability check: the fort must stand on its own before the first shot */
    const stable = (lv, seed) => {
      const w = new P2.World({ g: 10, iter: 14 }), o = S.build(w, lv, seed), items = w.bodies.filter((b) => b.invMass && (b.data.block || b.data.enemy)), p0 = items.map((b) => [b.pos[0], b.pos[1]]);
      S.settle(w, 240);
      return items.every((b, i) => !b.dead && Math.hypot(b.pos[0] - p0[i][0], b.pos[1] - p0[i][1]) < 0.7 && Math.hypot(b.vel[0], b.vel[1]) < 1.2);
    };
    const levelSeed = (lv) => { let s = lv * 977 + 13; for (let k = 0; k < 8; k++) { if (stable(lv, s)) return s; s += 101; } return s; };
    const load = (lv) => {
      level = lv; world = new P2.World({ g: 10, iter: 14 }); L = S.build(world, lv, levelSeed(lv));
      world.onContact = (arb) => S.applyDamage(world, arb, evs);
      S.settle(world, 220); evs.length = 0;
      queue = L.birds.slice(); startBirds = queue.length; cur = null; phase = "aim"; camX = 0; parts = []; rings = []; texts = []; trail = []; score = 0; kills = 0; res = null; idleT = 0; nextWait = 0.3; hintT = lv < 2 ? 6 : 0; ended = false;
      mode = "play"; nextBird(); hud();
    };
    const nextBird = () => { const k = queue[0]; if (!k) { cur = null; phase = "settle"; nextWait = 0.4; return; } cur = { type: k, pos: [SL[0] - 1.8, G - 0.4], hop: 1 }; phase = "aim"; hud(); };
    const addBird = (type, x, y, vx, vy) => { const s = T(type), b = world.add(new P2.Body({ x, y, circle: s.r, density: s.d, friction: 0.6, rest: 0.25, data: { bird: true, type, used: false, age: 0, sq: 0, ps: 0 } })); b.vel = [vx, vy]; return b; };

    /* ---------- effects */
    const debris = (x, y, mat, n) => {
      for (let i = 0; i < n; i++) {
        const an = rnd(0, 6.28), v = rnd(2, 7), k = mat === "wood" ? 0 : mat === "stone" ? 1 : 2;
        parts.push({ x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v - 3, life: rnd(0.6, 1.2), rot: rnd(0, 6), vr: rnd(-10, 10), k, col: S.MAT[mat].col, s: rnd(0.1, 0.24) });
      }
    };
    const puff = (x, y, n, col, big) => { for (let i = 0; i < n; i++) parts.push({ x: x + rnd(-0.3, 0.3), y: y + rnd(-0.3, 0.3), vx: rnd(-1.5, 1.5), vy: rnd(-2.5, -0.5), life: rnd(0.5, 0.9), k: 3, col: col || "#e8edf2", s: rnd(0.2, big ? 0.6 : 0.4), rot: 0, vr: 0 }); };
    const hitstop = (s, d) => { ts = s; tsT = d; };
    const say = (s, x, y, col) => texts.push({ t: s, x, y, life: 1.1, col: col || "#fff" });
    const kill = (b) => {
      if (b.dead) return; const [x, y] = b.pos;
      world.remove(b);
      if (b.data.enemy) {
        kills++; score += 100; say("+100", x, y - 0.8, "#9dff8a"); a.sfx("good"); shake = 7; hitstop(0.25, 0.28); L.enemies = L.enemies.filter((q) => q !== b);
        rings.push({ x, y, r: 0.2, life: 0.5 }); puff(x, y, 9, "#cfd8e2", true);
        for (let i = 0; i < 6; i++) parts.push({ x, y, vx: rnd(-6, 6), vy: rnd(-8, -2), life: 1.3, k: 4, col: "#ffd54a", s: rnd(0.18, 0.3), rot: rnd(0, 6), vr: rnd(-12, 12) });   // stars
        for (let i = 0; i < 5; i++) parts.push({ x, y, vx: rnd(-5, 5), vy: rnd(-6, -1), life: 1.2, k: 5, col: "#8fa3b6", s: rnd(0.12, 0.2), rot: rnd(0, 6), vr: rnd(-14, 14) });         // gears / bolts
      } else { const m = b.data.mat; score += m === "stone" ? 10 : 5; debris(x, y, m, m === "stone" ? 8 : 12); puff(x, y, 3, m === "stone" ? "#b7bec7" : "#e9d9b8"); a.sfx("pop"); a.tone(m === "ice" ? 1300 : m === "stone" ? 150 : 300, 0.07, m === "ice" ? "sine" : "square", 0.07); }
      hud();
    };
    const boom = (b) => { const [x, y] = b.pos; S.blast(world, [x, y], 3.8, 36, evs); puff(x, y, 18, "#6a5a8a", true); puff(x, y, 14, "#ffb347"); rings.push({ x, y, r: 0.3, life: 0.6 }, { x, y, r: 0.1, life: 0.4 }); a.sfx("hit"); shake = 16; hitstop(0.2, 0.2); world.remove(b); b.data.boomed = true; };
    const power = () => {
      const b = cur && cur.body; if (!b || b.dead || b.data.used || phase !== "fly") return; b.data.used = true; const k = NAME2[b.data.type] || b.data.type, [vx, vy] = b.vel;
      if (k === "zip") { const sp = Math.hypot(vx, vy), an = Math.atan2(vy, vx); [-0.32, 0.32].forEach((d) => addBird("blue", b.pos[0], b.pos[1], Math.cos(an + d) * sp, Math.sin(an + d) * sp)); a.sfx("good"); rings.push({ x: b.pos[0], y: b.pos[1], r: 0.2, life: 0.35 }); }
      else if (k === "bolt") { b.vel = [vx * 1.9, vy * 1.9]; a.sfx("win"); for (let i = 0; i < 12; i++) trail.push({ x: b.pos[0] - i * 0.14, y: b.pos[1] + rnd(-0.1, 0.1), life: 0.9, c: "#fff6a8" }); rings.push({ x: b.pos[0], y: b.pos[1], r: 0.2, life: 0.3 }); }
      else if (k === "pom") { b.vel = [vx * 0.25, 16]; a.sfx("hit"); }
      else if (k === "boom") boom(b);
    };
    const launch = () => {
      const dx = SL[0] - cur.pos[0], dy = SL[1] - cur.pos[1], pull = Math.hypot(dx, dy);
      if (pull < 0.4) { cur.pos = [SL[0], SL[1]]; return; }
      bandFrom = [cur.pos[0], cur.pos[1]]; bandT = 0.28;
      cur.body = addBird(cur.type, cur.pos[0], cur.pos[1], dx * 9.4, dy * 9.4); queue.shift(); phase = "fly"; flyT = 0; idleT = 0; hintT = 0;
      a.sfx("turn"); a.tone(220 + pull * 120, 0.2, "triangle", 0.12); hud();
    };
    const finishLevel = (won) => {
      const left = queue.length; let st = 0;
      if (won) { score += left * 100; st = left >= Math.max(1, Math.floor(startBirds / 2)) ? 3 : left >= 1 ? 2 : 1; if ((stars[level] || 0) < st) { stars[level] = st; lsSet("sq_stars", stars); } total += score; a.sfx("win"); HUB.confetti && HUB.confetti(30); }
      else a.sfx("bad");
      res = { won, st, t: 0, score, left, shown: 0 }; mode = "result"; hud();
    };
    const btn = (ctx, x, y, w, h, label, col, on) => { ctx.fillStyle = on === false ? "#555a" : col; rr(ctx, x, y, w, h, 12); ctx.fill(); ctx.strokeStyle = "#fff6"; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = "#fff"; ctx.font = "800 15px system-ui"; ctx.textAlign = "center"; ctx.fillText(label, x + w / 2, y + h / 2 + 5); };
    const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
    const grid = (i) => { const cw = (W - 56) / 3, ch = 74; return { x: 18 + (i % 3) * (cw + 10), y: 118 + Math.floor(i / 3) * (ch + 10), w: cw, h: ch }; };
    const inside = (p, x, y) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
    const resBtns = () => { const bw = (W - 64) / 3; return [0, 1, 2].map((i) => ({ x: 24 + i * (bw + 8), y: 326, w: bw, h: 46 })); };
    const colPick = { x: 24, y: H - 66, w: W - 48, h: 46 };

    a.dbg = { mode: () => mode, phase: () => phase, level: () => level, stars: () => stars.slice(), score: () => cnt(), enemies: () => (L ? L.enemies.length : 0), pick: (i) => { load(i); }, finish: (w) => finishLevel(w),  stableAll: () => Array.from({ length: NLEV }, (_, i) => stable(i, levelSeed(i))) };
    (A.dbg = A.dbg || {}).slingsquad = a.dbg; hud();

    return {
      down(x, y) {
        if (ended) return;
        if (mode === "menu") {
          for (let i = 0; i < NLEV; i++) if (inside(grid(i), x, y) && unlocked(i)) { a.sfx("turn"); return load(i); }
          if (total > 0 && inside(colPick, x, y)) { ended = true; a.finish(total); }
          return;
        }
        if (mode === "result") {
          if (res.t < 1.2) return; const [b0, b1, b2] = resBtns();
          if (res.won) { if (inside(b0, x, y)) load(level + 1 < NLEV ? level + 1 : level); else if (inside(b1, x, y)) load(level); else if (inside(b2, x, y)) { mode = "menu"; hud(); } }
          else if (x < W / 2 && y > b0.y) load(level); else if (y > b0.y) { mode = "menu"; hud(); }
          return;
        }
        if (phase === "fly") return power();
        if (phase !== "aim" || !cur || cur.hop > 0) return;
        const wx = x / sc + camX, wy = (y - yoff) / sc;
        if (Math.hypot(wx - cur.pos[0], wy - cur.pos[1]) < 2.4) { drag = true; move(x, y); }
      },
      move(x, y) { move(x, y); },
      up() { if (drag) { drag = false; if (phase === "aim" && mode === "play") launch(); } },
      key(k) { if (k === " ") power(); },
      update(dt0) {
        t += dt0; if (ended) return;
        if (mode === "menu") return;
        if (tsT > 0) { tsT -= dt0; if (tsT <= 0) ts = 1; }
        const dt = dt0 * ts; hintT = Math.max(0, hintT - dt0 * 0.2); bandT = Math.max(0, bandT - dt0); shake = Math.max(0, shake - dt0 * 30);
        if (shake > 0.5) a.shake(shake);
        if (mode === "result") { res.t += dt0; parts.forEach((p) => { p.vy += 10 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }); return; }
        for (let i = 0; i < 2; i++) world.step(dt / 2);
        for (const e of evs) { if (e.dmg > 14) { a.sfx("hit"); } if (e.body && e.body.data && e.body.data.enemy && e.dmg > 2) e.body.data.flash = 0.25; if (e.dmg > 4 && e.body && e.body.data.block) debris(e.pos[0], e.pos[1], e.body.data.mat, 1); }
        evs.length = 0;
        for (const b of [...world.bodies]) {
          if (b.dead || b.invMass === 0) continue;
          if (b.data.flash) b.data.flash = Math.max(0, b.data.flash - dt);
          if (b.hp !== Infinity && b.hp <= 0) kill(b);
          else if (b.pos[1] > 22 || b.pos[0] > 70 || b.pos[0] < -10) { if (b.data.enemy) { kills++; score += 50; L.enemies = L.enemies.filter((q) => q !== b); hud(); } world.remove(b); }
          else if (b.data.bird) {
            b.data.age += dt; const sp = Math.hypot(b.vel[0], b.vel[1]);
            if (b.data.ps > 6 && sp < b.data.ps * 0.55) { b.data.sq = 0.28; a.sfx("step"); puff(b.pos[0], b.pos[1] + 0.2, 3, "#ffffff"); }
            b.data.ps = sp; b.data.sq = Math.max(0, b.data.sq - dt);
            if (b.data.type === "bomb" && !b.data.used && b.data.age > 3.2) { b.data.used = true; boom(b); }
          }
        }
        for (const p of parts) { p.vy += (p.k === 3 ? -1 : 10) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt; if (p.k === 3) p.s += dt * 0.5; }
        parts = parts.filter((p) => p.life > 0 && p.y < 16);
        rings.forEach((r) => { r.r += dt * 7; r.life -= dt; }); rings = rings.filter((r) => r.life > 0);
        texts.forEach((q) => { q.life -= dt; q.y -= dt * 1.3; }); texts = texts.filter((q) => q.life > 0);
        trail.forEach((q) => { q.life -= dt * 1.4; }); trail = trail.filter((q) => q.life > 0);
        if (cur && cur.hop > 0 && phase === "aim") { cur.hop = Math.max(0, cur.hop - dt * 2.2); const u = 1 - cur.hop, fx = SL[0] - 1.8, fy = G - 0.4; cur.pos = [fx + (SL[0] - fx) * u, fy + (SL[1] - fy) * u - Math.sin(u * Math.PI) * 2.2]; if (cur.hop === 0) { cur.pos = [SL[0], SL[1]]; a.sfx("place"); } }
        let tx = 0;
        if (phase === "fly") { const bs = world.bodies.filter((b) => b.data.bird); if (bs.length) tx = clamp(Math.max(...bs.map((b) => b.pos[0])) - 6, 0, 14); }
        else if (phase === "settle") { const f = world.bodies.filter((b) => b.data.block || b.data.enemy); tx = f.length ? clamp(f.reduce((q, b) => q + b.pos[0], 0) / f.length - 8, 0, 14) : 0; }
        camX += (tx - camX) * Math.min(1, dt0 * 3);
        const birds = world.bodies.filter((b) => b.data.bird);
        if (phase === "fly") {
          flyT += dt;
          for (const b of birds) if (!b.dead && Math.hypot(b.vel[0], b.vel[1]) > 4 && Math.random() < 0.5) trail.push({ x: b.pos[0], y: b.pos[1], life: 0.7, c: T(b.data.type).c[0] });
          const moving = world.bodies.some((b) => b.invMass && (b.data.bird || b.data.block || b.data.enemy) && Math.hypot(b.vel[0], b.vel[1]) > 0.5 && b.pos[0] > -5);
          idleT = moving ? 0 : idleT + dt;
          if (!L.enemies.length) idleT = Math.max(idleT, 0.7);
          if (!birds.length || idleT > 1.1 || flyT > 9) { for (const b of birds) { puff(b.pos[0], b.pos[1], 4, "#fff"); world.remove(b); } phase = "settle"; nextWait = 0.5; }
        } else if (phase === "settle") {
          nextWait -= dt;
          const calm = !world.bodies.some((b) => b.invMass && Math.hypot(b.vel[0], b.vel[1]) > 0.6);
          if (nextWait <= 0 && (calm || nextWait < -3)) { if (!L.enemies.length) finishLevel(true); else if (!queue.length) finishLevel(false); else nextBird(); }
        }
      },
      draw(ctx) {
        scene(ctx);
        if (mode === "menu") drawMenu(ctx); else if (mode === "result") drawResult(ctx);
      },
    };

    function move(x, y) {
      if (!drag || phase !== "aim" || mode !== "play") return;
      const wx = x / sc + camX, wy = (y - yoff) / sc; let dx = wx - SL[0], dy = wy - SL[1]; const d = Math.hypot(dx, dy);
      if (d > 2.7) { dx *= 2.7 / d; dy *= 2.7 / d; } if (SL[1] + dy > G - 0.5) dy = G - 0.5 - SL[1];
      cur.pos = [SL[0] + dx, SL[1] + dy];
    }

    /* ---------- drawing */
    function bird(ctx, type, x, y, r, o) {
      o = o || {}; const k = NAME2[type] || type, C = SQUAD[k].c; ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0); ctx.scale(o.sx || 1, o.sy || 1);
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.15); g.addColorStop(0, C[0]); g.addColorStop(1, C[1]);
      ctx.fillStyle = C[1]; if (k === "pom") { ctx.beginPath(); ctx.arc(-r * 0.6, -r * 0.85, r * 0.28, 0, 7); ctx.arc(r * 0.6, -r * 0.85, r * 0.28, 0, 7); ctx.fill(); }
      if (k === "zip") { ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.9); ctx.lineTo(r * 0.1, -r * 1.55); ctx.lineTo(r * 0.5, -r * 0.85); ctx.fill(); }
      if (k === "bolt") { ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.8); ctx.lineTo(-r * 0.25, -r * 1.5); ctx.lineTo(0, -r * 0.95); ctx.lineTo(r * 0.3, -r * 1.55); ctx.lineTo(r * 0.5, -r * 0.8); ctx.fill(); }
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.strokeStyle = "#0004"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = "#ffffff30"; ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.5, r * 0.4, r * 0.22, -0.5, 0, 7); ctx.fill();
      if (k === "pom") { ctx.fillStyle = "#ff5a7a66"; ctx.beginPath(); ctx.arc(-r * 0.65, r * 0.25, r * 0.17, 0, 7); ctx.arc(r * 0.65, r * 0.25, r * 0.17, 0, 7); ctx.fill(); }
      if (k === "bolt") { ctx.fillStyle = "#fff9"; ctx.beginPath(); ctx.moveTo(0, r * 0.15); ctx.lineTo(-r * 0.25, r * 0.6); ctx.lineTo(-r * 0.02, r * 0.55); ctx.lineTo(-r * 0.12, r * 0.95); ctx.lineTo(r * 0.28, r * 0.45); ctx.lineTo(r * 0.04, r * 0.5); ctx.fill(); }
      if (k === "boom") { ctx.strokeStyle = "#b9a8f0"; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0.4, 2.7); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = "#caa86a"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 0.2, -r * 1.3, r * 0.45, -r * 1.35); ctx.stroke(); ctx.fillStyle = Math.sin(t * 20) > 0 ? "#ff5a3a" : "#ffd24a"; ctx.beginPath(); ctx.arc(r * 0.47, -r * 1.38, r * 0.17, 0, 7); ctx.fill(); }
      const lk = o.look || [1, 0], mood = o.mood || "idle", er = r * 0.27, blink = Math.sin(t * 1.7 + r * 9) > 0.985;
      for (const sx of [-0.34, 0.34]) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(r * sx, -r * 0.08, er, blink ? er * 0.12 : er * (mood === "fly" ? 1.2 : 1.05), 0, 0, 7); ctx.fill(); if (!blink) { ctx.fillStyle = "#1a1a2a"; ctx.beginPath(); ctx.arc(r * sx + lk[0] * er * 0.4, -r * 0.08 + lk[1] * er * 0.4, er * (mood === "fly" ? 0.4 : 0.55), 0, 7); ctx.fill(); } }
      if (k === "zip") { ctx.strokeStyle = "#0b3a55"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(-r * 0.34, -r * 0.08, er * 1.3, 0, 7); ctx.arc(r * 0.34, -r * 0.08, er * 1.3, 0, 7); ctx.moveTo(-r * 0.05, -r * 0.08); ctx.lineTo(r * 0.05, -r * 0.08); ctx.stroke(); }
      ctx.strokeStyle = "#2a1020"; ctx.lineWidth = 2; ctx.beginPath();
      if (mood === "fly") ctx.ellipse(0, r * 0.42, r * 0.12, r * 0.15, 0, 0, 7);
      else if (mood === "ouch") { ctx.moveTo(-r * 0.2, r * 0.5); ctx.lineTo(-r * 0.07, r * 0.4); ctx.lineTo(r * 0.07, r * 0.5); ctx.lineTo(r * 0.2, r * 0.4); }
      else if (mood === "aim") { ctx.moveTo(-r * 0.2, r * 0.45); ctx.lineTo(r * 0.2, r * 0.45); }
      else ctx.arc(0, r * 0.32, r * 0.2, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.restore();
    }
    function bot(ctx, b) {
      const r = b.r * sc, hp = b.hp / (b.hp0 || 4), hurt = hp < 0.5, crit = hp < 0.25, fl = b.data.flash > 0;
      ctx.save(); ctx.rotate(-b.rot);
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.4, 1, 0, 0, r * 1.1); g.addColorStop(0, fl ? "#fff" : "#c9d8e6"); g.addColorStop(1, fl ? "#ffd" : "#5f7a94");
      ctx.strokeStyle = "#3a4d60"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, -r * 0.95); ctx.lineTo(r * 0.1, -r * 1.45); ctx.stroke(); ctx.fillStyle = Math.sin(t * 6 + r) > 0 ? "#ff5a5a" : "#ffb4b4"; ctx.beginPath(); ctx.arc(r * 0.1, -r * 1.5, r * 0.14, 0, 7); ctx.fill();
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#2a3644"; rr(ctx, -r * 0.78, -r * 0.34, r * 1.56, r * 0.62, r * 0.3); ctx.fill();
      const eye = crit ? "#ff4d4d" : hurt ? "#ffc247" : "#5dffa3"; ctx.fillStyle = eye; ctx.shadowColor = eye; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(Math.sin(t * 1.3 + r) * r * 0.2, -r * 0.03, r * 0.2, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#3a4d60"; for (const [x, y] of [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]]) { ctx.beginPath(); ctx.arc(r * x * 0.92, r * y * 0.92, r * 0.07, 0, 7); ctx.fill(); }
      if (hurt) { ctx.strokeStyle = "#1c2733"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.95); ctx.lineTo(-r * 0.1, -r * 0.5); ctx.lineTo(-r * 0.3, -r * 0.35); ctx.moveTo(r * 0.5, r * 0.4); ctx.lineTo(r * 0.2, r * 0.7); ctx.stroke(); }
      if (crit && Math.random() < 0.15) { ctx.fillStyle = "#ffe36b"; ctx.fillRect(r * rnd(-0.7, 0.7), r * rnd(-0.9, 0.9), 3, 3); }
      ctx.restore();
    }
    function scene(ctx) {
      const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#4f9bff"); sky.addColorStop(0.6, "#a8dcff"); sky.addColorStop(1, "#fff1c9"); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(W - 58, 72); ctx.rotate(t * 0.05); ctx.fillStyle = "#fff6b055"; for (let i = 0; i < 10; i++) { ctx.rotate(0.628); ctx.fillRect(30, -3, 26, 6); } ctx.restore();
      ctx.fillStyle = "#fff8c4"; ctx.beginPath(); ctx.arc(W - 58, 72, 24, 0, 7); ctx.fill();
      for (let i = 0; i < 5; i++) { const x = ((i * 120 + t * 7 - camX * 5) % (W + 160) + W + 160) % (W + 160) - 80, y = 60 + (i % 3) * 40; ctx.fillStyle = "#ffffffd6"; ctx.beginPath(); ctx.ellipse(x, y, 40, 12, 0, 0, 7); ctx.ellipse(x + 18, y - 8, 26, 14, 0, 0, 7); ctx.fill(); }
      for (let i = 0; i < 3; i++) { const x = ((t * 22 + i * 140) % (W + 80)) - 40, y = 120 + i * 24 + Math.sin(t * 3 + i) * 6; ctx.strokeStyle = "#2b3a55aa"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.quadraticCurveTo(x - 2, y - 4 - Math.sin(t * 9 + i) * 3, x, y); ctx.quadraticCurveTo(x + 2, y - 4 - Math.sin(t * 9 + i) * 3, x + 6, y); ctx.stroke(); }
      const gy = G * sc + yoff;
      const hills = (col, base, amp, par, step) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W + step; x += step) ctx.lineTo(x, base - Math.abs(Math.sin((x + camX * par) / 70) * amp) - Math.sin((x + camX * par) / 31) * amp * 0.25); ctx.lineTo(W, H); ctx.fill(); };
      hills("#9ad6b0", gy - 95, 55, 4, 12); hills("#6fc08f", gy - 55, 45, 10, 10); hills("#4aa56d", gy - 18, 30, 20, 10);
      ctx.fillStyle = "#8a6240"; ctx.fillRect(0, gy, W, H - gy); const gg = ctx.createLinearGradient(0, gy - 4, 0, gy + 12); gg.addColorStop(0, "#6adf55"); gg.addColorStop(1, "#37a53a"); ctx.fillStyle = gg; ctx.fillRect(0, gy - 4, W, 14);
      ctx.fillStyle = "#00000020"; for (let i = 0; i < 24; i++) ctx.fillRect(((i * 53 - camX * sc) % (W + 20) + W + 20) % (W + 20), gy + 18 + (i % 4) * 14, 14, 5);
      ctx.strokeStyle = "#4fc84a"; ctx.lineWidth = 2; for (let i = 0; i < 40; i++) { const x = ((i * 23 - camX * sc) % (W + 30) + W + 30) % (W + 30), sw = Math.sin(t * 2 + i) * 2; ctx.beginPath(); ctx.moveTo(x, gy - 3); ctx.lineTo(x + sw, gy - 9 - (i % 3) * 2); ctx.stroke(); }
      if (mode === "menu") return;
      // slingshot (back arm)
      const [sx, sy] = w2s(SL[0], SL[1] + 0.2), bandL = [sx - 9, sy - 18], bandR = [sx + 9, sy - 22];
      ctx.lineCap = "round"; ctx.strokeStyle = "#5a3a1e"; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(sx, sy + 70); ctx.lineTo(sx, sy + 10); ctx.moveTo(sx, sy + 12); ctx.lineTo(bandL[0], bandL[1]); ctx.stroke();
      // queue waiting on the grass
      queue.slice(cur && phase === "aim" ? 1 : 0).forEach((k, i) => { const [qx, qy] = w2s(SL[0] - 2.8 - i * 0.95, G - 0.42), hop = Math.max(0, Math.sin(t * 5 + i * 1.7)) ** 6 * 5; bird(ctx, k, qx, qy - hop, T(k).r * sc * 0.95, { mood: "idle", look: [0.7, -0.2] }); });
      let pouch = null;
      if (cur && phase === "aim") { pouch = w2s(cur.pos[0], cur.pos[1]); }
      else if (bandT > 0 && bandFrom) { const u = 1 - bandT / 0.28, wob = Math.sin(u * 22) * (1 - u) * 6, p = w2s(bandFrom[0] + (SL[0] - bandFrom[0]) * Math.min(1, u * 2.2), bandFrom[1] + (SL[1] - bandFrom[1]) * Math.min(1, u * 2.2)); pouch = [p[0] + wob, p[1]]; }
      if (pouch) { ctx.strokeStyle = "#2b1a0e"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(bandL[0], bandL[1]); ctx.lineTo(pouch[0] - 3, pouch[1] + 1); ctx.stroke(); }
      if (cur && phase === "aim" && drag) { const dx = SL[0] - cur.pos[0], dy = SL[1] - cur.pos[1]; if (Math.hypot(dx, dy) > 0.4) for (let i = 1; i < 18; i++) { const tt = i * 0.09, px = cur.pos[0] + dx * 9.4 * tt, py = cur.pos[1] + dy * 9.4 * tt + 5 * tt * tt, [qx, qy] = w2s(px, py); if (qy > gy) break; ctx.fillStyle = `rgba(255,255,255,${0.95 - i * 0.045})`; ctx.beginPath(); ctx.arc(qx, qy, 3.6 - i * 0.12, 0, 7); ctx.fill(); ctx.strokeStyle = "#0003"; ctx.lineWidth = 1; ctx.stroke(); } }
      for (const q of trail) { const [x, y] = w2s(q.x, q.y); ctx.globalAlpha = Math.max(0, q.life) * 0.8; ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(x, y, 3.4 * q.life + 1, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
      for (const b of world.bodies) {
        if (b.data.ground) continue; const [x, y] = w2s(b.pos[0], b.pos[1]); if (x < -90 || x > W + 90) continue;
        ctx.save(); ctx.translate(x, y); ctx.rotate(b.rot);
        if (b.data.block) {
          const m = b.data.mat, w = b.hw * 2 * sc, h = b.hh * 2 * sc, hurt = 1 - clamp(b.hp / (b.hp0 || 1), 0, 1);
          ctx.fillStyle = "#0003"; ctx.fillRect(-w / 2 + 2, -h / 2 + 3, w, h);
          const gr = ctx.createLinearGradient(0, -h / 2, 0, h / 2); gr.addColorStop(0, m === "ice" ? "#d4f3ff" : m === "stone" ? "#b4bcc6" : "#d9a066"); gr.addColorStop(1, S.MAT[m].col); ctx.fillStyle = gr; ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.strokeStyle = m === "wood" ? "#7d4f22" : m === "stone" ? "#5f6872" : "#5fb4dc"; ctx.lineWidth = 2; ctx.strokeRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);
          if (m === "wood") { ctx.strokeStyle = "#a8703a"; ctx.lineWidth = 1; for (let i = 1; i < 4; i++) { if (w > h) { const f = -h / 2 + h * i / 4; ctx.beginPath(); ctx.moveTo(-w / 2 + 3, f); ctx.lineTo(w / 2 - 3, f); ctx.stroke(); } else { const gx = -w / 2 + w * i / 4; ctx.beginPath(); ctx.moveTo(gx, -h / 2 + 3); ctx.lineTo(gx, h / 2 - 3); ctx.stroke(); } } ctx.fillStyle = "#7d4f22"; ctx.beginPath(); ctx.arc(-w / 2 + 4, -h / 2 + 4, 1.6, 0, 7); ctx.arc(w / 2 - 4, h / 2 - 4, 1.6, 0, 7); ctx.fill(); }
          if (m === "stone") { ctx.fillStyle = "#00000018"; ctx.fillRect(-w / 4, -h / 4, w / 6, h / 6); ctx.fillRect(w / 6, 0, w / 8, h / 5); }
          if (m === "ice") { ctx.strokeStyle = "#ffffffaa"; ctx.beginPath(); ctx.moveTo(-w / 3, -h / 2 + 3); ctx.lineTo(-w / 6, -h / 4); ctx.stroke(); }
          if (hurt > 0.3) { ctx.strokeStyle = "#000a"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-w / 4, -h / 2); ctx.lineTo(0, 0); ctx.lineTo(w / 5, h / 2); if (hurt > 0.6) { ctx.moveTo(0, 0); ctx.lineTo(w / 2, -h / 4); ctx.moveTo(0, 0); ctx.lineTo(-w / 2, h / 5); } ctx.stroke(); }
        } else if (b.data.enemy) bot(ctx, b);
        else if (b.data.bird) { const sp = Math.hypot(b.vel[0], b.vel[1]), st = clamp(sp * 0.012, 0, 0.3), sq = b.data.sq > 0 ? b.data.sq / 0.28 : 0; ctx.rotate(-b.rot); ctx.rotate(Math.atan2(b.vel[1], b.vel[0])); bird(ctx, b.data.type, 0, 0, b.r * sc, { sx: 1 + st - sq * 0.25, sy: 1 - st * 0.6 + sq * 0.2, mood: sq > 0 ? "ouch" : sp > 3 ? "fly" : "idle", look: [1, 0] }); }
        ctx.restore();
      }
      if (cur && phase === "aim") { const [bx, by] = w2s(cur.pos[0], cur.pos[1]), dx = SL[0] - cur.pos[0], dy = SL[1] - cur.pos[1], pull = Math.hypot(dx, dy), an = Math.atan2(dy, dx); bird(ctx, cur.type, bx, by, T(cur.type).r * sc, { rot: drag ? an : 0, sx: 1 + pull * 0.06, sy: 1 - pull * 0.04, mood: drag ? "aim" : "idle", look: drag ? [1, 0] : [0.8, -0.2] }); }
      ctx.strokeStyle = "#7a4a22"; ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(sx + 10, sy + 70); ctx.lineTo(sx + 10, sy + 8); ctx.lineTo(bandR[0], bandR[1]); ctx.stroke();
      if (pouch) { ctx.strokeStyle = "#2b1a0e"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(bandR[0], bandR[1]); ctx.lineTo(pouch[0] + 3, pouch[1] + 1); ctx.stroke(); }
      for (const r of rings) { const [x, y] = w2s(r.x, r.y); ctx.globalAlpha = clamp(r.life * 2, 0, 1); ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r.r * sc, 0, 7); ctx.stroke(); } ctx.globalAlpha = 1;
      for (const p of parts) {
        const [x, y] = w2s(p.x, p.y); ctx.globalAlpha = clamp(p.life * (p.k === 3 ? 1.2 : 1), 0, 1); ctx.fillStyle = p.col; ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); const s = p.s * sc;
        if (p.k === 0) ctx.fillRect(-s, -s * 0.18, s * 2, s * 0.36); else if (p.k === 1) ctx.fillRect(-s / 2, -s / 2, s, s); else if (p.k === 2) { ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.6); ctx.lineTo(-s * 0.7, s * 0.6); ctx.closePath(); ctx.fill(); }
        else if (p.k === 3) { ctx.beginPath(); ctx.arc(0, 0, s * 1.6, 0, 7); ctx.fill(); }
        else if (p.k === 4) { ctx.beginPath(); for (let i = 0; i < 5; i++) { const an = (i * 2 * Math.PI) / 5 - Math.PI / 2; ctx.lineTo(Math.cos(an) * s * 1.6, Math.sin(an) * s * 1.6); ctx.lineTo(Math.cos(an + 0.63) * s * 0.7, Math.sin(an + 0.63) * s * 0.7); } ctx.closePath(); ctx.fill(); }
        else { ctx.fillRect(-s * 0.9, -s * 0.9, s * 1.8, s * 1.8); ctx.fillStyle = "#3a4d60"; ctx.fillRect(-s * 0.3, -s * 0.3, s * 0.6, s * 0.6); }
        ctx.restore();
      } ctx.globalAlpha = 1;
      ctx.font = "900 17px system-ui"; ctx.textAlign = "center"; for (const q of texts) { const [x, y] = w2s(q.x, q.y); ctx.globalAlpha = clamp(q.life * 1.5, 0, 1); ctx.fillStyle = "#000a"; ctx.fillText(q.t, x + 1.5, y + 1.5); ctx.fillStyle = q.col; ctx.fillText(q.t, x, y); } ctx.globalAlpha = 1;
      if (hintT > 0 && phase === "aim" && mode === "play") { ctx.fillStyle = "#000b"; rr(ctx, 14, H - 58, W - 28, 42, 12); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "700 12px system-ui"; ctx.fillText("Drag back & release · tap mid-air for power", W / 2, H - 32); }
      if (phase === "fly" && cur && cur.body && !cur.body.data.used) { ctx.fillStyle = "#000b"; rr(ctx, W / 2 - 62, 12, 124, 28, 14); ctx.fill(); ctx.fillStyle = T(cur.type).c[0]; ctx.font = "900 12px system-ui"; ctx.fillText(`TAP → ${T(cur.type).tip}`, W / 2, 31); }
    }
    function drawMenu(ctx) {
      ctx.fillStyle = "#0b1a3acc"; ctx.fillRect(0, 0, W, H);
      ctx.font = "900 30px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#000a"; ctx.fillText("SLING SQUAD", W / 2 + 2, 52); ctx.fillStyle = "#ffd54a"; ctx.fillText("SLING SQUAD", W / 2, 50);
      ctx.font = "600 13px system-ui"; ctx.fillStyle = "#cfe4ff"; ctx.fillText("Beat the robots. Save birds for 3 stars.", W / 2, 74);
      ["pom", "zip", "bolt", "boom"].forEach((k, i) => bird(ctx, k, W / 2 + (i - 1.5) * 52, 98, 15, { mood: "idle", look: [Math.sin(t + i), 0.2] }));
      for (let i = 0; i < NLEV; i++) {
        const g = grid(i), ok = unlocked(i), st = stars[i] || 0;
        ctx.fillStyle = ok ? "#1d6fd8" : "#3b4658"; rr(ctx, g.x, g.y + 16, g.w, g.h - 16, 14); ctx.fill(); ctx.strokeStyle = ok ? "#9fd0ff" : "#667086"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#fff"; ctx.font = "900 24px system-ui"; ctx.fillText(ok ? String(i + 1) : "🔒", g.x + g.w / 2, g.y + 52);
        for (let s = 0; s < 3; s++) { ctx.font = "900 16px system-ui"; ctx.fillStyle = s < st ? "#ffd54a" : "#ffffff44"; ctx.fillText("★", g.x + g.w / 2 + (s - 1) * 20, g.y + 14 + (s === 1 ? -2 : 4) + 12); }
      }
      if (total > 0) btn(ctx, colPick.x, colPick.y, colPick.w, colPick.h, `COLLECT 🪙 (score ${total})`, "#16a34a");
      else { ctx.fillStyle = "#cfe4ff"; ctx.font = "600 12px system-ui"; ctx.fillText("Clear levels, then COLLECT to bank your coins", W / 2, H - 40); }
    }
    function drawResult(ctx) {
      const u = clamp(res.t / 0.4, 0, 1); ctx.fillStyle = `rgba(8,14,34,${0.65 * u})`; ctx.fillRect(0, 0, W, H);
      const py = 120 + (1 - u) * -40; ctx.fillStyle = "#16233f"; rr(ctx, 20, py, W - 40, 270, 20); ctx.fill(); ctx.strokeStyle = res.won ? "#ffd54a" : "#ff6b6b"; ctx.lineWidth = 3; ctx.stroke();
      ctx.textAlign = "center"; ctx.font = "900 26px system-ui"; ctx.fillStyle = res.won ? "#ffd54a" : "#ff8a8a"; ctx.fillText(res.won ? "LEVEL CLEAR!" : "TRY AGAIN", W / 2, py + 44);
      for (let s = 0; s < 3; s++) { const t0 = 0.5 + s * 0.35, k = clamp((res.t - t0) / 0.35, 0, 1), on = s < res.st, sz = (on ? 1 + Math.sin(k * Math.PI) * 0.5 : 1) * (k > 0 || !on ? 1 : 0.1); if (on && k > 0 && res.shown <= s) { res.shown = s + 1; a.sfx("coin"); a.tone(600 + s * 200, 0.15, "triangle", 0.1); }
        ctx.save(); ctx.translate(W / 2 + (s - 1) * 62, py + 104 - (s === 1 ? 10 : 0)); ctx.scale(sz, sz); ctx.font = "900 54px system-ui"; ctx.fillStyle = on && k > 0 ? "#ffd54a" : "#ffffff26"; ctx.fillText("★", 0, 0); ctx.restore(); }
      const shown = Math.floor(res.score * clamp((res.t - 0.4) / 1.0, 0, 1)); ctx.font = "800 20px system-ui"; ctx.fillStyle = "#fff"; ctx.fillText(`Score ${shown}`, W / 2, py + 160);
      ctx.font = "600 13px system-ui"; ctx.fillStyle = "#9fb3d9"; ctx.fillText(res.won ? `${res.left} hero${res.left === 1 ? "" : "es"} left over (+${res.left * 100})` : "Out of heroes. Aim for the supports!", W / 2, py + 186);
      const [b0, b1, b2] = resBtns(); b0.y = b1.y = b2.y = py + 206; const lastLevel = level + 1 >= NLEV;
      if (res.won) { btn(ctx, b0.x, b0.y, b0.w, b0.h, lastLevel ? "↻ Again" : "Next ▶", "#16a34a", res.t > 1.2); btn(ctx, b1.x, b1.y, b1.w, b1.h, "↻ Retry", "#2563eb", res.t > 1.2); btn(ctx, b2.x, b2.y, b2.w, b2.h, "☰ Map", "#64748b", res.t > 1.2); }
      else { btn(ctx, b0.x, b0.y, (b0.w + b1.w) / 2 + 4, b0.h, "↻ Retry", "#16a34a", res.t > 1.2); btn(ctx, b0.x + (b0.w + b1.w) / 2 + 12, b0.y, (b0.w + b1.w) / 2 + 4, b0.h, "☰ Map", "#64748b", res.t > 1.2); }
      resBtns.cache = [b0, b1, b2];
    }
  });
})();
