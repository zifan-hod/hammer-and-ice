// Sheet geometry, teams and physics constants for Hammer & Ice.
// The sheet is drawn top-down: hack on the left, house on the right.

export const W = 1280;
export const H = 720;

export const SHEET = { x: 56, y: 132, w: 1168, h: 472 };
export const CENTER_Y = SHEET.y + SHEET.h / 2; // 368
export const HACK = { x: 168, y: CENTER_Y };
export const HOUSE = { x: 1024, y: CENTER_Y, r: 118 };
export const RINGS = [118, 80, 44, 17]; // 12ft, 8ft, 4ft, button
export const HOG_X = 706; // far hog line
export const TEE_X = HOUSE.x;
export const BACK_X = 1166; // back line
export const GUARD_FRONT_X = HOUSE.x - HOUSE.r; // front edge of the house

export const STONE_R = 17;
export const ENDS = 4;
export const STONES_PER_TEAM = 6;

export const TEAMS = {
  you: {
    id: 'you',
    name: 'YOU',
    handle: '#e23b3b',
    handleDark: '#9c1f1f',
    glow: 'rgba(226,59,59,0.55)',
  },
  cpu: {
    id: 'cpu',
    name: 'CPU',
    handle: '#f2b705',
    handleDark: '#a87c00',
    glow: 'rgba(242,183,5,0.55)',
  },
};

// Friction is a constant deceleration, so stopping distance is v^2 / (2a).
// A draw to the tee (856px from the hack) needs about 307 px/s.
export const PHYS = {
  friction: 55, // px/s^2 on unswept ice
  sweepFrictionFactor: 0.9, // sweeping polishes the ice ahead of the stone
  sweepCurlFactor: 0.3, // ... and holds the line straighter
  curlAccel: 13.5, // peak lateral acceleration from rotation, px/s^2
  restitution: 0.93, // stone-on-stone bounciness
  stopSpeed: 4, // below this a stone is at rest
  minSpeed: 150, // slowest release (power 0)
  maxSpeed: 500, // fastest release (power 100, heavy take-out weight)
};

export const speedForPower = (power) =>
  PHYS.minSpeed + (PHYS.maxSpeed - PHYS.minSpeed) * (power / 100);

export const powerForSpeed = (speed) =>
  Math.round(((speed - PHYS.minSpeed) / (PHYS.maxSpeed - PHYS.minSpeed)) * 100);

// Weight zones shown on the power meter, as power percentages.
export const WEIGHT_ZONES = [
  { label: 'GUARD', from: 27, to: 39, color: '#7fd4c1' },
  { label: 'DRAW', from: 39, to: 48, color: '#5aa9e6' },
  { label: 'TEE', from: 48, to: 54, color: '#9b8cf2' },
  { label: 'TAKE-OUT', from: 54, to: 100, color: '#f2762e' },
];

export const SHOT_TYPES = [
  { id: 'guard', label: '1 · GUARD', power: 34 },
  { id: 'draw', label: '2 · DRAW', power: 45 },
  { id: 'takeout', label: '3 · TAKE-OUT', power: 72 },
];
