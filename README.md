# starlight-expedition

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/dikadavidsatu/starlight-expedition/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/dikadavidsatu/starlight-expedition/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Starlight Expedition** is a 2D space exploration game: pilot a survey ship across a seeded star map, scan eight uncharted worlds, tractor in their resource nodes, and mind the two things that make every route a decision — fuel and the 12-sol mission clock. Chart the quota, hold 120 credits of value, and dock home at Port Meridian to complete the expedition. The far worlds pay best, scanning a world can triangulate a hidden anomaly, and stations sell upgrades (long-range scanner, auxiliary tank, efficient thrusters) to ships that can afford them.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. No build step, no network requests: `game/` is plain static files.

## Controls

| Key / mouse | Action |
| --- | --- |
| W / ↑ | Thrust (burns fuel, ship drifts) |
| S / ↓ | Retro-brake |
| A / D or ← / → | Steer |
| Click a world | Target it and fly there (nav waypoint) |
| Click empty space | Set a nav waypoint |
| E | Scan a nearby world, or dock at a nearby station |
| Space (hold) | Tractor beam on a nearby resource node |
| H | Call a rescue drone when out of fuel (30 cr) |
| 1 / 2 / 3 | Buy upgrades while docked |
| P / Esc | Pause |
| M | Mute |

## Screenshots

`?shot=start|play|scan|end&seed=N` stages a scene from a real playthrough (the autopilot in `game/src/shots.js` flies the same rules a player does); `?seed=N` alone fixes the star map for a repeatable game.

---

<sub>Entered on [make.fun](https://make.fun/?ref=vyqgkf3p&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
