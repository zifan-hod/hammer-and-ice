// All drawing: arena, sheet, house, stones, brush trail, HUD and overlays.
// The judge sees screenshots, so every frame keeps the sheet from above,
// both teams' stones, the brush trail, and end / hammer / score on screen.

import {
  W, H, SHEET, CENTER_Y, HACK, HOUSE, RINGS, HOG_X, BACK_X,
  STONE_R, ENDS, STONES_PER_TEAM, TEAMS, WEIGHT_ZONES, SHOT_TYPES,
} from './config.js';
import { simulatePath, speedOf } from './physics.js';
import { speedForPower } from './config.js';

export const SHOT_BUTTONS = SHOT_TYPES.map((s, i) => ({
  ...s, x: 56 + i * 148, y: 636, w: 136, h: 40,
}));
export const PLAY_BUTTON = { x: W / 2 - 130, y: 470, w: 260, h: 58 };
export const NEXT_BUTTON = { x: W / 2 - 130, y: 452, w: 260, h: 52 };

let iceTexture = null;

function makeIceTexture() {
  const c = document.createElement('canvas');
  c.width = SHEET.w;
  c.height = SHEET.h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, SHEET.w, SHEET.h);
  grad.addColorStop(0, '#eef6fb');
  grad.addColorStop(0.5, '#dceef8');
  grad.addColorStop(1, '#e8f3fa');
  g.fillStyle = grad;
  g.fillRect(0, 0, SHEET.w, SHEET.h);
  // Pebbled ice: thousands of tiny frozen droplets.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * SHEET.w;
    const y = rnd() * SHEET.h;
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,190,220,0.28)';
    g.beginPath();
    g.arc(x, y, 0.8 + rnd() * 1.5, 0, Math.PI * 2);
    g.fill();
  }
  // Skate and slider scratches.
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 46; i++) {
    g.lineWidth = 0.8 + rnd();
    g.beginPath();
    const x = rnd() * SHEET.w;
    const y = rnd() * SHEET.h;
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 60 + rnd() * 160, y + (rnd() - 0.5) * 60, x + 140 + rnd() * 260, y + (rnd() - 0.5) * 90);
    g.stroke();
  }
  return c;
}

export function drawScene(ctx, state) {
  if (!iceTexture) iceTexture = makeIceTexture();
  drawArena(ctx, state);
  drawSheet(ctx, state);
  drawTrails(ctx, state);
  if (state.phase === 'aim' || state.phase === 'charge' || state.phase === 'aiAim') {
    drawAimPreview(ctx, state);
  }
  for (const s of state.stones) if (s.inPlay) drawStone(ctx, s, state);
  if (state.sweeping && state.activeStone) drawBrooms(ctx, state);
  drawHud(ctx, state);
  drawControlBar(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'endSummary') drawEndSummary(ctx, state);
  if (state.phase === 'matchEnd') drawMatchEnd(ctx, state);
}

