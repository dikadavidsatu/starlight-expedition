// The game itself, with no DOM in it: createGame builds one expedition from
// a seed, stepGame advances it one fixed step from a plain drive object.
// The live loop (main.js) builds the drive from keyboard and mouse; the
// screenshot stager (shots.js) builds it from an autopilot. Same rules, both.

import { STEP, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createStarfield } from './starfield.js';
import { createSystem } from './system.js';
import { createShip, stepShip } from './ship.js';
import { createExpedition, nearestNode, nearestScannable, nearestStation } from './expedition.js';

export function createGame(seed) {
  const random = createRandom(seed);
  const starfield = createStarfield(random);
  const system = createSystem(random);
  const ship = createShip(system.home.x + 140, system.home.y);
  const expedition = createExpedition(system, ship);
  return {
    seed,
    starfield,
    system,
    ship,
    expedition,
    time: 0,
    camera: { x: 0, y: 0 },
    targetBody: null,
    nearStation: null,
    nearScannable: null,
    nearNode: null,
  };
}

/**
 * One fixed step. `drive` is { turn, thrust, brake, tractor, scanDock,
 * rescue, shopChoice }. Manual steering cancels a nav waypoint. Returns the
 * expedition's EVENT_* flags for this step.
 */
export function stepGame(game, drive, dt = STEP) {
  game.time += dt;
  const ship = game.ship;
  if (drive.turn !== 0 || drive.thrust) ship.waypoint = null;
  if (!game.expedition.state.dockedAt) stepShip(ship, drive, dt);
  // Keep the ship inside the surveyed region.
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.max(0, ship.vx); }
  if (ship.x > WORLD.width - 40) { ship.x = WORLD.width - 40; ship.vx = Math.min(0, ship.vx); }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.max(0, ship.vy); }
  if (ship.y > WORLD.height - 40) { ship.y = WORLD.height - 40; ship.vy = Math.min(0, ship.vy); }
  const events = game.expedition.step(dt, ship, drive);
  game.nearStation = nearestStation(ship, game.system);
  game.nearScannable = nearestScannable(ship, game.system);
  game.nearNode = nearestNode(ship, game.system);
  return events;
}
