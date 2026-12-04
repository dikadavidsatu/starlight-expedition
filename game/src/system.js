// The star map: one home station, two outpost stations, eight planets worth
// reaching, three hidden anomalies, and the resource nodes that orbit the
// charted worlds. Generation is seeded, so the same seed always deals the
// same map; nothing here draws or listens to input.

import { WORLD } from './config.js';
import { int, pick, range } from './random.js';

const PLANET_KINDS = [
  { kind: 'Verdant World', color: '#4da96b', atmosphere: '#7be495', radius: [52, 66] },
  { kind: 'Crimson Desert', color: '#c96a3f', atmosphere: '#ffb454', radius: [46, 58] },
  { kind: 'Ice Giant', color: '#8ec8e8', atmosphere: '#cfe6ff', radius: [58, 72] },
  { kind: 'Molten World', color: '#e8533f', atmosphere: '#ff9d5c', radius: [44, 56] },
  { kind: 'Ocean World', color: '#3f7fc9', atmosphere: '#7fd4ff', radius: [50, 62] },
  { kind: 'Barren Rock', color: '#9a938a', atmosphere: '#c9c2b8', radius: [38, 50] },
  { kind: 'Gas Giant', color: '#d8b06a', atmosphere: '#f2d49b', radius: [64, 78], ring: true },
  { kind: 'Crystal World', color: '#9b7fd4', atmosphere: '#c9aef2', radius: [46, 58] },
];

const PLANET_NAMES = ['Thalassa', 'Veyra', 'Korrath', 'Ilys', 'Noverre', 'Sable', 'Ostran', 'Pyralis'];

const ANOMALIES = [
  { name: 'The Silent Choir', text: 'a derelict choir-ship humming one held note' },
  { name: 'Echo Vault', text: 'a vault that answers every scan with your own signal' },
  { name: 'Wreck of the IDS Halcyon', text: 'a surveyor lost a century ago, holds intact' },
];

const NODE_KINDS = ['ore', 'he3', 'crystal'];

function farEnough(x, y, placed, minDistance) {
  for (const other of placed) {
    const dx = other.x - x;
    const dy = other.y - y;
    if (dx * dx + dy * dy < minDistance * minDistance) return false;
  }
  return true;
}

function scatter(random, placed, minDistance, margin) {
  for (let tries = 0; tries < 200; tries += 1) {
    const x = range(random, margin, WORLD.width - margin);
    const y = range(random, margin, WORLD.height - margin);
    if (farEnough(x, y, placed, minDistance)) return { x, y };
  }
  return { x: range(random, margin, WORLD.width - margin), y: range(random, margin, WORLD.height - margin) };
}

/**
 * Build the map for one expedition. Bodies carry what a scan reveals; nodes
 * carry what a tractor can pull in; anomalies start hidden and are revealed
 * by scanning the worlds that point at them.
 */
export function createSystem(random) {
  const placed = [];
  const home = { id: 'home', name: 'Port Meridian', kind: 'Home Station', x: 620, y: 1800, radius: 34, isStation: true, isHome: true };
  placed.push(home);

  const outposts = [];
  for (const name of ['Waystation Kestrel', 'Relay Halcyon']) {
    const spot = scatter(random, placed, 900, 500);
    const station = { id: `station-${outposts.length}`, name, kind: 'Outpost Station', x: spot.x, y: spot.y, radius: 30, isStation: true, isHome: false };
    placed.push(station);
    outposts.push(station);
  }

  const planets = [];
  for (let index = 0; index < PLANET_KINDS.length; index += 1) {
    const def = PLANET_KINDS[index];
    const spot = scatter(random, placed, 620, 420);
    const rich = index >= 4; // The far half of the map pays better for going further.
    const planet = {
      id: `planet-${index}`,
      name: PLANET_NAMES[index],
      kind: def.kind,
      x: spot.x,
      y: spot.y,
      radius: range(random, def.radius[0], def.radius[1]),
      color: def.color,
      atmosphere: def.atmosphere,
      ring: Boolean(def.ring),
      scanned: false,
      pointsAtAnomaly: index === 2 || index === 5 || index === 7,
      resources: {
        ore: int(random, rich ? 14 : 8, rich ? 26 : 16),
        he3: int(random, rich ? 6 : 2, rich ? 14 : 8),
        crystal: int(random, rich ? 3 : 0, rich ? 9 : 4),
        data: int(random, 4, 10),
      },
    };
    placed.push(planet);
    planets.push(planet);
  }

  const anomalies = [];
  for (let index = 0; index < ANOMALIES.length; index += 1) {
    const spot = scatter(random, placed, 700, 420);
    anomalies.push({
      id: `anomaly-${index}`,
      name: ANOMALIES[index].name,
      kind: 'Anomaly',
      hint: ANOMALIES[index].text,
      x: spot.x,
      y: spot.y,
      radius: 26,
      revealed: false,
      scanned: false,
      resources: { ore: 0, he3: 0, crystal: int(random, 6, 12), data: int(random, 18, 30) },
    });
    placed.push(anomalies[index]);
  }

  // Resource nodes drift near the planets that hold them: harvestable once the
  // world is charted, so a scan changes where you fly next.
  const nodes = [];
  for (const planet of planets) {
    const count = int(random, 2, 3);
    for (let index = 0; index < count; index += 1) {
      const angle = random() * Math.PI * 2;
      const distance = planet.radius + range(random, 90, 190);
      nodes.push({
        id: `node-${nodes.length}`,
        planetId: planet.id,
        kind: pick(random, NODE_KINDS),
        x: planet.x + Math.cos(angle) * distance,
        y: planet.y + Math.sin(angle) * distance,
        amount: int(random, 8, 18),
        remaining: 0,
        harvested: false,
      });
      nodes[nodes.length - 1].remaining = nodes[nodes.length - 1].amount;
    }
  }

  return { home, outposts, planets, anomalies, nodes };
}

/** Every body a ship can fly to, stations included. */
export function allBodies(system) {
  return [system.home, ...system.outposts, ...system.planets, ...system.anomalies];
}

/** Bodies the minimap and the scanner may show: hidden anomalies stay off it. */
export function visibleBodies(system) {
  return [system.home, ...system.outposts, ...system.planets, ...system.anomalies.filter((a) => a.revealed)];
}

/** How many chartable bodies (planets + anomalies) have been scanned. */
export function chartedCount(system) {
  let count = 0;
  for (const planet of system.planets) if (planet.scanned) count += 1;
  for (const anomaly of system.anomalies) if (anomaly.scanned) count += 1;
  return count;
}
