/* Slingshot Siege core: level builder + damage rules on top of phys2d. DOM-free so it can be unit-simulated in node. Own design/art. */
(function (root) {
  "use strict";
  const P2 = typeof require !== "undefined" && typeof module !== "undefined" ? require("./phys2d.js") : root.P2;
  const MAT = {
    wood: { density: 0.9, friction: 0.6, rest: 0.05, hp: 26, col: "#c68a4d" },
    stone: { density: 1.6, friction: 0.7, rest: 0.02, hp: 70, col: "#9aa3ad" },
    ice: { density: 0.6, friction: 0.15, rest: 0.05, hp: 12, col: "#a8e4ff" },
  };
  const GROUND_Y = 12, SLING = [3.2, 9.4];
  function rngMaker(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  function build(world, level, seed) {
    const rnd = rngMaker(seed + level * 7919), pick = (a) => a[Math.floor(rnd() * a.length)];
    world.add(new P2.Body({ x: 40, y: GROUND_Y + 1, w: 120, h: 2, static: true, friction: 0.9, data: { ground: true } }));
    const mats = level < 2 ? ["wood"] : level < 5 ? ["wood", "wood", "stone", "ice"] : ["wood", "stone", "stone", "ice"];
    const out = { enemies: [], blocks: [] };
    const blk = (x, y, w, h, m) => { const M = MAT[m], b = world.add(new P2.Body({ x, y, w, h, density: M.density, friction: M.friction, rest: M.rest, hp: M.hp * (0.6 + 0.4 * Math.min(w, h) / 0.5), data: { mat: m, block: true } })); b.hp0 = b.hp; out.blocks.push(b); return b; };
    const foe = (x, y, r) => { const e = world.add(new P2.Body({ x, y, circle: r || 0.5, density: 0.7, friction: 0.5, rest: 0.1, hp: 4, data: { enemy: true } })); e.hp0 = 4; out.enemies.push(e); return e; };
    const nStruct = Math.min(3, 1 + Math.floor(level / 3)), baseX = nStruct > 1 ? 11.5 : 13;
    for (let s = 0; s < nStruct; s++) {
      const tiers = Math.min(nStruct > 1 ? 3 : 4, 1 + Math.floor((level + s) / 2) % 3 + (level > 5 ? 1 : 0)), w = 3.2 + rnd() * 0.5, cx = baseX + s * 5.4 + rnd() * 0.3;
      let y = GROUND_Y;
      for (let t = 0; t < tiers; t++) {
        const m = pick(mats), post = 2.0, pw = 0.5, inside = rnd() < 0.8;
        blk(cx - w / 2 + pw / 2, y - post / 2, pw, post, m); blk(cx + w / 2 - pw / 2, y - post / 2, pw, post, m);
        if (inside) foe(cx + (rnd() - 0.5) * 0.6, y - 0.52, 0.5);
        else if (rnd() < 0.5) blk(cx, y - post / 2, 0.5, post * 0.9, m);
        y -= post; { const lighter = mats.filter((q) => MAT[q].density <= MAT[m].density * 1.45); blk(cx, y - 0.25, w + 0.4, 0.5, pick(lighter.length ? lighter : [m])); } y -= 0.5;
      }
      if (rnd() < 0.5) { blk(cx, y - 0.3, 0.6, 0.6, pick(mats)); if (rnd() < 0.7) foe(cx, y - 0.6 - 0.46, 0.45); }
      else if (rnd() < 0.7) foe(cx + (rnd() - 0.5) * 0.6, y - 0.47, 0.45);
    }
    if (!out.enemies.length) foe(baseX, GROUND_Y - 0.5, 0.5);
    const kinds = ["red", "red", "blue", "yellow", "bomb", "red", "blue", "yellow"], n = Math.min(6, 3 + (out.enemies.length > 3 ? 1 : 0) + (level > 4 ? 1 : 0));
    out.birds = Array.from({ length: n }, (_, i) => (level === 0 ? "red" : level === 1 ? (i === 1 ? "blue" : "red") : kinds[(i + level) % kinds.length]));
    return out;
  }

  /* impulse -> damage. Returns list of {body, dmg} events so the view can show hits. */
  function applyDamage(world, arb, events) {
    if (!(arb.speed > 2.0)) return;           // resting contacts never hurt
    const imp = arb.impulse - 1.5; if (imp <= 0) return;
    for (const b of [arb.A, arb.B]) {
      if (b.invMass === 0 || b.hp === Infinity || b.dead) continue;
      const other = b === arb.A ? arb.B : arb.A, share = other.invMass === 0 ? 1.0 : other.data.bird ? 2.2 : 1.0;
      const dmg = imp * share; b.hp -= dmg; events.push({ body: b, dmg, pos: arb.c[0].pos });
    }
  }
  function blast(world, pos, radius, power, events) {
    for (const b of world.bodies) {
      if (b.invMass === 0) continue;
      const d = Math.hypot(b.pos[0] - pos[0], b.pos[1] - pos[1]); if (d > radius) continue;
      const k = 1 - d / radius, nx = (b.pos[0] - pos[0]) / (d || 1), ny = (b.pos[1] - pos[1]) / (d || 1);
      b.vel[0] += nx * power * k * b.invMass * 2.2; b.vel[1] += ny * power * k * b.invMass * 2.2 - 1; b.idle = 0;
      if (b.hp !== Infinity) { b.hp -= power * k * 1.6; events.push({ body: b, dmg: power * k, pos: b.pos }); }
    }
  }
  function settle(world, frames) {         // let the fort come to rest, then give everything full health back
    for (let i = 0; i < frames; i++) world.step(1 / 60);
    for (const b of world.bodies) if (b.hp !== Infinity) { b.hp = b.hp0 == null ? b.hp : b.hp0; }
  }
  const api = { settle, MAT, GROUND_Y, SLING, build, applyDamage, blast, rngMaker };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SIEGE = api;
})(typeof window !== "undefined" ? window : globalThis);
