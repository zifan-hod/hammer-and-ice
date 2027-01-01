# Hammer & Ice — Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/zifan-hod/hammer-and-ice/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/zifan-hod/hammer-and-ice/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

Entered in the make.fun bounty: https://make.fun/bounty/best-curling-game-20261228-2125

An original top-down curling game for the desktop browser, built for the
make.fun "Make the best curling game" bounty. Pure static files: no
library, no build step, no network request. Open `game/index.html` through
any static server, or run:

```
node serve.ts        # then open http://localhost:8080
```

## The match

- 4 ends, 6 stones per side per end, you (red) against the CPU (yellow).
- The team with the **hammer** throws last. Score an end and the hammer
  passes to the other team; blank the end and it stays.
- Only one team scores per end: every stone nearer the button than the
  opponent's best stone counts one point.
- Hog-line rule: a stone that stops short of the hog line without touching
  anything is removed.
- Free guard zone: among the first four stones of an end, a guard cannot
  be removed by the opponent — if it is, the guard is restored and the
  delivered stone is taken out instead.

## Controls (keyboard + mouse)

| Input | Action |
|---|---|
| Mouse move | Aim the delivery line |
| A / D or ← / →, mouse wheel | Set curl (rotation) left / right |
| 1 / 2 / 3 or buttons | Guard / Draw / Take-out weight preset |
| Hold mouse or SPACE, release | Charge the weight, throw on release |
| Hold SPACE (or mouse, or S) while sliding | Sweep: the stone travels farther and holds a straighter line |
| ↑ / ↓ or W / S | Fine aim |
| R | Restart the match |
| M | Sound on / off |

The dotted preview shows the predicted path and resting spot at the
preset weight; while charging it follows the power meter, whose zones are
labelled GUARD / DRAW / TEE / TAKE-OUT.

## Physics and AI

Stones slide with constant ice friction, curl sideways under rotation
(the break grows as the stone slows, like real ice), collide as equal
masses with restitution, and pass a little rotation on glancing hits.
Sweeping lowers friction and straightens the line, leaving a polished
brush trail. The CPU skip reads the house each turn: it takes out your
counting stone, guards its own shot rock, or draws to the button, with
human execution error that tightens in the last end.

Sound is synthesised with WebAudio (granite clacks, ice rumble, broom
swishes) — there are no audio files.

## Layout

```
main.ts                  hand-in program: copies game/ + screenshots/, writes dossier.json
serve.ts                 local static server for play-testing
vendor/makefun-game.ts   make.fun dossier library, copied byte-for-byte from the kit
game/index.html          page shell
game/style.css           page styling
game/src/config.js       sheet geometry, teams, physics constants, weight zones
game/src/physics.js      sliding, curl, sweeping, collisions, path simulation
game/src/ai.js           CPU shot selection and counting-stone logic
game/src/render.js       arena, sheet, house, stones, brush trail, HUD, overlays
game/src/audio.js        synthesised sound effects
game/src/game.js         match flow, input, staged screenshot scenes
screenshots/             4 JPEG renders (1-play.jpg is the cover)
shots.json               which staged scene each screenshot came from
```

Screenshot scenes are deterministic tableaus rendered by the game's own
code: `?shot=play`, `?shot=aim`, `?shot=end`, `?shot=title`.

## Hand-in check

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

writes `out/game/`, `out/screenshots/` and `out/dossier.json` using the
vendored library, under the scorer's caps.
