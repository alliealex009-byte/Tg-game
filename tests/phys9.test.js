// Numeric checks for the shared physics core in webapp/arcade9.js (run: node tests/phys9.test.js)
const fs = require("fs"), assert = require("assert");
global.window = { HUB: { arc: { games: {}, mk: () => () => {} } } };
new Function("window", fs.readFileSync(__dirname + "/../webapp/arcade9.js", "utf8"))(window);
const PH = window.PH9;
// 1. equal-mass head-on elastic collision swaps velocities, conserves momentum and energy
let a = { x: 0, y: 0, vx: 100, vy: 0, r: 10, m: 1 }, b = { x: 19, y: 0, vx: -40, vy: 0, r: 10, m: 1 };
const p0 = a.vx + b.vx, e0 = a.vx ** 2 + b.vx ** 2;
assert(PH.circCirc(a, b, 1));
assert(Math.abs(a.vx + b.vx - p0) < 1e-9 && Math.abs(a.vx ** 2 + b.vx ** 2 - e0) < 1e-6, "momentum/energy");
assert(Math.hypot(b.x - a.x, b.y - a.y) >= 20 - 1e-9, "overlap resolved");
// 2. fixed peg: ball bounces back with restitution
let peg = { x: 0, y: 0, r: 5, vx: 0, vy: 0, fixed: 1 }, ball = { x: 0, y: 10, vx: 0, vy: -100, r: 7 };
PH.circCirc(peg, ball, 0.5); assert(Math.abs(ball.vy - 50) < 1e-6 && ball.y >= 12 - 1e-9, "peg bounce " + ball.vy);
// 3. segment: wall reflects, no tunnelling in a normal frame, ball ends outside the wall
let w = { x: 5, y: 50, vx: 0, vy: 300, r: 8 }; PH.circSeg(w, 0, 56, 100, 56, 0.8); assert(w.vy < 0 && w.y <= 48 + 1e-9, "wall");
// 4. moving flipper imparts velocity (surface velocity)
let f = { x: 50, y: 49, vx: 0, vy: 0, r: 8 }; PH.circSeg(f, 0, 50, 100, 50, 0.3, [0, -400]); assert(f.vy < -300, "flipper kick " + f.vy);
// 5. box clamp
let c = { x: -5, y: 700, vx: -10, vy: 20, r: 5 }; PH.box(c, 0, 0, 100, 100, 0.5); assert(c.x === 5 && c.y === 95 && c.vx === 5 && c.vy === -10);
// 6. stress: 12 balls in a closed box for 20 s of sim keep finite, bounded, inside the box
const bs = []; for (let i = 0; i < 12; i++) bs.push({ x: 20 + (i % 4) * 22, y: 20 + (i >> 2) * 22, vx: Math.cos(i) * 400, vy: Math.sin(i * 2) * 400, r: 10, m: 1 });
for (let s = 0; s < 20 * 240; s++) { for (const q of bs) { q.x += q.vx / 240; q.y += q.vy / 240; PH.box(q, 0, 0, 300, 300, 0.95); } for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) PH.circCirc(bs[i], bs[j], 0.95); }
for (const q of bs) assert(Number.isFinite(q.x + q.y + q.vx + q.vy) && q.x >= 0 && q.x <= 300 && q.y >= 0 && q.y <= 300, "stress");
console.log("phys9: all checks passed");
