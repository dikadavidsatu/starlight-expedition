// The expedition's rules: the mission clock, scanning, harvesting, docking,
// the station shop, rescue, and how an expedition ends. No drawing and no
// browser in here: step() advances one fixed step and returns what happened
// as bit flags, so the caller can react (sounds, announcements) without the
// rules knowing about screens.

import {
  CHART_QUOTA,
  HARVEST,
  MISSION_SOLS,
  RESCUE,
  RESOURCE_VALUE,
  SCAN,
  SECONDS_PER_SOL,
  STATION,
  UPGRADES,
  VALUE_QUOTA,
} from './config.js';
import { chartedCount, visibleBodies } from './system.js';

export const EVENT_SCANNED = 1;
export const EVENT_ANOMALY = 2;
export const EVENT_HARVESTED = 4;
export const EVENT_DOCKED = 8;
export const EVENT_SOLD = 16;
export const EVENT_BOUGHT = 32;
export const EVENT_RESCUED = 64;
export const EVENT_COMPLETE = 128;
export const EVENT_FAILED = 256;
export const EVENT_FUEL_LOW = 512;
export const EVENT_SCAN_START = 1024;

export function cargoValue(cargo) {
  return cargo.ore * RESOURCE_VALUE.ore
    + cargo.he3 * RESOURCE_VALUE.he3
    + cargo.crystal * RESOURCE_VALUE.crystal
    + cargo.data * RESOURCE_VALUE.data;
}

