// Match flow and input: aim, charge, deliver, sweep, score the end.
// Four ends, six stones a side, hammer to the team that did not score.

import {
  W, H, HACK, HOUSE, HOG_X, GUARD_FRONT_X, ENDS, STONES_PER_TEAM,
  SHOT_TYPES, speedForPower,
} from './config.js';
import { makeStone, stepStones, anyMoving, speedOf, clamp } from './physics.js';
import { chooseAiShot, countingStones, distToButton, clampAim } from './ai.js';
import { drawScene, SHOT_BUTTONS, PLAY_BUTTON, NEXT_BUTTON } from './render.js';
import { SoundFX } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sfx = new SoundFX();

const state = {
  phase: 'title',
  end: 1,
  score: { you: 0, cpu: 0 },
  endScores: [],
  hammer: 'cpu',
  turn: 'you',
  stones: [],
  thrown: { you: 0, cpu: 0 },
  aimAngle: 0,
  aimOffset: 0,
  spin: 0.55,
  power: 0,
  suggestedPower: 45,
  shotType: 'draw',
  message: 'Welcome to the ice.',
  helpText: '',
  sweeping: false,
  activeStone: null,
  brushTrail: [],
  trackTrail: [],
  countingIds: [],
  lastEndResult: null,
  winnerHeadline: '',
  muted: false,
  time: 0,
  aiPlan: null,
  aiTimer: 0,
  chargeDir: 1,
  snapshot: null,
  frozen: false,
};

const other = (team) => (team === 'you' ? 'cpu' : 'you');
const totalThrown = () => state.thrown.you + state.thrown.cpu;

function startMatch() {
  state.end = 1;
  state.score = { you: 0, cpu: 0 };
  state.endScores = [];
  state.hammer = 'cpu';
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.thrown = { you: 0, cpu: 0 };
  state.brushTrail = [];
  state.trackTrail = [];
  state.countingIds = [];
  state.turn = other(state.hammer); // hammer throws last
  beginTurn();
}

function beginTurn() {
  state.activeStone = null;
  state.sweeping = false;
  state.snapshot = state.stones
    .filter((s) => s.inPlay)
    .map((s) => ({ id: s.id, team: s.team, x: s.x, y: s.y }));
  updateCounting();
  if (state.turn === 'you') {
    state.phase = 'aim';
    state.aimAngle = clampAim(state.aimOffset);
    applyShotType(state.shotType);
    state.message =
      totalThrown() === 0
        ? `End ${state.end} — you throw first. Aim with the mouse.`
        : 'Your stone. Mouse aims, hold to charge, release to throw.';
    state.helpText = 'A/D curl · 1/2/3 shot · hold SPACE to sweep';
  } else {
    state.phase = 'aiAim';
    state.aiTimer = 0;
    state.aiPlan = chooseAiShot({
      stones: state.stones,
      thrownByTeam: state.thrown,
      hammer: state.hammer,
      end: state.end,
    });
    state.aimAngle = state.aiPlan.angle;
    state.spin = state.aiPlan.spin;
    state.suggestedPower = clamp(Math.round(((state.aiPlan.speed - 150) / 350) * 100), 0, 100);
    state.message = state.aiPlan.label;
    state.helpText = 'Watch the line…';
  }
}

function applyShotType(id) {
  const shot = SHOT_TYPES.find((s) => s.id === id) || SHOT_TYPES[1];
  state.shotType = shot.id;
  state.suggestedPower = shot.power;
}

function deliver(team, angle, speed, spin) {
  const stone = makeStone(team, HACK.x, HACK.y);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.thrown = true;
  state.stones.push(stone);
  state.activeStone = stone;
  state.thrown[team]++;
  state.phase = 'slide';
  state.sweeping = false;
  sfx.ensure();
  sfx.release();
  state.message =
    team === 'you' ? 'Away it goes — hold SPACE to sweep!' : 'CPU stone away…';
  state.helpText = team === 'you' ? 'Sweeping: farther + straighter' : '';
}

function settleShot() {
  const stone = state.activeStone;
  state.sweeping = false;
  sfx.setSlide(0);
  sfx.setSweep(false);
  if (stone) {
    // Hog-line rule: a stone that stops short without touching anything
    // is removed from play.
    if (stone.inPlay && stone.x < HOG_X && !stone.hitSomething) {
      stone.inPlay = false;
      state.message = 'Hogged! It never crossed the hog line — stone removed.';
    }
    applyFreeGuardRule(stone);
    stone.thrown = false;
  }
  state.activeStone = null;
  updateCounting();
  if (totalThrown() >= STONES_PER_TEAM * 2) {
    scoreEnd();
    return;
  }
  state.turn = other(state.turn);
  beginTurn();
}

