// Stone physics: sliding friction, rotation curl, sweeping and collisions.
// Pure functions with no DOM access, so the same code drives the game,
// the aim preview and the AI's shot planning.

import { PHYS, SHEET, STONE_R, BACK_X } from './config.js';

let nextId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0, // -1 (curls up) .. 1 (curls down)
    angle: Math.random() * Math.PI * 2, // handle rotation, visual only
    inPlay: true,
    thrown: false, // the stone currently being delivered
    hitSomething: false,
  };
}

export const speedOf = (s) => Math.hypot(s.vx, s.vy);
export const isMoving = (s) => s.inPlay && speedOf(s) > PHYS.stopSpeed;
export const anyMoving = (stones) => stones.some(isMoving);

// Advance every stone by dt seconds. `sweepingId` is the stone being swept
// (or null). Returns collision events [{a, b, impact}] for sound and sparks.
export function stepStones(stones, dt, sweepingId = null) {
  const events = [];
  const sub = 4; // sub-step so fast take-outs cannot tunnel through stones
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const s of stones) {
      if (!s.inPlay) continue;
      const speed = speedOf(s);
      if (speed <= 0) continue;
      const swept = s.id === sweepingId;
      const friction = PHYS.friction * (swept ? PHYS.sweepFrictionFactor : 1);
      // Curl grows as the stone slows: the classic late break.
      const curlFactor = Math.min(2.3, Math.max(0.55, 190 / Math.max(speed, 55)));
      const curl =
        s.spin * PHYS.curlAccel * curlFactor * (swept ? PHYS.sweepCurlFactor : 1);
      const ux = s.vx / speed;
      const uy = s.vy / speed;
      // Lateral acceleration, perpendicular to travel.
      s.vx += -uy * curl * h;
      s.vy += ux * curl * h;
      const newSpeed = Math.max(0, speedOf(s) - friction * h);
      const now = speedOf(s) || 1;
      s.vx = (s.vx / now) * newSpeed;
      s.vy = (s.vy / now) * newSpeed;
      s.x += s.vx * h;
      s.y += s.vy * h;
      s.angle += s.spin * h * (0.6 + speed / 260);
      if (newSpeed <= PHYS.stopSpeed) {
        s.vx = 0;
        s.vy = 0;
      }
    }
    collide(stones, events);
    for (const s of stones) {
      if (!s.inPlay) continue;
      const outSide = s.y < SHEET.y + 6 || s.y > SHEET.y + SHEET.h - 6;
      const outBack = s.x - STONE_R > BACK_X;
      const outFront = s.x < SHEET.x + 4;
      if (outSide || outBack || outFront) {
        s.inPlay = false;
        s.vx = 0;
        s.vy = 0;
      }
    }
  }
  return events;
}

function collide(stones, events) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      if (!a.inPlay || !b.inPlay) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = STONE_R * 2;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      // Separate the overlap evenly.
      const push = (min - dist) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      // Equal masses: swap the normal components, scaled by restitution.
      const avn = a.vx * nx + a.vy * ny;
      const bvn = b.vx * nx + b.vy * ny;
      const impact = avn - bvn;
      if (impact <= 0) continue;
      const impulse = ((1 + PHYS.restitution) / 2) * impact;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      // A glancing hit passes a little rotation to the struck stone.
      const tangent = -ny * (a.vx - b.vx) + nx * (a.vy - b.vy);
      b.spin = clamp(b.spin + tangent / 900, -1, 1);
      a.hitSomething = true;
      b.hitSomething = true;
      events.push({ a, b, impact });
    }
  }
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Simulate a delivery on empty ice; used for the dotted aim preview and by
// the AI. Returns the path points and where the stone would stop.
export function simulatePath(angle, speed, spin, from) {
  const ghost = makeStone('you', from.x, from.y);
  ghost.vx = Math.cos(angle) * speed;
  ghost.vy = Math.sin(angle) * speed;
  ghost.spin = spin;
  const points = [{ x: ghost.x, y: ghost.y }];
  for (let t = 0; t < 14 && isMoving(ghost); t += 1 / 30) {
    stepStones([ghost], 1 / 30);
    if (points.length === 0 || Math.hypot(ghost.x - points[points.length - 1].x, ghost.y - points[points.length - 1].y) > 26) {
      points.push({ x: ghost.x, y: ghost.y });
    }
  }
  return { points, stop: { x: ghost.x, y: ghost.y } };
}

// Speed needed to stop after travelling `distance` px on unswept ice.
export const speedToStopAt = (distance) => Math.sqrt(2 * PHYS.friction * Math.max(distance, 0));