export function totalValue(ship) {
  return ship.credits + cargoValue(ship.cargo);
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The nearest body the ship can scan right now, or null. */
export function nearestScannable(ship, system) {
  const range = SCAN.range * (ship.upgrades.scanner ? 1.6 : 1);
  let best = null;
  let bestDistance = Infinity;
  for (const body of visibleBodies(system)) {
    if (body.isStation || body.scanned) continue;
    const d = distance(ship.x, ship.y, body.x, body.y) - body.radius;
    if (d < range && d < bestDistance) {
      best = body;
      bestDistance = d;
    }
  }
  return best;
}

/** The nearest unharvested node whose planet is charted, in tractor range. */
export function nearestNode(ship, system) {
  let best = null;
  let bestDistance = Infinity;
  for (const node of system.nodes) {
    if (node.harvested) continue;
    const planet = system.planets.find((p) => p.id === node.planetId);
    if (!planet || !planet.scanned) continue;
    const d = distance(ship.x, ship.y, node.x, node.y);
    if (d < HARVEST.range && d < bestDistance) {
      best = node;
      bestDistance = d;
    }
  }
  return best;
}

/** The nearest station the ship can dock with, or null. */
export function nearestStation(ship, system) {
  let best = null;
  let bestDistance = Infinity;
  for (const station of [system.home, ...system.outposts]) {
    const d = distance(ship.x, ship.y, station.x, station.y) - station.radius;
    if (d < STATION.dockRange && d < bestDistance) {
      best = station;
      bestDistance = d;
    }
  }
  return best;
}

export function createExpedition(system, ship) {
  const state = {
    elapsed: 0,
    timeLeft: MISSION_SOLS * SECONDS_PER_SOL,
    scanTarget: null,
    scanProgress: 0,
    harvestTarget: null,
    dockedAt: null,
    rescueTimer: 0,
    rescueCalled: false,
    log: [],
    outcome: null,
    failReason: '',
    fuelWarned: false,
    score: 0,
  };

  function sol() {
    return Math.min(MISSION_SOLS, 1 + Math.floor(state.elapsed / SECONDS_PER_SOL));
  }

  function addLog(text) {
    state.log.push({ sol: sol(), text });
    if (state.log.length > 8) state.log.shift();
  }

  function finishScan() {
    const body = state.scanTarget;
    body.scanned = true;
    state.scanTarget = null;
    state.scanProgress = 0;
    const found = Object.entries(body.resources)
      .filter(([, amount]) => amount > 0)
      .map(([kind, amount]) => `${amount} ${kind === 'he3' ? 'He-3' : kind}`)
      .join(', ');
    addLog(`Charted ${body.name} (${body.kind}) — ${found || 'no resources'}.`);
    let events = EVENT_SCANNED;
    if (body.pointsAtAnomaly) {
      const hidden = system.anomalies.find((a) => !a.revealed);
      if (hidden) {
        hidden.revealed = true;
        addLog(`Uncharted signal triangulated — ${hidden.name} marked on the map.`);
        events |= EVENT_ANOMALY;
      }
    }
    return events;
  }

  /**
   * One fixed step. `drive` carries the frame's one-shot actions: scanDock
   * (E pressed), rescue (H pressed), shopChoice (1, 2 or 3 pressed), and
   * whether the tractor key is held. Returns EVENT_* flags.
   */
  function step(dt, ship, drive) {
    if (state.outcome) return 0;
    let events = 0;
    state.elapsed += dt;
    state.timeLeft -= dt;

    if (state.timeLeft <= 0) {
      state.outcome = 'failed';
      state.failReason = 'The mission window closed with the expedition unfinished.';
      addLog('Mission window closed.');
      return EVENT_FAILED;
    }

    // Rescue: a drifting ship calls a drone home, for a price.
    if (state.rescueTimer > 0) {
      state.rescueTimer -= dt;
      if (state.rescueTimer <= 0) {
        ship.fuel = Math.min(ship.tank, ship.fuel + RESCUE.fuel);
        state.rescueCalled = false;
        addLog(`Rescue drone delivered ${RESCUE.fuel} fuel.`);
        events |= EVENT_RESCUED;
      }
      return events;
    }
    if (drive.rescue && ship.fuel <= 0 && !state.rescueCalled) {
      if (ship.credits >= RESCUE.cost) {
        ship.credits -= RESCUE.cost;
        state.rescueTimer = RESCUE.seconds;
        state.rescueCalled = true;
        addLog(`Rescue drone dispatched (${RESCUE.cost} cr, ${RESCUE.seconds}s out).`);
      } else {
        state.outcome = 'failed';
        state.failReason = 'Adrift without fuel and without the credits to call a rescue drone.';
        return EVENT_FAILED;
      }
    }

    // A docked ship trades, refuels and shops; it does not fly.
    if (state.dockedAt) {
      if (drive.scanDock) {
        state.dockedAt = null;
        addLog('Undocked.');
      } else if (drive.shopChoice >= 1 && drive.shopChoice <= 3) {
        const upgrade = UPGRADES[drive.shopChoice - 1];
        if (ship.upgrades[upgrade.id]) {
          addLog(`${upgrade.name} already installed.`);
        } else if (ship.credits < upgrade.cost) {
          addLog(`Cannot afford ${upgrade.name} (${upgrade.cost} cr).`);
        } else {
          ship.credits -= upgrade.cost;
          ship.upgrades[upgrade.id] = true;
          if (upgrade.id === 'tank') ship.tank += 50;
          addLog(`Installed ${upgrade.name} (${upgrade.cost} cr).`);
          events |= EVENT_BOUGHT;
        }
      }
      return events;
    }

    // Docking: E beside a station sells the cargo, refuels what credits
    // allow, and opens the shop.
    if (drive.scanDock) {
      const station = nearestStation(ship, system);
      if (station) {
        state.dockedAt = station;
        ship.vx = 0;
        ship.vy = 0;
        ship.waypoint = null;
        const value = cargoValue(ship.cargo);
        if (value > 0) {
          ship.credits += value;
          ship.cargo = { ore: 0, he3: 0, crystal: 0, data: 0 };
          addLog(`Sold cargo for ${value} cr at ${station.name}.`);
          events |= EVENT_SOLD;
        }
        const wanted = Math.ceil(ship.tank - ship.fuel);
        const affordable = Math.min(wanted, Math.floor(ship.credits / STATION.fuelPrice));
        if (affordable > 0) {
          const cost = Math.round(affordable * STATION.fuelPrice * 100) / 100;
          ship.credits = Math.round((ship.credits - cost) * 100) / 100;
          ship.fuel = Math.round(Math.min(ship.tank, ship.fuel + affordable) * 10) / 10;
          addLog(`Refuelled ${affordable} units (${cost} cr).`);
        }
        addLog(`Docked at ${station.name}.`);
        events |= EVENT_DOCKED;
        if (station.isHome && chartedCount(system) >= CHART_QUOTA && totalValue(ship) >= VALUE_QUOTA) {
          state.outcome = 'complete';
          const solsLeft = Math.max(0, Math.ceil(state.timeLeft / SECONDS_PER_SOL));
          state.score = chartedCount(system) * 100 + Math.round(totalValue(ship)) + Math.round(ship.fuel) + solsLeft * 15;
          addLog(`Expedition complete — score ${state.score}.`);
          return events | EVENT_COMPLETE;
        }
        return events;
      }
    }

    // Scanning: E starts a scan of the nearest unscanned body in range; it
    // channels while the ship stays in range and pauses outside it.
    if (drive.scanDock && !state.scanTarget) {
      const body = nearestScannable(ship, system);
      if (body) {
        state.scanTarget = body;
        state.scanProgress = 0;
        events |= EVENT_SCAN_START;
      }
    }
    if (state.scanTarget) {
      const range = SCAN.range * (ship.upgrades.scanner ? 1.6 : 1);
      const d = distance(ship.x, ship.y, state.scanTarget.x, state.scanTarget.y) - state.scanTarget.radius;
      if (d < range) {
        state.scanProgress += dt / SCAN.seconds;
        if (state.scanProgress >= 1) events |= finishScan();
      } else {
        state.scanProgress = Math.max(0, state.scanProgress - dt * 0.2);
      }
    }

    // Harvesting: hold the tractor key beside a node of a charted world.
    const node = nearestNode(ship, system);
    state.harvestTarget = drive.tractor && node ? node : null;
    if (state.harvestTarget) {
      const pulled = Math.min(HARVEST.rate * dt, state.harvestTarget.remaining);
      state.harvestTarget.remaining -= pulled;
      ship.cargo[state.harvestTarget.kind] += pulled;
      if (state.harvestTarget.remaining <= 0) {
        state.harvestTarget.harvested = true;
        addLog(`Node depleted: +${state.harvestTarget.amount} ${state.harvestTarget.kind === 'he3' ? 'He-3' : state.harvestTarget.kind}.`);
        events |= EVENT_HARVESTED;
      }
    }

    if (ship.fuel < 15 && !state.fuelWarned) {
      state.fuelWarned = true;
      addLog('Fuel low — dock at a station or call rescue (H).');
      events |= EVENT_FUEL_LOW;
    } else if (ship.fuel > 25) {
      state.fuelWarned = false;
    }

    return events;
  }

  function reset() {
    state.elapsed = 0;
    state.timeLeft = MISSION_SOLS * SECONDS_PER_SOL;
    state.scanTarget = null;
    state.scanProgress = 0;
    state.harvestTarget = null;
    state.dockedAt = null;
    state.rescueTimer = 0;
    state.rescueCalled = false;
    state.log = [];
    state.outcome = null;
    state.failReason = '';
    state.fuelWarned = false;
    state.score = 0;
  }

  addLog('Expedition launched from Port Meridian.');
  addLog('Quota: chart 8 worlds, hold 120 cr, dock home.');
  return { state, step, reset, sol, addLog, charted: () => chartedCount(system) };
}