// Free guard zone: among the first four stones of the end, a guard cannot
// be removed by the opponent. If it is, the guard is restored and the
// delivered stone is taken out instead.
function applyFreeGuardRule(delivered) {
  if (totalThrown() > 4 || !state.snapshot) return;
  for (const snap of state.snapshot) {
    if (snap.team === delivered.team) continue;
    const wasGuard = snap.x > HOG_X && snap.x < GUARD_FRONT_X;
    if (!wasGuard) continue;
    const now = state.stones.find((s) => s.id === snap.id);
    const removed = !now || !now.inPlay;
    const knockedIn = now && now.inPlay && distToButton(now) <= HOUSE.r + 17;
    if (removed || knockedIn) {
      if (now) {
        now.x = snap.x;
        now.y = snap.y;
        now.vx = 0;
        now.vy = 0;
        now.inPlay = true;
      }
      delivered.inPlay = false;
      state.message = 'Free guard zone! The guard is restored, shooter removed.';
    }
  }
}

function updateCounting() {
  state.countingIds = countingStones(state.stones).stones.map((s) => s.id);
}

function scoreEnd() {
  const { team, stones } = countingStones(state.stones);
  const points = stones.length;
  const result = { end: state.end, you: 0, cpu: 0 };
  if (team) result[team] = points;
  state.endScores.push(result);
  state.score.you += result.you;
  state.score.cpu += result.cpu;
  const blank = !team;
  state.lastEndResult = {
    end: state.end,
    headline: blank
      ? 'BLANK END'
      : team === 'you'
        ? `YOU SCORE ${points}`
        : `CPU SCORES ${points}`,
    detail: blank
      ? 'No stone in the house. The hammer stays where it is.'
      : team === 'you'
        ? 'Your stones sit closest to the button. Hammer passes to CPU.'
        : 'CPU stones sit closest to the button. Hammer comes to you.',
  };
  if (!blank) state.hammer = other(team);
  state.phase = 'endSummary';
  state.message = state.lastEndResult.headline;
  state.helpText = 'Click or press Enter';
  sfx.score(team === 'you');
}

function finishMatch() {
  state.phase = 'matchEnd';
  state.winnerHeadline =
    state.score.you > state.score.cpu
      ? 'YOU WIN THE MATCH'
      : state.score.cpu > state.score.you
        ? 'CPU WINS THE MATCH'
        : 'A DRAW ON THE ICE';
  state.message = state.winnerHeadline;
  state.helpText = 'R or click to play again';
}

// ---- per-frame update ----------------------------------------------------

let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.033, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  if (!state.frozen) update(dt);
  drawScene(ctx, state);
  requestAnimationFrame(frame);
}

function update(dt) {
  state.time += dt;
  for (const p of state.brushTrail) p.a -= dt * 0.16;
  state.brushTrail = state.brushTrail.filter((p) => p.a > 0);
  for (const p of state.trackTrail) p.a -= dt * 0.05;
  state.trackTrail = state.trackTrail.filter((p) => p.a > 0);

  if (state.phase === 'charge') {
    state.power += state.chargeDir * dt * 52;
    if (state.power >= 100) {
      state.power = 100;
      state.chargeDir = -1;
    } else if (state.power <= 0) {
      state.power = 0;
      state.chargeDir = 1;
    }
  }

  if (state.phase === 'aiAim') {
    state.aiTimer += dt;
    if (state.aiTimer > 1.05) {
      const plan = state.aiPlan;
      deliver('cpu', plan.angle, plan.speed, plan.spin);
    }
  }

  if (state.phase === 'slide') {
    const active = state.activeStone;
    const wantSweep =
      active &&
      active.inPlay &&
      speedOf(active) > 30 &&
      ((state.turn === 'you' && input.sweepHeld) ||
        (state.turn === 'cpu' && state.aiPlan && state.aiPlan.sweep && active.x > 480));
    state.sweeping = Boolean(wantSweep);
    const events = stepStones(state.stones, dt, state.sweeping ? active.id : null);
    for (const e of events) sfx.clack(e.impact);
    if (active && active.inPlay) {
      state.trackTrail.push({ x: active.x, y: active.y, a: 0.7 });
      if (state.sweeping) {
        state.brushTrail.push({
          x: active.x + (active.vx / (speedOf(active) || 1)) * 30,
          y: active.y + (active.vy / (speedOf(active) || 1)) * 30,
          a: 1,
          rot: Math.atan2(active.vy, active.vx),
        });
      }
      sfx.setSlide(clamp(speedOf(active) / 420, 0, 1));
      sfx.setSweep(state.sweeping);
    }
    if (!anyMoving(state.stones)) settleShot();
  }
}

