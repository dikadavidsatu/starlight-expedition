// The survey ship: Newtonian drift with a thruster you can see. Thrust
// accelerates forward and burns fuel; turning is free; braking fires the
// retros. A nav waypoint steers the ship itself until you take the stick
// back. Exhaust particles are spawned here and drawn by the renderer.

import { SHIP } from './config.js';

export function createShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fuel: SHIP.tank,
    tank: SHIP.tank,
    credits: 40,
    cargo: { ore: 0, he3: 0, crystal: 0, data: 0 },
    upgrades: { scanner: false, tank: false, engine: false },
    waypoint: null,
    thrusting: false,
    braking: false,
    particles: [],
  };
}

function angleDifference(target, current) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * One fixed step. `drive` is the frame's input: turn (-1, 0, 1), thrust,
 * brake, and an optional waypoint. Returns nothing; the ship's fields are the
 * result. Fuel burn honours the efficient-thrusters upgrade.
 */
export function stepShip(ship, drive, dt) {
  const burn = ship.upgrades.engine ? 0.65 : 1;
  let turn = drive.turn;
  let thrust = drive.thrust;

  if (ship.waypoint && ship.fuel > 0) {
    const dx = ship.waypoint.x - ship.x;
    const dy = ship.waypoint.y - ship.y;
    const distance = Math.hypot(dx, dy);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (distance < 48) {
      ship.waypoint = null;
    } else {
      const wanted = Math.atan2(dy, dx);
      const diff = angleDifference(wanted, ship.angle);
      turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
      // Coast in when close or fast, so the ship settles on the waypoint.
      thrust = Math.abs(diff) < 0.7 && (distance > 220 || speed < 160);
      if (distance < 160 && speed > 200) thrust = false;
    }
  }

  if (turn !== 0) ship.angle += turn * SHIP.turnRate * dt;

  ship.thrusting = false;
  ship.braking = false;
  if (thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.accel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.accel * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.thrustFuel * burn * dt);
    ship.thrusting = true;
    spawnExhaust(ship);
  }
  if (drive.brake && ship.fuel > 0) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 1) {
      const factor = Math.max(0, 1 - (SHIP.brakeAccel * dt) / speed);
      ship.vx *= factor;
      ship.vy *= factor;
      ship.fuel = Math.max(0, ship.fuel - SHIP.brakeFuel * burn * dt);
      ship.braking = true;
    }
  }

  // Drift is capped so the ship never outruns its own camera.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  for (let index = ship.particles.length - 1; index >= 0; index -= 1) {
    const particle = ship.particles[index];
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    if (particle.life <= 0) ship.particles.splice(index, 1);
  }
}

function spawnExhaust(ship) {
  if (ship.particles.length > 90) return;
  const back = ship.angle + Math.PI;
  const spread = (Math.random() - 0.5) * 0.7;
  const speed = 130 + Math.random() * 90;
  ship.particles.push({
    x: ship.x + Math.cos(back) * 16,
    y: ship.y + Math.sin(back) * 16,
    vx: ship.vx * 0.4 + Math.cos(back + spread) * speed,
    vy: ship.vy * 0.4 + Math.sin(back + spread) * speed,
    life: 0.35 + Math.random() * 0.25,
    maxLife: 0.6,
  });
}