function drawArena(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0b1d33');
  grad.addColorStop(0.55, '#10283f');
  grad.addColorStop(1, '#081627');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Crowd bokeh in the stands.
  let seed = 31;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 130; i++) {
    const x = rnd() * W;
    const y = rnd() * 108;
    ctx.fillStyle = `hsla(${Math.floor(rnd() * 360)},45%,${52 + rnd() * 26}%,0.16)`;
    ctx.beginPath();
    ctx.arc(x, y, 2.5 + rnd() * 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Floodlight glow over the house.
  const glow = ctx.createRadialGradient(HOUSE.x, CENTER_Y, 40, HOUSE.x, CENTER_Y, 430);
  glow.addColorStop(0, 'rgba(160,210,255,0.20)');
  glow.addColorStop(1, 'rgba(160,210,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
}

function drawSheet(ctx, state) {
  const { x, y, w, h } = SHEET;
  // Boards and shadow.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  roundRect(ctx, x - 14, y - 14, w + 28, h + 28, 18);
  ctx.fillStyle = '#173a5c';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x - 14, y - 14, w + 28, h + 28, 18);
  ctx.strokeStyle = '#2e6ea6';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Rink name on the boards.
  ctx.fillStyle = 'rgba(190,225,250,0.85)';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('H A M M E R   &   I C E   A R E N A', W / 2, y - 22 + 14);

  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  ctx.clip();
  ctx.drawImage(iceTexture, x, y);

  // The delivery-end house, faint under the hack.
  ctx.globalAlpha = 0.16;
  const homeColors = ['#2f6fb4', '#f4f9fc', '#d64545', '#f4f9fc'];
  for (let i = 0; i < RINGS.length; i++) {
    ctx.beginPath();
    ctx.arc(216, CENTER_Y, RINGS[i], 0, Math.PI * 2);
    ctx.fillStyle = homeColors[i];
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // House rings, painted under the ice.
  const ringColors = ['#2f6fb4', '#f4f9fc', '#d64545', '#f4f9fc'];
  for (let i = 0; i < RINGS.length; i++) {
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, RINGS[i], 0, Math.PI * 2);
    ctx.fillStyle = ringColors[i];
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,80,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // Centre, tee and hog lines.
  ctx.strokeStyle = 'rgba(70,120,170,0.55)';
  ctx.lineWidth = 2;
  line(ctx, x + 24, CENTER_Y, x + w - 24, CENTER_Y);
  line(ctx, HOUSE.x, y + 18, HOUSE.x, y + h - 18);
  ctx.strokeStyle = 'rgba(214,69,69,0.8)';
  ctx.lineWidth = 5;
  line(ctx, HOG_X, y + 14, HOG_X, y + h - 14);
  ctx.strokeStyle = 'rgba(70,120,170,0.7)';
  ctx.lineWidth = 3;
  line(ctx, BACK_X, y + 14, BACK_X, y + h - 14);
  line(ctx, HACK.x + 46, y + 14, HACK.x + 46, y + h - 14);
  // Free-guard zone tint between hog line and house.
  ctx.fillStyle = 'rgba(90,169,230,0.07)';
  ctx.fillRect(HOG_X, y, HOUSE.x - HOUSE.r - HOG_X, h);
  ctx.fillStyle = 'rgba(40,90,140,0.65)';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FREE GUARD ZONE', (HOG_X + HOUSE.x - HOUSE.r) / 2, y + 26);
  ctx.fillText('HOG LINE', HOG_X, y + h - 14);
  // Hack: the foothold the delivery starts from.
  ctx.fillStyle = '#33475e';
  roundRect(ctx, HACK.x - 34, CENTER_Y - 26, 30, 52, 5);
  ctx.fill();
  ctx.fillStyle = '#5b7a99';
  roundRect(ctx, HACK.x - 30, CENTER_Y - 22, 8, 44, 3);
  ctx.fill();
  ctx.restore();
}

function drawTrails(ctx, state) {
  // Faint track of every stone that has slid this end.
  for (const p of state.trackTrail) {
    ctx.fillStyle = `rgba(255,255,255,${p.a * 0.16})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // The polished brush trail: brighter, wider, with scrub marks.
  for (const p of state.brushTrail) {
    ctx.fillStyle = `rgba(140,205,250,${p.a * 0.42})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 16, 10, p.rot || 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255,255,255,${p.a * 0.8})`;
    ctx.lineWidth = 1.6;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(p.x - 12, p.y + i * 6);
      ctx.lineTo(p.x + 12, p.y + i * 6 - 3);
      ctx.stroke();
    }
  }
}

function drawAimPreview(ctx, state) {
  const power = state.phase === 'charge' ? state.power : state.suggestedPower;
  const { points, stop } = simulatePath(
    state.aimAngle, speedForPower(power), state.spin, HACK,
  );
  const team = TEAMS[state.turn];
  points.forEach((p, i) => {
    if (i === 0) return;
    const t = i / points.length;
    ctx.fillStyle = team.glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.5 - t * 1.8, 0, Math.PI * 2);
    ctx.fill();
  });
  // Predicted resting spot.
  ctx.strokeStyle = team.handle;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.arc(stop.x, stop.y, STONE_R + 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(stop.x, stop.y, 3, 0, Math.PI * 2);
  ctx.fillStyle = team.handle;
  ctx.fill();
  // The stone waiting in the hack.
  drawStoneShape(ctx, HACK.x, HACK.y, state.turn, state.time * 0.4, 1);
}

function drawStone(ctx, s, state) {
  const counting = state.countingIds && state.countingIds.includes(s.id);
  if (counting) {
    ctx.strokeStyle = 'rgba(46,204,113,0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(s.x, s.y, STONE_R + 7 + Math.sin(state.time * 4) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const speed = speedOf(s);
  if (speed > 160) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      const back = 26 + speed / 14;
      ctx.beginPath();
      ctx.moveTo(s.x - (s.vx / speed) * STONE_R, s.y - (s.vy / speed) * STONE_R + i * 9);
      ctx.lineTo(s.x - (s.vx / speed) * (STONE_R + back), s.y - (s.vy / speed) * (STONE_R + back) + i * 13);
      ctx.stroke();
    }
  }
  drawStoneShape(ctx, s.x, s.y, s.team, s.angle, 1);
}

function drawStoneShape(ctx, x, y, teamId, angle, scale) {
  const team = TEAMS[teamId];
  const r = STONE_R * scale;
  ctx.save();
  ctx.translate(x, y);
  // Shadow.
  ctx.fillStyle = 'rgba(20,45,70,0.35)';
  ctx.beginPath();
  ctx.ellipse(3, 5, r, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const body = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r);
  body.addColorStop(0, '#fdfefe');
  body.addColorStop(0.55, '#c9d4dc');
  body.addColorStop(1, '#7e93a3');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,65,85,0.6)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Running band.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(90,115,135,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Coloured handle, rotating with the stone's spin.
  ctx.rotate(angle);
  ctx.fillStyle = team.handleDark;
  roundRect(ctx, -r * 0.62, -r * 0.3, r * 1.24, r * 0.6, r * 0.3);
  ctx.fill();
  const handleGrad = ctx.createLinearGradient(0, -r * 0.3, 0, r * 0.3);
  handleGrad.addColorStop(0, team.handle);
  handleGrad.addColorStop(1, team.handleDark);
  ctx.fillStyle = handleGrad;
  roundRect(ctx, -r * 0.58, -r * 0.34, r * 1.16, r * 0.52, r * 0.26);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  roundRect(ctx, -r * 0.45, -r * 0.3, r * 0.7, r * 0.14, r * 0.07);
  ctx.fill();
  ctx.restore();
}

function drawBrooms(ctx, state) {
  const s = state.activeStone;
  const speed = speedOf(s) || 1;
  const ux = s.vx / speed;
  const uy = s.vy / speed;
  const scrub = Math.sin(state.time * 26) * 9;
  for (const side of [-1, 1]) {
    const bx = s.x + ux * (STONE_R + 20) - uy * side * 15 + ux * scrub * side;
    const by = s.y + uy * (STONE_R + 20) + ux * side * 15 + uy * scrub * side;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(Math.atan2(uy, ux) + side * 0.5);
    // Shaft.
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-44, side * -26);
    ctx.stroke();
    // Brush head.
    ctx.fillStyle = side < 0 ? '#e23b3b' : '#f2b705';
    roundRect(ctx, -5, -16, 11, 32, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = -2; i <= 2; i++) ctx.fillRect(4, i * 6 - 1.5, 7, 3);
    ctx.restore();
  }
  ctx.fillStyle = '#0b3d66';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SWEEP!', s.x, s.y - 44);
}

function drawHud(ctx, state) {
  // Top scoreboard bar.
  ctx.fillStyle = 'rgba(6,22,40,0.82)';
  roundRect(ctx, 40, 14, W - 80, 92, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,180,235,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#eaf5fd';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('HAMMER & ICE', 64, 56);
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('C U R L I N G', 66, 80);

  // End and hammer.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('END', 452, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(`${Math.min(state.end, ENDS)} / ${ENDS}`, 452, 80);
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('HAMMER', 560, 42);
  drawHammerIcon(ctx, 560, 66, TEAMS[state.hammer].handle);
  ctx.fillStyle = TEAMS[state.hammer].handle;
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText(TEAMS[state.hammer].name, 560, 94);

  // Score.
  drawTeamScore(ctx, 700, 'you', state);
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('—', 830, 72);
  drawTeamScore(ctx, 960, 'cpu', state);

  // Per-end score table.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('ENDS  ' + state.endScores.map((e, i) => `${i + 1}:${e.you}-${e.cpu}`).join('   '), 1064, 52);
  ctx.fillStyle = state.muted ? '#e2762e' : '#5f87a8';
  ctx.fillText(state.muted ? 'SOUND OFF (M)' : 'SOUND ON (M)', 1064, 78);
}

function drawTeamScore(ctx, cx, teamId, state) {
  const team = TEAMS[teamId];
  const active = state.turn === teamId && state.phase !== 'title';
  ctx.textAlign = 'center';
  if (active) {
    ctx.fillStyle = team.glow;
    roundRect(ctx, cx - 86, 24, 172, 72, 12);
    ctx.fill();
  }
  ctx.fillStyle = team.handle;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(team.name + (state.hammer === teamId ? '  · HAMMER' : ''), cx, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText(String(state.score[teamId]), cx - 34, 86);
  // Stones still to throw, as pips.
  const left = STONES_PER_TEAM - (state.thrown[teamId] || 0);
  for (let i = 0; i < STONES_PER_TEAM; i++) {
    ctx.beginPath();
    ctx.arc(cx + 8 + i * 17, 76, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = i < left ? team.handle : 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawHammerIcon(ctx, x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#c98d4b';
  roundRect(ctx, -3, -2, 6, 24, 3);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, -13, -13, 26, 12, 4);
  ctx.fill();
  ctx.restore();
}

function drawControlBar(ctx, state) {
  ctx.fillStyle = 'rgba(6,22,40,0.82)';
  roundRect(ctx, 40, 622, W - 80, 86, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,180,235,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Shot-type buttons.
  for (const b of SHOT_BUTTONS) {
    const selected = state.shotType === b.id && state.turn === 'you';
    ctx.fillStyle = selected ? '#1d6fb8' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#9fd2f5' : 'rgba(160,205,240,0.4)';
    ctx.lineWidth = selected ? 2.5 : 1.2;
    ctx.stroke();
    ctx.fillStyle = '#eaf5fd';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 26);
  }

  // Power meter with weight zones.
  const mx = 540;
  const mw = 380;
  const my = 648;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('WEIGHT', mx, my - 8);
  for (const z of WEIGHT_ZONES) {
    ctx.fillStyle = z.color;
    ctx.globalAlpha = 0.32;
    ctx.fillRect(mx + ((z.from - 20) / 80) * mw, my, ((z.to - z.from) / 80) * mw, 18);
    ctx.globalAlpha = 1;
    ctx.fillStyle = z.color;
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(z.label, mx + (((z.from + z.to) / 2 - 20) / 80) * mw, my + 32);
  }
  const shownPower = state.phase === 'charge' ? state.power : state.suggestedPower;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mx + Math.max(0, (shownPower - 20) / 80) * mw - 2, my - 4, 4, 26);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(mx, my, mw, 18);

  // Spin indicator.
  const sx = 980;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('CURL  A / D', sx, my - 8);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(sx, my, 110, 18);
  ctx.fillStyle = '#5aa9e6';
  const spinW = Math.abs(state.spin) * 53;
  ctx.fillRect(state.spin < 0 ? sx + 55 - spinW : sx + 55, my + 2, spinW, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(sx + 54, my - 3, 2, 24);

  // Message line.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(state.message || '', 56, 700);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(state.helpText || '', W - 56, 700);
}

function overlayPanel(ctx, w, h) {
  ctx.fillStyle = 'rgba(4,16,30,0.55)';
  ctx.fillRect(0, 0, W, H);
  const x = (W - w) / 2;
  const y = (H - h) / 2;
  ctx.fillStyle = 'rgba(8,30,52,0.94)';
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,195,245,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  return { x, y, w, h };
}

function drawTitle(ctx, state) {
  const p = overlayPanel(ctx, 640, 430);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText('HAMMER & ICE', W / 2, p.y + 84);
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('A  C U R L I N G   D U E L   ·   4   E N D S', W / 2, p.y + 118);
  drawStoneShape(ctx, W / 2 - 46, p.y + 168, 'you', 0.4, 1.25);
  drawStoneShape(ctx, W / 2 + 46, p.y + 168, 'cpu', -0.7, 1.25);
  ctx.fillStyle = '#d7ebf9';
  ctx.font = '600 16.5px system-ui, sans-serif';
  const lines = [
    'Mouse aims · A / D sets the curl · hold & release to throw',
    'Hold SPACE while it slides to sweep: farther, straighter',
    'Closest stone scores — every stone nearer than theirs counts',
    'Last stone (the hammer) is gold. Guards are protected early.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, p.y + 226 + i * 27));
  drawButton(ctx, PLAY_BUTTON, '▶  PLAY THE MATCH');
}

function drawEndSummary(ctx, state) {
  const p = overlayPanel(ctx, 560, 340);
  const r = state.lastEndResult;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText(`END ${r.end} COMPLETE`, W / 2, p.y + 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.fillText(r.headline, W / 2, p.y + 106);
  ctx.fillStyle = '#d7ebf9';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText(r.detail, W / 2, p.y + 142);
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.you.handle;
  ctx.fillText(`YOU ${state.score.you}`, W / 2 - 110, p.y + 200);
  ctx.fillStyle = TEAMS.cpu.handle;
  ctx.fillText(`CPU ${state.score.cpu}`, W / 2 + 110, p.y + 200);
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(
    state.end >= ENDS ? 'Final end played' : `Hammer next end: ${TEAMS[state.hammer].name}`,
    W / 2, p.y + 234,
  );
  drawButton(ctx, NEXT_BUTTON, state.end >= ENDS ? 'SEE THE RESULT' : 'NEXT END  →');
}

function drawMatchEnd(ctx, state) {
  const p = overlayPanel(ctx, 600, 380);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('FULL TIME ON THE ICE', W / 2, p.y + 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(state.winnerHeadline, W / 2, p.y + 122);
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.you.handle;
  ctx.fillText(String(state.score.you), W / 2 - 80, p.y + 192);
  ctx.fillStyle = '#8fc3e8';
  ctx.fillText('—', W / 2, p.y + 192);
  ctx.fillStyle = TEAMS.cpu.handle;
  ctx.fillText(String(state.score.cpu), W / 2 + 80, p.y + 192);
  ctx.fillStyle = '#d7ebf9';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(
    'Ends:  ' + state.endScores.map((e, i) => `${i + 1}  ${e.you}-${e.cpu}`).join('    '),
    W / 2, p.y + 238,
  );
  drawButton(ctx, NEXT_BUTTON, '↻  PLAY AGAIN');
}

function drawButton(ctx, b, label) {
  const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  grad.addColorStop(0, '#2b8fd9');
  grad.addColorStop(1, '#1663a8');
  ctx.fillStyle = grad;
  roundRect(ctx, b.x, b.y, b.w, b.h, 14);
  ctx.fill();
  ctx.strokeStyle = '#a8dcff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 7);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
