/* phys2d: a small rigid-body engine (boxes + circles, impulse solver with warm starting and friction), own code
   following the classic sequential-impulse design. Units: metres, y points DOWN. Used by Slingshot Siege. */
(function (root) {
  "use strict";
  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1]], sub: (a, b) => [a[0] - b[0], a[1] - b[1]], mul: (a, s) => [a[0] * s, a[1] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1], cross: (a, b) => a[0] * b[1] - a[1] * b[0],
  };
  const rotMul = (c, s, v) => [c * v[0] - s * v[1], s * v[0] + c * v[1]];          // R(angle) * v
  const rotMulT = (c, s, v) => [c * v[0] + s * v[1], -s * v[0] + c * v[1]];        // R^T * v

  class Body {
    constructor(o) {
      this.kind = o.circle ? "c" : "b";
      this.pos = [o.x, o.y]; this.rot = o.rot || 0; this.vel = [0, 0]; this.w = 0;
      this.hw = o.circle ? o.circle : o.w / 2; this.hh = o.circle ? o.circle : o.h / 2;   // half extents / radius
      this.r = o.circle || 0;
      this.friction = o.friction == null ? 0.5 : o.friction; this.rest = o.rest || 0;
      const m = o.static ? Infinity : (o.mass || (o.circle ? Math.PI * o.circle * o.circle * (o.density || 1) : o.w * o.h * (o.density || 1)));
      this.mass = m; this.invMass = m === Infinity ? 0 : 1 / m;
      const I = o.static ? Infinity : (o.circle ? 0.5 * m * o.circle * o.circle : m * (o.w * o.w + o.h * o.h) / 12);
      this.I = I; this.invI = I === Infinity ? 0 : 1 / I;
      this.data = o.data || {}; this.hp = o.hp == null ? Infinity : o.hp; this.dead = false;
      this.static = !!o.static; this.idle = 0; this.lin = o.lin == null ? 0.05 : o.lin; this.ang = o.ang == null ? 0.08 : o.ang;
    }
    radiusBound() { return this.kind === "c" ? this.r : Math.hypot(this.hw, this.hh); }
  }

  /* ---------- collision: box/box (SAT + clipping), circle/box, circle/circle ---------- */
  const E = { NO: 0, E1: 1, E2: 2, E3: 3, E4: 4 };
  function incident(h, pos, c, s, normal) {
    const n0 = rotMulT(c, s, normal), n = [-n0[0], -n0[1]];
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]);
    let a, b;
    if (ax > ay) {
      if (n[0] > 0) { a = { v: [h[0], -h[1]], f: [E.E3, E.E4] }; b = { v: [h[0], h[1]], f: [E.E4, E.E1] }; }
      else { a = { v: [-h[0], h[1]], f: [E.E1, E.E2] }; b = { v: [-h[0], -h[1]], f: [E.E2, E.E3] }; }
    } else if (n[1] > 0) { a = { v: [h[0], h[1]], f: [E.E4, E.E1] }; b = { v: [-h[0], h[1]], f: [E.E1, E.E2] }; }
    else { a = { v: [-h[0], -h[1]], f: [E.E2, E.E3] }; b = { v: [h[0], -h[1]], f: [E.E3, E.E4] }; }
    [a, b].forEach((p) => { p.v = V.add(pos, rotMul(c, s, p.v)); p.k = ["0", "0", p.f[0], p.f[1]]; });
    return [a, b];
  }
  function clip(vIn, normal, offset, edge) {
    const out = [], d0 = V.dot(normal, vIn[0].v) - offset, d1 = V.dot(normal, vIn[1].v) - offset;
    if (d0 <= 0) out.push(vIn[0]); if (d1 <= 0) out.push(vIn[1]);
    if (d0 * d1 < 0) {
      const t = d0 / (d0 - d1), v = V.add(vIn[0].v, V.mul(V.sub(vIn[1].v, vIn[0].v), t));
      if (d0 > 0) out.push({ v, k: [edge, vIn[0].k[1], "0", vIn[0].k[3]] }); else out.push({ v, k: [vIn[1].k[0], edge, vIn[1].k[2], "0"] });
    }
    return out;
  }
  function boxBox(A, B) {
    const hA = [A.hw, A.hh], hB = [B.hw, B.hh], cA = Math.cos(A.rot), sA = Math.sin(A.rot), cB = Math.cos(B.rot), sB = Math.sin(B.rot);
    const dp = V.sub(B.pos, A.pos), dA = rotMulT(cA, sA, dp), dB = rotMulT(cB, sB, dp);
    // C = RA^T * RB
    const C = [[cA * cB + sA * sB, -cA * sB + sA * cB], [-sA * cB + cA * sB, sA * sB + cA * cB]];
    const aC = [[Math.abs(C[0][0]), Math.abs(C[0][1])], [Math.abs(C[1][0]), Math.abs(C[1][1])]];
    const fAx = Math.abs(dA[0]) - hA[0] - (aC[0][0] * hB[0] + aC[0][1] * hB[1]);
    const fAy = Math.abs(dA[1]) - hA[1] - (aC[1][0] * hB[0] + aC[1][1] * hB[1]);
    if (fAx > 0 || fAy > 0) return [];
    const fBx = Math.abs(dB[0]) - (aC[0][0] * hA[0] + aC[1][0] * hA[1]) - hB[0];
    const fBy = Math.abs(dB[1]) - (aC[0][1] * hA[0] + aC[1][1] * hA[1]) - hB[1];
    if (fBx > 0 || fBy > 0) return [];
    const RA1 = [cA, sA], RA2 = [-sA, cA], RB1 = [cB, sB], RB2 = [-sB, cB];
    let axis = "ax", sep = fAx, normal = dA[0] > 0 ? RA1 : [-RA1[0], -RA1[1]];
    const rel = 0.95, abs = 0.01;
    if (fAy > rel * sep + abs * hA[1]) { axis = "ay"; sep = fAy; normal = dA[1] > 0 ? RA2 : [-RA2[0], -RA2[1]]; }
    if (fBx > rel * sep + abs * hB[0]) { axis = "bx"; sep = fBx; normal = dB[0] > 0 ? RB1 : [-RB1[0], -RB1[1]]; }
    if (fBy > rel * sep + abs * hB[1]) { axis = "by"; sep = fBy; normal = dB[1] > 0 ? RB2 : [-RB2[0], -RB2[1]]; }
    let front, sideN, side, negSide, posSide, negE, posE, frontN, inc;
    if (axis === "ax") { frontN = normal; front = V.dot(A.pos, frontN) + hA[0]; sideN = RA2; side = V.dot(A.pos, sideN); negSide = -side + hA[1]; posSide = side + hA[1]; negE = E.E3; posE = E.E1; inc = incident(hB, B.pos, cB, sB, frontN); }
    else if (axis === "ay") { frontN = normal; front = V.dot(A.pos, frontN) + hA[1]; sideN = RA1; side = V.dot(A.pos, sideN); negSide = -side + hA[0]; posSide = side + hA[0]; negE = E.E2; posE = E.E4; inc = incident(hB, B.pos, cB, sB, frontN); }
    else if (axis === "bx") { frontN = [-normal[0], -normal[1]]; front = V.dot(B.pos, frontN) + hB[0]; sideN = RB2; side = V.dot(B.pos, sideN); negSide = -side + hB[1]; posSide = side + hB[1]; negE = E.E3; posE = E.E1; inc = incident(hA, A.pos, cA, sA, frontN); }
    else { frontN = [-normal[0], -normal[1]]; front = V.dot(B.pos, frontN) + hB[1]; sideN = RB1; side = V.dot(B.pos, sideN); negSide = -side + hB[0]; posSide = side + hB[0]; negE = E.E2; posE = E.E4; inc = incident(hA, A.pos, cA, sA, frontN); }
    const c1 = clip(inc, [-sideN[0], -sideN[1]], negSide, negE); if (c1.length < 2) return [];
    const c2 = clip(c1, sideN, posSide, posE); if (c2.length < 2) return [];
    const out = [];
    for (const p of c2) {
      const separation = V.dot(frontN, p.v) - front;
      if (separation <= 0) out.push({ sep: separation, n: normal, pos: V.sub(p.v, V.mul(frontN, separation)), key: p.k.join(",") });
    }
    return out;
  }
  function circleBox(C, B, swap) {           // contact normal must point from first body to second; swap => C is second
    const c = Math.cos(B.rot), s = Math.sin(B.rot), d = rotMulT(c, s, V.sub(C.pos, B.pos));
    const cx = Math.max(-B.hw, Math.min(B.hw, d[0])), cy = Math.max(-B.hh, Math.min(B.hh, d[1]));
    let dx = d[0] - cx, dy = d[1] - cy, dist = Math.hypot(dx, dy), nl, sep, pt;
    if (dist > 1e-9) { if (dist > C.r) return []; nl = [dx / dist, dy / dist]; sep = dist - C.r; pt = [cx, cy]; }
    else {                                    // centre inside the box: leave through the nearest face
      const px = B.hw - Math.abs(d[0]), py = B.hh - Math.abs(d[1]);
      if (px < py) { nl = [Math.sign(d[0]) || 1, 0]; sep = -px - C.r; pt = [Math.sign(d[0]) * B.hw, d[1]]; } else { nl = [0, Math.sign(d[1]) || 1]; sep = -py - C.r; pt = [d[0], Math.sign(d[1]) * B.hh]; }
    }
    const nw = rotMul(c, s, nl);              // from box towards circle
    const pos = V.add(B.pos, rotMul(c, s, pt));
    return [{ sep, n: swap ? [-nw[0], -nw[1]] : nw, pos, key: "cb" }];
  }
  function circleCircle(A, B) {
    const d = V.sub(B.pos, A.pos), dist = Math.hypot(d[0], d[1]), rr = A.r + B.r;
    if (dist > rr) return [];
    const n = dist > 1e-9 ? [d[0] / dist, d[1] / dist] : [0, -1];
    return [{ sep: dist - rr, n, pos: V.add(A.pos, V.mul(n, A.r)), key: "cc" }];
  }
  function collide(A, B) {
    if (A.kind === "b" && B.kind === "b") return boxBox(A, B);
    if (A.kind === "c" && B.kind === "c") return circleCircle(A, B);
    return A.kind === "c" ? circleBox(A, B, true) : circleBox(B, A, false);
  }

  class World {
    constructor(o) { o = o || {}; this.g = o.g == null ? 10 : o.g; this.bodies = []; this.arb = new Map(); this.iter = o.iter || 12; this.t = 0; this.onContact = null; this.nextId = 1; }
    add(b) { b.id = this.nextId++; this.bodies.push(b); return b; }
    remove(b) { b.dead = true; this.bodies = this.bodies.filter((x) => x !== b); for (const k of [...this.arb.keys()]) { const a = this.arb.get(k); if (a.A === b || a.B === b) this.arb.delete(k); } }
    step(dt) {
      if (!(dt > 1e-5)) return;
      const bs = this.bodies;
      for (const b of bs) {                                       // forces
        if (b.invMass === 0) continue;
        b.vel[1] += this.g * dt;
        const k = Math.max(0, 1 - b.lin * dt); b.vel[0] *= k; b.vel[1] *= k; b.w *= Math.max(0, 1 - b.ang * dt);
      }
      const seen = new Set();
      for (let i = 0; i < bs.length; i++) {                       // broadphase + narrowphase
        const A = bs[i], ra = A.radiusBound();
        for (let j = i + 1; j < bs.length; j++) {
          const B = bs[j]; if (A.invMass === 0 && B.invMass === 0) continue;
          const rb = B.radiusBound(); if (Math.abs(A.pos[0] - B.pos[0]) > ra + rb || Math.abs(A.pos[1] - B.pos[1]) > ra + rb) continue;
          const cs = collide(A, B), key = A.id < B.id ? A.id + ":" + B.id : B.id + ":" + A.id;
          if (!cs.length) { this.arb.delete(key); continue; }
          let arb = this.arb.get(key);
          if (!arb) { arb = { A, B, c: [], fric: Math.sqrt(A.friction * B.friction), rest: Math.max(A.rest, B.rest), impulse: 0 }; this.arb.set(key, arb); }
          const old = arb.c; arb.c = cs.map((n) => { const o = old.find((x) => x.key === n.key); n.Pn = o ? o.Pn : 0; n.Pt = o ? o.Pt : 0; n.Pnb = 0; return n; });
          arb.impulse = 0; seen.add(key);
        }
      }
      for (const k of [...this.arb.keys()]) if (!seen.has(k)) this.arb.delete(k);
      const inv = 1 / dt;
      for (const a of this.arb.values()) {                        // pre-step + warm start
        const { A, B } = a;
        for (const c of a.c) {
          const r1 = V.sub(c.pos, A.pos), r2 = V.sub(c.pos, B.pos), n = c.n, t = [n[1], -n[0]];
          const rn1 = V.dot(r1, n), rn2 = V.dot(r2, n), rt1 = V.dot(r1, t), rt2 = V.dot(r2, t);
          c.r1 = r1; c.r2 = r2; c.t = t;
          c.mN = 1 / (A.invMass + B.invMass + A.invI * (V.dot(r1, r1) - rn1 * rn1) + B.invI * (V.dot(r2, r2) - rn2 * rn2));
          c.mT = 1 / (A.invMass + B.invMass + A.invI * (V.dot(r1, r1) - rt1 * rt1) + B.invI * (V.dot(r2, r2) - rt2 * rt2));
          c.bias = -0.2 * inv * Math.min(0, c.sep + 0.01);
          const dv = V.sub(V.add(B.vel, [-B.w * r2[1], B.w * r2[0]]), V.add(A.vel, [-A.w * r1[1], A.w * r1[0]]));
          c.vn0 = V.dot(dv, n);
          if (a.rest > 0 && c.vn0 < -1.5) c.bounce = -a.rest * c.vn0; else c.bounce = 0;
          const P = [c.Pn * n[0] + c.Pt * t[0], c.Pn * n[1] + c.Pt * t[1]];
          A.vel[0] -= A.invMass * P[0]; A.vel[1] -= A.invMass * P[1]; A.w -= A.invI * V.cross(r1, P);
          B.vel[0] += B.invMass * P[0]; B.vel[1] += B.invMass * P[1]; B.w += B.invI * V.cross(r2, P);
        }
      }
      for (let it = 0; it < this.iter; it++) {
        for (const a of this.arb.values()) {
          const { A, B } = a;
          for (const c of a.c) {
            const n = c.n, r1 = c.r1, r2 = c.r2;
            let dv = V.sub(V.add(B.vel, [-B.w * r2[1], B.w * r2[0]]), V.add(A.vel, [-A.w * r1[1], A.w * r1[0]]));
            const vn = V.dot(dv, n);
            let dPn = c.mN * (-vn + Math.max(c.bias, c.bounce));
            const p0 = c.Pn; c.Pn = Math.max(p0 + dPn, 0); dPn = c.Pn - p0;
            let P = V.mul(n, dPn);
            A.vel[0] -= A.invMass * P[0]; A.vel[1] -= A.invMass * P[1]; A.w -= A.invI * V.cross(r1, P);
            B.vel[0] += B.invMass * P[0]; B.vel[1] += B.invMass * P[1]; B.w += B.invI * V.cross(r2, P);
            dv = V.sub(V.add(B.vel, [-B.w * r2[1], B.w * r2[0]]), V.add(A.vel, [-A.w * r1[1], A.w * r1[0]]));
            const vt = V.dot(dv, c.t); let dPt = c.mT * (-vt); const mx = a.fric * c.Pn, o = c.Pt;
            c.Pt = Math.max(-mx, Math.min(mx, o + dPt)); dPt = c.Pt - o;
            P = V.mul(c.t, dPt);
            A.vel[0] -= A.invMass * P[0]; A.vel[1] -= A.invMass * P[1]; A.w -= A.invI * V.cross(r1, P);
            B.vel[0] += B.invMass * P[0]; B.vel[1] += B.invMass * P[1]; B.w += B.invI * V.cross(r2, P);
          }
        }
      }
      for (const a of this.arb.values()) { a.impulse = a.c.reduce((s, c) => s + c.Pn, 0); a.speed = Math.max(...a.c.map((c) => -c.vn0), 0); }
      for (const b of bs) {                                       // integrate + settle
        if (b.invMass === 0) continue;
        b.pos[0] += b.vel[0] * dt; b.pos[1] += b.vel[1] * dt; b.rot += b.w * dt;
        const sp = Math.hypot(b.vel[0], b.vel[1]) + Math.abs(b.w) * 0.3;
        if (sp < 0.07) { b.idle += dt; if (b.idle > 0.35) { b.vel[0] = b.vel[1] = 0; b.w = 0; } } else b.idle = 0;
      }
      this.t += dt;
      if (this.onContact) for (const a of this.arb.values()) if (a.impulse > 0) this.onContact(a);
    }
  }
  const api = { World, Body, V };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.P2 = api;
})(typeof window !== "undefined" ? window : globalThis);