// ---- input ---------------------------------------------------------------

const input = { sweepHeld: false, mouseX: W / 2, mouseY: H / 2 };

function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((evt.clientX - rect.left) / rect.width) * W,
    y: ((evt.clientY - rect.top) / rect.height) * H,
  };
}

const inside = (p, b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

canvas.addEventListener('mousemove', (evt) => {
  const p = canvasPos(evt);
  input.mouseX = p.x;
  input.mouseY = p.y;
  if ((state.phase === 'aim' || state.phase === 'charge') && state.turn === 'you') {
    state.aimAngle = clampAim(Math.atan2(p.y - HACK.y, Math.max(p.x - HACK.x, 60)));
    state.aimOffset = state.aimAngle;
  }
});

canvas.addEventListener('mousedown', (evt) => {
  sfx.ensure();
  const p = canvasPos(evt);
  if (state.phase === 'title' && inside(p, PLAY_BUTTON)) return startMatch();
  if (state.phase === 'endSummary' && inside(p, NEXT_BUTTON)) return advanceAfterEnd();
  if (state.phase === 'matchEnd' && inside(p, NEXT_BUTTON)) return startMatch();
  if (state.turn === 'you' && (state.phase === 'aim' || state.phase === 'charge')) {
    const btn = SHOT_BUTTONS.find((b) => inside(p, b));
    if (btn) return applyShotType(btn.id);
  }
  if (state.phase === 'aim' && state.turn === 'you') {
    state.phase = 'charge';
    state.power = 0;
    state.chargeDir = 1;
  } else if (state.phase === 'slide' && state.turn === 'you') {
    input.sweepHeld = true;
  }
});

window.addEventListener('mouseup', () => {
  input.sweepHeld = false;
  if (state.phase === 'charge' && state.turn === 'you') {
    deliver('you', state.aimAngle, speedForPower(state.power), state.spin);
  }
});

canvas.addEventListener('wheel', (evt) => {
  evt.preventDefault();
  if (state.phase === 'aim' && state.turn === 'you') {
    state.spin = clamp(state.spin + Math.sign(evt.deltaY) * 0.12, -1, 1);
  }
}, { passive: false });

window.addEventListener('keydown', (evt) => {
  const key = evt.key.toLowerCase();
  if (key === 'm') {
    state.muted = sfx.toggleMute();
    return;
  }
  if (key === 'r' && state.phase !== 'title') return startMatch();
  if (state.phase === 'title' && (key === 'enter' || key === ' ')) {
    sfx.ensure();
    return startMatch();
  }
  if (state.phase === 'endSummary' && (key === 'enter' || key === ' ')) return advanceAfterEnd();
  if (state.phase === 'matchEnd' && (key === 'enter' || key === ' ')) return startMatch();
  if (state.turn !== 'you') return;
  if (key === '1') applyShotType('guard');
  if (key === '2') applyShotType('draw');
  if (key === '3') applyShotType('takeout');
  if (key === 'a' || key === 'arrowleft') state.spin = clamp(state.spin - 0.14, -1, 1);
  if (key === 'd' || key === 'arrowright') state.spin = clamp(state.spin + 0.14, -1, 1);
  if (key === 'arrowup' || key === 'w') {
    state.aimOffset = clampAim(state.aimOffset - 0.004);
    state.aimAngle = state.aimOffset;
  }
  if (key === 'arrowdown' || key === 's') {
    if (state.phase === 'slide') input.sweepHeld = true;
    else {
      state.aimOffset = clampAim(state.aimOffset + 0.004);
      state.aimAngle = state.aimOffset;
    }
  }
  if (key === ' ' && !evt.repeat) {
    evt.preventDefault();
    sfx.ensure();
    if (state.phase === 'aim') {
      state.phase = 'charge';
      state.power = 0;
      state.chargeDir = 1;
    } else if (state.phase === 'slide') {
      input.sweepHeld = true;
    }
  }
});

window.addEventListener('keyup', (evt) => {
  const key = evt.key.toLowerCase();
  if (key === ' ' || key === 's') input.sweepHeld = false;
  if (key === ' ' && state.phase === 'charge' && state.turn === 'you') {
    deliver('you', state.aimAngle, speedForPower(state.power), state.spin);
  }
});

function advanceAfterEnd() {
  if (state.end >= ENDS) return finishMatch();
  state.end++;
  startEnd();
}

// ---- staged scenes for screenshots (?shot=play|aim|end|title) ------------
// Deterministic tableaus rendered by the game's own code, so screenshots
// show real frames: sheet, house, both teams, brush trail, end/hammer/score.

function place(team, x, y, angle = 0.4) {
  const s = makeStone(team, x, y);
  s.angle = angle;
  state.stones.push(s);
  return s;
}

function stageBase() {
  state.end = 2;
  state.score = { you: 2, cpu: 1 };
  state.endScores = [{ end: 1, you: 2, cpu: 0 }];
  state.hammer = 'you';
  state.thrown = { you: 3, cpu: 3 };
  state.turn = 'you';
  state.time = 2.4;
}

function stageShot(name) {
  state.frozen = true;
  if (name === 'title') {
    stageBase();
    state.phase = 'title';
    place('cpu', 1006, 330, -0.6);
    place('you', 1052, 402, 0.9);
    place('cpu', 836, 318, 0.2);
    place('you', 968, 438, -1.1);
    state.message = 'Four ends. Six stones a side. Hammer last.';
    state.helpText = 'Mouse + keyboard';
    return;
  }
  if (name === 'aim') {
    stageBase();
    state.phase = 'charge';
    state.power = 46;
    state.spin = 0.55;
    state.aimAngle = -0.028;
    state.shotType = 'draw';
    state.suggestedPower = 45;
    place('cpu', 1038, 316, -0.5);
    place('you', 1074, 424, 0.8);
    place('cpu', 824, 330, 0.1);
    place('you', 962, 446, -0.9);
    updateCounting();
    state.message = 'Your stone — draw weight, curling in from the left.';
    state.helpText = 'Release to throw · A/D curl';
    return;
  }
  if (name === 'end') {
    stageBase();
    state.phase = 'endSummary';
    state.score = { you: 4, cpu: 1 };
    state.endScores = [
      { end: 1, you: 2, cpu: 0 },
      { end: 2, you: 2, cpu: 0 },
    ];
    state.thrown = { you: 6, cpu: 6 };
    state.hammer = 'cpu';
    place('you', 1018, 360, 0.5);
    place('you', 1058, 398, -0.4);
    place('cpu', 972, 420, 0.9);
    place('cpu', 1096, 322, -1.2);
    place('you', 838, 306, 0.3);
    place('cpu', 902, 470, 1.4);
    updateCounting();
    state.lastEndResult = {
      end: 2,
      headline: 'YOU SCORE 2',
      detail: 'Your stones sit closest to the button. Hammer passes to CPU.',
    };
    state.message = 'YOU SCORE 2';
    state.helpText = 'Click or press Enter';
    return;
  }
  // play: mid-delivery, sweeping hard, brush trail on the ice.
  stageBase();
  state.phase = 'slide';
  state.thrown = { you: 4, cpu: 3 };
  place('cpu', 1010, 338, -0.6);
  place('you', 1062, 408, 0.7);
  place('cpu', 828, 322, 0.15);
  place('you', 966, 448, -1.0);
  place('cpu', 1102, 300, 1.2);
  const active = place('you', 884, 392, 0.9);
  active.vx = 205;
  active.vy = 14;
  active.spin = 0.55;
  active.thrown = true;
  state.activeStone = active;
  state.sweeping = true;
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    state.brushTrail.push({
      x: 884 + 30 - t * 330,
      y: 392 + 2 - Math.sin(t * 2.4) * 16 - t * 26,
      a: 1 - t * 0.75,
      rot: 0.05,
    });
    state.trackTrail.push({ x: 884 - t * 420, y: 392 - t * 34, a: 0.7 - t * 0.4 });
  }
  updateCounting();
  state.message = 'Sweeping it home — farther and straighter!';
  state.helpText = 'Hold SPACE to sweep';
}

// Small handle for automated play-testing in a headless browser.
window.HammerIce = { state, startMatch, deliver, advanceAfterEnd };

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);
else {
  state.message = 'Four ends. Six stones a side. Hammer last.';
  state.helpText = 'Mouse + keyboard · M sound';
}
requestAnimationFrame(frame);
