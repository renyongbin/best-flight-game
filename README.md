# Sky Courier

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/renyongbin/best-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/renyongbin/best-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A 3D chase-view flight game: fly a single-prop mail plane over Heron Island, run
the rings, beat the clock, and bring her home on runway 27.

Built for the make.fun “Make the best flight game” bounty ($500 in USDC):
https://make.fun/bounty/best-flight-game-20261126-0057

## Play

Serve the game and open it in a desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no accounts. All files live under `game/`.

## Controls

- **W/S** or **↑/↓** — pitch
- **A/D** or **←/→** — bank and turn
- **Shift/Ctrl** — throttle up/down
- **B** — airbrake
- **Mouse drag** — steer
- **Enter** — start · **P** — pause · **R** — restart · **M** — mute

## Missions

1. **Ring Run** — fly through 6 rings over the island.
2. **Coastal Dash** — 5 gates against a 150-second clock.
3. **Home Runway** — land on runway 27, scored on gentleness, speed,
   centreline and level wings.

Fuel burns with throttle (empty tanks mean gliding), hard landings add damage,
and below stall speed the wing sinks. Terrain and sea hits crash the plane.

## Tech

- Three.js r160, vendored locally at `game/vendor/three.min.js`.
- Sound is synthesised with WebAudio — no audio files.
- `main.ts` copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` with the vendored make.fun library.

## License

MIT — see `LICENSE`.
