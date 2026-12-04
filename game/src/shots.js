// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the
// real rules forward from a fresh game for a fixed stretch, steered by a
// simple autopilot (fly to the nearest uncharted world, scan it, tractor in
// its nodes, refuel when the tank runs low, dock home when the quota is
// met), so the frame is what a real expedition looks like and the same seed
// always gives the same frame.

import { CHART_QUOTA, HARVEST, SCAN, STEP, VALUE_QUOTA } from './config.js';
import { stepGame } from './game.js';
import { chartedCount, visibleBodies } from './system.js';
import { nearestStation, totalValue } from './expedition.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const IDLE = { turn: 0, thrust: false, brake: false, tractor: false, scanDock: false, rescue: false, shopChoice: 0 };

function angleDifference(target, current) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** Steer the ship toward a point: turn to face it, thrust when lined up, brake when close and fast. */
function steerToward(ship, tx, ty) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const distance = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const diff = angleDifference(Math.atan2(dy, dx), ship.angle);
  const drive = { ...IDLE };
  drive.turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
  drive.thrust = Math.abs(diff) < 0.7 && distance > 70;
  if (distance < 280 && speed > 200) {
    drive.thrust = false;
    drive.brake = true;
  }
  return drive;
}

/** Hold still: brake off any drift, thrust nothing. */
function holdStill(ship) {
  const drive = { ...IDLE };
  if (Math.hypot(ship.vx, ship.vy) > 70) drive.brake = true;
  return drive;
}

/** The nearest station of any kind, for a refuel stop. */
function nearestStationAny(game) {
  let best = game.system.home;
  let bestDistance = Infinity;
  for (const station of [game.system.home, ...game.system.outposts]) {
    const d = Math.hypot(game.ship.x - station.x, game.ship.y - station.y);
    if (d < bestDistance) {
      best = station;
      bestDistance = d;
    }
  }
  return best;
}

/** The nearest world still waiting to be charted. */
function nearestUnscanned(game) {
  let best = null;
  let bestDistance = Infinity;
  for (const body of visibleBodies(game.system)) {
    if (body.isStation || body.scanned) continue;
    const d = Math.hypot(game.ship.x - body.x, game.ship.y - body.y);
    if (d < bestDistance) {
      best = body;
      bestDistance = d;
    }
  }
  return best;
}

/** The nearest unharvested node of a charted world, close enough to bother with. */
function nearestHarvestableNode(game) {
  let best = null;
  let bestDistance = Infinity;
  for (const node of game.system.nodes) {
    if (node.harvested) continue;
    const planet = game.system.planets.find((p) => p.id === node.planetId);
    if (!planet || !planet.scanned) continue;
    const d = Math.hypot(game.ship.x - node.x, game.ship.y - node.y);
    if (d < 500 && d < bestDistance) {
      best = node;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * One autopilot: it plays the expedition the way a careful player would —
 * scan, harvest, refuel, and come home when the quota is met. It keeps only
 * the node it is currently working; everything else it reads from the game.
 */
function createPilot() {
  let nodeTarget = null;
  const bought = new Set();

  function drive(game) {
    const ship = game.ship;
    const expedition = game.expedition.state;

    if (expedition.dockedAt) {
      // Shop while docked: one affordable upgrade a step, then undock.
      const upgrades = [
        { id: 'scanner', choice: 1, cost: 60 },
        { id: 'tank', choice: 2, cost: 80 },
        { id: 'engine', choice: 3, cost: 50 },
      ];
      const next = upgrades.find((u) => !ship.upgrades[u.id] && !bought.has(u.id) && ship.credits >= u.cost);
      if (next) {
        bought.add(next.id);
        return { ...IDLE, shopChoice: next.choice };
      }
      bought.clear();
      nodeTarget = null;
      return { ...IDLE, scanDock: true };
    }

    if (ship.fuel <= 0 && ship.credits >= 30) return { ...IDLE, rescue: true };

    if (ship.fuel < 28) {
      const station = nearestStationAny(game);
      if (game.nearStation === station) return { ...IDLE, scanDock: true };
      return steerToward(ship, station.x, station.y);
    }

    if (chartedCount(game.system) >= CHART_QUOTA && totalValue(ship) >= VALUE_QUOTA) {
      if (game.nearStation === game.system.home) return { ...IDLE, scanDock: true };
      return steerToward(ship, game.system.home.x, game.system.home.y);
    }

    if (expedition.scanTarget) return holdStill(ship);

    if (!nodeTarget || nodeTarget.harvested) nodeTarget = nearestHarvestableNode(game);
    if (nodeTarget) {
      const d = Math.hypot(ship.x - nodeTarget.x, ship.y - nodeTarget.y);
      if (d < HARVEST.range - 10) {
        const drive = holdStill(ship);
        drive.tractor = true;
        return drive;
      }
      return steerToward(ship, nodeTarget.x, nodeTarget.y);
    }

    const body = nearestUnscanned(game);
    if (!body) {
      if (game.nearStation === game.system.home) return { ...IDLE, scanDock: true };
      return steerToward(ship, game.system.home.x, game.system.home.y);
    }
    const range = SCAN.range * (ship.upgrades.scanner ? 1.6 : 1);
    const distanceToEdge = Math.hypot(ship.x - body.x, ship.y - body.y) - body.radius;
    if (distanceToEdge < range) return { ...IDLE, scanDock: true };
    // Park at scan distance, facing the world, instead of flying into it.
    const dx = ship.x - body.x;
    const dy = ship.y - body.y;
    const length = Math.hypot(dx, dy) || 1;
    const standoff = body.radius + 130;
    return steerToward(ship, body.x + (dx / length) * standoff, body.y + (dy / length) * standoff);
  }

  return { drive };
}

/** Run the pilot until `done(game)` or `maxSeconds` of simulation have passed. */
function runPilot(game, done, maxSeconds) {
  const pilot = createPilot();
  const limit = Math.floor(maxSeconds / STEP);
  for (let index = 0; index < limit; index += 1) {
    stepGame(game, pilot.drive(game), STEP);
    if (done(game)) break;
  }
}

/**
 * Set `game` to the named scene (start, play, scan or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, game) {
  if (name === 'play') {
    runPilot(
      game,
      (g) => chartedCount(g.system) >= 3,
      150,
    );
    // If a scan is running, let it get visibly under way.
    runPilot(
      game,
      (g) => !g.expedition.state.scanTarget || g.expedition.state.scanProgress >= 0.4,
      12,
    );
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'scan') {
    runPilot(
      game,
      (g) => g.expedition.state.scanTarget && g.expedition.state.scanProgress >= 0.55,
      180,
    );
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    runPilot(game, (g) => Boolean(g.expedition.state.outcome), 1500);
    return { screen: SCREEN_OVER, best: game.expedition.state.score };
  }
  // start: the title over the live map, the ship waiting at Port Meridian.
  game.time = 3;
  return { screen: SCREEN_TITLE, best: 0 };
}
