// The CPU skip: reads the house, then picks a draw, a guard or a take-out.
// Shot choice follows real curling logic — protect shot rock, remove the
// opponent's counting stone, otherwise draw to the button — with human
// execution error so no two ends play the same.

import { HACK, HOUSE, CENTER_Y } from './config.js';
import { speedToStopAt, clamp } from './physics.js';

export const distToButton = (s) => Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);

export function countingStones(stones) {
  const inHouse = stones
    .filter((s) => s.inPlay && distToButton(s) <= HOUSE.r + 17)
    .sort((a, b) => distToButton(a) - distToButton(b));
  if (inHouse.length === 0) return { team: null, stones: [] };
  const team = inHouse[0].team;
  const stonesCounting = [];
  for (const s of inHouse) {
    if (s.team !== team) break;
    stonesCounting.push(s);
  }
  return { team, stones: stonesCounting };
}

function aimAt(target, extraSpeed, rng, errorScale) {
  const dx = target.x - HACK.x;
  const dy = target.y - HACK.y;
  const distance = Math.hypot(dx, dy);
  const spin = rng() < 0.5 ? -0.55 : 0.55;
  // Aim a little wide of the target to allow for the curl bringing it back.
  const curlAllowance = spin * 58;
  const angle = Math.atan2(dy - curlAllowance, dx) + gauss(rng) * 0.0035 * errorScale;
  const speed = (speedToStopAt(distance) + extraSpeed) * (1 + gauss(rng) * 0.018 * errorScale);
  return { angle, speed, spin };
}

function gauss(rng) {
  // Box–Muller, roughly -2..2.
  const u = Math.max(rng(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()) * 0.5;
}

// state: { stones, thrownByTeam, hammer, end } — returns a delivery plan.
export function chooseAiShot(state, rng = Math.random) {
  const mine = state.stones.filter((s) => s.inPlay && s.team === 'cpu');
  const theirs = state.stones.filter((s) => s.inPlay && s.team === 'you');
  const counting = countingStones(state.stones);
  const stonesLeft = 6 - (state.thrownByTeam.cpu || 0);
  const lastStone = stonesLeft === 1;
  // The CPU gets a touch sharper in the last end.
  const errorScale = state.end >= 4 ? 0.8 : 1.05;

  const theirBest = theirs
    .filter((s) => distToButton(s) <= HOUSE.r + 17)
    .sort((a, b) => distToButton(a) - distToButton(b))[0];
  const myBest = mine
    .filter((s) => distToButton(s) <= HOUSE.r + 17)
    .sort((a, b) => distToButton(a) - distToButton(b))[0];

  // 1. They are counting and we can see their stone: take it out.
  if (theirBest && counting.team === 'you' && (lastStone || rng() < 0.72)) {
    const plan = aimAt(theirBest, 118, rng, errorScale);
    return { ...plan, label: 'CPU calls the take-out', sweep: false };
  }
  // 2. We are counting with a stone to spare: guard it.
  if (myBest && counting.team === 'cpu' && !lastStone && rng() < 0.62) {
    const guardSpot = { x: 812 + rng() * 30, y: myBest.y + (rng() - 0.5) * 26 };
    const plan = aimAt(guardSpot, 0, rng, errorScale);
    return { ...plan, label: 'CPU puts up a guard', sweep: true };
  }
  // 3. Otherwise draw toward the button, favouring the open side.
  const side = myBest && myBest.y < CENTER_Y ? 1 : -1;
  const drawSpot = {
    x: HOUSE.x + (rng() - 0.5) * 36,
    y: CENTER_Y + side * (8 + rng() * 30) * (rng() < 0.6 ? 1 : -1),
  };
  const plan = aimAt(drawSpot, 0, rng, errorScale);
  return {
    ...plan,
    label: lastStone && state.hammer === 'cpu' ? 'CPU with the hammer…' : 'CPU draws to the house',
    sweep: rng() < 0.7,
  };
}

export const clampAim = (angle) => clamp(angle, -0.13, 0.13);
