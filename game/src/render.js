// Every pixel of Starlight Expedition: the star map, the ship, the HUD and
// the screens. The renderer only reads the game and paints it; it never
// changes a rule. The camera follows the ship over the star map, and the
// 1280x720 logical view is scaled to the window by the canvas element.

import { CHART_QUOTA, FONT, PALETTE, RESOURCE_LABEL, SCAN, STATION, UPGRADES, VALUE_QUOTA, VIEW, WORLD } from './config.js';
import { drawStarfield } from './starfield.js';
import { cargoValue, totalValue } from './expedition.js';
import { visibleBodies } from './system.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const MINIMAP = { x: VIEW.width - 248, y: 56, width: 228, height: 158 };
const NODE_COLORS = { ore: '#c9a06a', he3: '#7fd4ff', crystal: '#c9aef2' };

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function cameraFor(ship) {
    return {
      x: Math.max(VIEW.width / 2, Math.min(WORLD.width - VIEW.width / 2, ship.x)) - VIEW.width / 2,
      y: Math.max(VIEW.height / 2, Math.min(WORLD.height - VIEW.height / 2, ship.y)) - VIEW.height / 2,
    };
  }

  function panel(x, y, width, height) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 8);
    ctx.fill();
    ctx.stroke();
  }

  function bar(x, y, width, height, fraction, color, background) {
    ctx.fillStyle = background;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(0, width * Math.min(1, Math.max(0, fraction))), height, 4);
    ctx.fill();
  }

  function text(str, x, y, size, color, align = 'left', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function drawPlanet(body, cam, time) {
    const sx = body.x - cam.x;
    const sy = body.y - cam.y;
    if (sx < -body.radius - 90 || sx > VIEW.width + body.radius + 90) return;
    if (sy < -body.radius - 90 || sy > VIEW.height + body.radius + 90) return;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(sx, sy, body.radius * 0.7, sx, sy, body.radius * 1.5);
    glow.addColorStop(0, `${body.atmosphere}44`);
    glow.addColorStop(1, `${body.atmosphere}00`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, body.radius * 1.5, 0, Math.PI * 2);
    ctx.fill();
    // The lit face, with a dark terminator on the far side from the star.
    const face = ctx.createRadialGradient(sx - body.radius * 0.4, sy - body.radius * 0.4, body.radius * 0.1, sx, sy, body.radius);
    face.addColorStop(0, body.color);
    face.addColorStop(0.75, body.color);
    face.addColorStop(1, '#0a0d18');
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.arc(sx, sy, body.radius, 0, Math.PI * 2);
    ctx.fill();
    // Surface bands, slowly drifting, so each world reads as a place.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, body.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ffffff';
    for (let index = 0; index < 3; index += 1) {
      const bandY = sy - body.radius + ((index * 0.7 + time * 0.008) % 1) * body.radius * 2;
      ctx.beginPath();
      ctx.ellipse(sx, bandY, body.radius * 1.05, body.radius * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    if (body.ring) {
      ctx.strokeStyle = '#d8b06a88';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(sx, sy, body.radius * 1.7, body.radius * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Label: scanned worlds show their kind, uncharted ones invite a visit.
    const label = body.scanned ? `${body.name} · ${body.kind}` : `${body.name} · UNCHARTED`;
    text(label, sx, sy - body.radius - 12, 13, body.scanned ? PALETTE.text : PALETTE.muted, 'center', '600');
    if (!body.scanned) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 3);
      ctx.globalAlpha = pulse;
      text('◆ SCAN ME', sx, sy - body.radius - 30, 11, PALETTE.accent, 'center', '700');
      ctx.globalAlpha = 1;
    }
  }

  function drawStation(station, cam, time) {
    const sx = station.x - cam.x;
    const sy = station.y - cam.y;
    if (sx < -120 || sx > VIEW.width + 120 || sy < -120 || sy > VIEW.height + 120) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(time * 0.25);
    ctx.strokeStyle = station.isHome ? PALETTE.gold : PALETTE.accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, station.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, station.radius * 0.6, 0, Math.PI * 2);
    ctx.stroke();
    for (let index = 0; index < 4; index += 1) {
      const angle = (index * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * station.radius * 0.6, Math.sin(angle) * station.radius * 0.6);
      ctx.lineTo(Math.cos(angle) * station.radius, Math.sin(angle) * station.radius);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = station.isHome ? PALETTE.gold : PALETTE.accent;
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fill();
    text(station.name, sx, sy - station.radius - 12, 13, station.isHome ? PALETTE.gold : PALETTE.text, 'center', '600');
    text(station.isHome ? 'HOME · DOCK TO FINISH' : 'STATION · DOCK (E)', sx, sy - station.radius - 30, 11, PALETTE.muted, 'center');
  }

  function drawAnomaly(anomaly, cam, time) {
    if (!anomaly.revealed) return;
    const sx = anomaly.x - cam.x;
    const sy = anomaly.y - cam.y;
    if (sx < -80 || sx > VIEW.width + 80 || sy < -80 || sy > VIEW.height + 80) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4 + time * 0.4);
    ctx.strokeStyle = `rgba(201, 174, 242, ${0.5 + pulse * 0.5})`;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-14, -14, 28, 28);
    ctx.restore();
    text(anomaly.scanned ? anomaly.name : `${anomaly.name} · ?`, sx, sy - 34, 13, '#c9aef2', 'center', '600');
  }

  function drawNode(node, cam, time) {
    const sx = node.x - cam.x;
    const sy = node.y - cam.y;
    if (sx < -40 || sx > VIEW.width + 40 || sy < -40 || sy > VIEW.height + 40) return;
    const spin = time * 1.2 + node.x * 0.01;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(spin);
    ctx.fillStyle = NODE_COLORS[node.kind];
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(7, 0);
    ctx.lineTo(0, 9);
    ctx.lineTo(-7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawShip(ship, cam, time) {
    const sx = ship.x - cam.x;
    const sy = ship.y - cam.y;
    for (const particle of ship.particles) {
      const px = particle.x - cam.x;
      const py = particle.y - cam.y;
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife) * 0.8;
      ctx.fillStyle = '#ffb454';
      ctx.beginPath();
      ctx.arc(px, py, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flicker = 14 + Math.sin(time * 40) * 5;
      const flame = ctx.createLinearGradient(-14, 0, -14 - flicker, 0);
      flame.addColorStop(0, '#ffe08a');
      flame.addColorStop(1, '#ff6b35');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-13, -5);
      ctx.lineTo(-13 - flicker, 0);
      ctx.lineTo(-13, 5);
      ctx.closePath();
      ctx.fill();
    }
    // A dart silhouette with a gold trim stripe: the ship you know at a glance.
    ctx.fillStyle = PALETTE.ship;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.shipTrim;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, -4);
    ctx.lineTo(-12, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1b2a4a';
    ctx.beginPath();
    ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Waypoint: a dashed guide line and a green marker.
    if (ship.waypoint) {
      const wx = ship.waypoint.x - cam.x;
      const wy = ship.waypoint.y - cam.y;
      ctx.strokeStyle = PALETTE.waypoint;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(wx, wy, 10, 0, Math.PI * 2);
      ctx.stroke();
      text('NAV', wx, wy - 16, 11, PALETTE.waypoint, 'center', '700');
    }
  }

  function drawScanRing(game, cam) {
    const expedition = game.expedition.state;
    if (!expedition.scanTarget) return;
    const body = expedition.scanTarget;
    const sx = body.x - cam.x;
    const sy = body.y - cam.y;
    ctx.strokeStyle = PALETTE.scanRing;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, body.radius + 22, -Math.PI / 2, -Math.PI / 2 + expedition.scanProgress * Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, body.radius + 22, 0, Math.PI * 2);
    ctx.stroke();
    text(`SCANNING ${body.name}… ${Math.floor(expedition.scanProgress * 100)}%`, sx, sy + body.radius + 44, 13, PALETTE.accent, 'center', '700');
  }

  function drawTractorBeam(game, cam) {
    const expedition = game.expedition.state;
    if (!expedition.harvestTarget) return;
    const node = expedition.harvestTarget;
    const sx = game.ship.x - cam.x;
    const sy = game.ship.y - cam.y;
    const nx = node.x - cam.x;
    const ny = node.y - cam.y;
    ctx.strokeStyle = NODE_COLORS[node.kind];
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 5]);
    ctx.lineDashOffset = -game.time * 30;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    ctx.setLineDash([]);
    text(`TRACTOR ${node.kind === 'he3' ? 'He-3' : node.kind} ${Math.ceil(node.remaining)}/${node.amount}`, nx, ny - 16, 11, NODE_COLORS[node.kind], 'center', '700');
  }

  function drawOffscreenArrow(game, cam, target, label, color) {
    const sx = target.x - cam.x;
    const sy = target.y - cam.y;
    if (sx > 0 && sx < VIEW.width && sy > 0 && sy < VIEW.height) return;
    const cx = Math.max(30, Math.min(VIEW.width - 30, sx));
    const cy = Math.max(30, Math.min(VIEW.height - 30, sy));
    const angle = Math.atan2(sy - cy, sx - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    text(label, cx, cy + 24, 11, color, 'center', '700');
  }

  function drawTopBar(game) {
    const ship = game.ship;
    const expedition = game.expedition.state;
    panel(12, 10, 560, 40);
    text(`SOL ${game.expedition.sol()} / 12`, 26, 36, 15, PALETTE.text, 'left', '700');
    const timeFraction = expedition.timeLeft / (12 * 45);
    bar(110, 22, 110, 12, timeFraction, timeFraction < 0.25 ? PALETTE.red : PALETTE.accent, '#1a2338');
    text('TIME', 110, 50, 9, PALETTE.muted, 'left', '700');
    text('FUEL', 236, 50, 9, PALETTE.muted, 'left', '700');
    bar(236, 22, 120, 12, ship.fuel / ship.tank, ship.fuel < 20 ? PALETTE.red : PALETTE.fuel, '#1a2338');
    text(`${Math.ceil(ship.fuel)} / ${ship.tank}`, 362, 36, 13, ship.fuel < 20 ? PALETTE.red : PALETTE.text, 'left', '700');
    text(`◈ ${Math.floor(ship.credits)} cr`, 470, 36, 15, PALETTE.gold, 'left', '700');
    panel(584, 10, 300, 40);
    const charted = game.expedition.charted();
    text(`CHARTED ${charted}/${CHART_QUOTA}`, 598, 36, 14, charted >= CHART_QUOTA ? PALETTE.green : PALETTE.text, 'left', '700');
    const value = Math.floor(totalValue(ship));
    text(`VALUE ${value}/${VALUE_QUOTA} cr`, 730, 36, 14, value >= VALUE_QUOTA ? PALETTE.green : PALETTE.text, 'left', '700');
  }

  function drawResources(game) {
    const cargo = game.ship.cargo;
    panel(12, 62, 168, 124);
    text('CARGO', 26, 84, 11, PALETTE.muted, 'left', '700');
    let y = 106;
    for (const kind of ['ore', 'he3', 'crystal', 'data']) {
      const amount = Math.floor(cargo[kind]);
      text(`${RESOURCE_LABEL[kind]}`, 26, y, 13, PALETTE.text);
      text(String(amount), 166, y, 13, amount > 0 ? NODE_COLORS[kind] || PALETTE.gold : PALETTE.muted, 'right', '700');
      y += 18;
    }
    text(`Cargo value ${Math.floor(cargoValue(cargo))} cr`, 26, y + 2, 11, PALETTE.muted);
  }

  function drawLog(game) {
    const log = game.expedition.state.log;
    const shown = log.slice(-6);
    panel(VIEW.width - 300, VIEW.height - 34 - shown.length * 20 - 18, 288, shown.length * 20 + 30);
    text('DISCOVERY LOG', VIEW.width - 286, VIEW.height - 34 - shown.length * 20 + 2, 11, PALETTE.muted, 'left', '700');
    let y = VIEW.height - 34 - shown.length * 20 + 22;
    for (const entry of shown) {
      const clipped = entry.text.length > 33 ? `${entry.text.slice(0, 32)}…` : entry.text;
      text(`SOL ${entry.sol}`, VIEW.width - 286, y, 12, PALETTE.accent, 'left', '700');
      text(clipped, VIEW.width - 238, y, 12, PALETTE.text);
      y += 20;
    }
  }

  function drawMinimap(game) {
    panel(MINIMAP.x, MINIMAP.y, MINIMAP.width, MINIMAP.height);
    text('STAR MAP', MINIMAP.x + 12, MINIMAP.y + 16, 11, PALETTE.muted, 'left', '700');
    const scaleX = MINIMAP.width / WORLD.width;
    const scaleY = (MINIMAP.height - 24) / WORLD.height;
    const mapX = (x) => MINIMAP.x + x * scaleX;
    const mapY = (y) => MINIMAP.y + 20 + y * scaleY;
    for (const body of visibleBodies(game.system)) {
      if (body.isStation) {
        ctx.fillStyle = body.isHome ? PALETTE.gold : PALETTE.accent;
        ctx.fillRect(mapX(body.x) - 3, mapY(body.y) - 3, 6, 6);
      } else {
        ctx.fillStyle = body.scanned ? PALETTE.green : PALETTE.gold;
        ctx.beginPath();
        ctx.arc(mapX(body.x), mapY(body.y), body.scanned ? 2.5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const node of game.system.nodes) {
      if (node.harvested) continue;
      const planet = game.system.planets.find((p) => p.id === node.planetId);
      if (!planet || !planet.scanned) continue;
      ctx.fillStyle = NODE_COLORS[node.kind];
      ctx.fillRect(mapX(node.x) - 1.5, mapY(node.y) - 1.5, 3, 3);
    }
    if (game.ship.waypoint) {
      ctx.strokeStyle = PALETTE.waypoint;
      ctx.beginPath();
      ctx.arc(mapX(game.ship.waypoint.x), mapY(game.ship.waypoint.y), 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(mapX(game.ship.x), mapY(game.ship.y));
    ctx.rotate(game.ship.angle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // The viewport rectangle: where this screen sits on the map.
    ctx.strokeStyle = 'rgba(232, 238, 252, 0.35)';
    ctx.strokeRect(mapX(game.camera.x), mapY(game.camera.y), VIEW.width * scaleX, VIEW.height * scaleY);
  }

  function drawTargetPanel(game) {
    const target = game.targetBody;
    if (!target) return;
    const distance = Math.round(Math.hypot(game.ship.x - target.x, game.ship.y - target.y));
    panel(12, VIEW.height - 108, 320, 58);
    text(target.name, 26, VIEW.height - 82, 15, PALETTE.text, 'left', '700');
    text(target.kind, 26, VIEW.height - 64, 12, PALETTE.muted);
    text(`${distance} km`, 318, VIEW.height - 82, 13, PALETTE.accent, 'right', '700');
    if (target.scanned && target.resources) {
      const found = Object.entries(target.resources)
        .filter(([, amount]) => amount > 0)
        .map(([kind, amount]) => `${amount} ${kind === 'he3' ? 'He-3' : kind}`)
        .join(' · ');
      text(found, 26, VIEW.height - 64 + 16, 11, PALETTE.muted);
    } else if (!target.isStation) {
      text('Uncharted — fly close and press E to scan', 26, VIEW.height - 64 + 16, 11, PALETTE.muted);
    }
  }

  function drawHints(game) {
    const expedition = game.expedition.state;
    if (expedition.outcome) return;
    let hint = 'W/S thrust · A/D steer · Click to set a nav waypoint · Click a world to target it';
    if (expedition.dockedAt) hint = 'Docked — 1/2/3 buy upgrades · E undock';
    else if (expedition.rescueTimer > 0) hint = 'Rescue drone inbound… hold course';
    else if (game.ship.fuel <= 0) hint = 'Out of fuel — press H to call a rescue drone (30 cr)';
    else if (expedition.scanTarget) hint = `Scanning ${expedition.scanTarget.name}… hold position`;
    else if (game.nearStation) hint = 'Press E to dock at the station';
    else if (game.nearScannable) hint = `Press E to scan ${game.nearScannable.name}`;
    else if (game.nearNode) hint = 'Hold SPACE to run the tractor beam';
    text(hint, VIEW.width / 2, VIEW.height - 12, 13, PALETTE.muted, 'center');
  }

  function drawTitle(game, best) {
    ctx.fillStyle = 'rgba(5, 7, 15, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('STARLIGHT', VIEW.width / 2, 210, 64, PALETTE.text, 'center', '800');
    text('EXPEDITION', VIEW.width / 2, 268, 64, PALETTE.accent, 'center', '800');
    text('Chart eight worlds. Bring the cargo home. Mind the fuel.', VIEW.width / 2, 306, 18, PALETTE.muted, 'center');
    text('W / ↑ thrust · S brake · A / D steer · Click a world to fly there', VIEW.width / 2, 356, 15, PALETTE.text, 'center');
    text('E scan or dock · SPACE tractor beam · H rescue · P pause', VIEW.width / 2, 382, 15, PALETTE.text, 'center');
    text('12 sols on the clock. The far worlds pay best.', VIEW.width / 2, 414, 15, PALETTE.gold, 'center');
    const pulse = 0.6 + 0.4 * Math.sin(game.time * 3);
    ctx.globalAlpha = pulse;
    text('CLICK OR PRESS SPACE TO LAUNCH', VIEW.width / 2, 480, 18, PALETTE.accent, 'center', '700');
    ctx.globalAlpha = 1;
    if (best > 0) text(`Best expedition score: ${best}`, VIEW.width / 2, 516, 14, PALETTE.muted, 'center');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(5, 7, 15, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PAUSED', VIEW.width / 2, 330, 48, PALETTE.text, 'center', '800');
    text('P or Esc to resume · the sols wait for no one', VIEW.width / 2, 372, 16, PALETTE.muted, 'center');
  }

  function drawDocked(game) {
    const expedition = game.expedition.state;
    const station = expedition.dockedAt;
    ctx.fillStyle = 'rgba(5, 7, 15, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(VIEW.width / 2 - 260, 150, 520, 330);
    text(`DOCKED — ${station.name}`, VIEW.width / 2, 190, 22, PALETTE.gold, 'center', '800');
    text(`Credits ${Math.floor(game.ship.credits)} cr · Fuel ${Math.ceil(game.ship.fuel)} / ${game.ship.tank}`, VIEW.width / 2, 220, 15, PALETTE.text, 'center');
    text(`Charted ${game.expedition.charted()}/${CHART_QUOTA} · Value ${Math.floor(totalValue(game.ship))}/${VALUE_QUOTA} cr`, VIEW.width / 2, 246, 15, PALETTE.text, 'center');
    let y = 292;
    for (const upgrade of UPGRADES) {
      const owned = game.ship.upgrades[upgrade.id];
      const afford = game.ship.credits >= upgrade.cost;
      text(`[${upgrade.key}] ${upgrade.name} — ${upgrade.text}`, VIEW.width / 2 - 230, y, 15, owned ? PALETTE.green : PALETTE.text, 'left', '600');
      text(owned ? 'INSTALLED' : `${upgrade.cost} cr`, VIEW.width / 2 + 230, y, 15, owned ? PALETTE.green : afford ? PALETTE.gold : PALETTE.muted, 'right', '700');
      y += 30;
    }
    if (station.isHome && game.expedition.charted() >= CHART_QUOTA && totalValue(game.ship) >= VALUE_QUOTA) {
      text('Quota met — this dock completes the expedition!', VIEW.width / 2, y + 16, 15, PALETTE.green, 'center', '700');
    } else if (station.isHome) {
      text('Dock home with the quota met to complete the expedition.', VIEW.width / 2, y + 16, 14, PALETTE.muted, 'center');
    }
    text('Press E to undock', VIEW.width / 2, 448, 15, PALETTE.accent, 'center', '700');
  }

  function drawOver(game, best) {
    const expedition = game.expedition.state;
    ctx.fillStyle = 'rgba(5, 7, 15, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    if (expedition.outcome === 'complete') {
      text('EXPEDITION COMPLETE', VIEW.width / 2, 240, 44, PALETTE.green, 'center', '800');
      text('The survey is home. Port Meridian raises a glass to your crew.', VIEW.width / 2, 282, 17, PALETTE.muted, 'center');
      const solsLeft = Math.max(0, Math.ceil(expedition.timeLeft / 45));
      panel(VIEW.width / 2 - 220, 310, 440, 150);
      text(`Worlds charted  ${game.expedition.charted()} × 100`, VIEW.width / 2 - 200, 344, 15, PALETTE.text, 'left');
      text(String(game.expedition.charted() * 100), VIEW.width / 2 + 200, 344, 15, PALETTE.text, 'right', '700');
      text(`Final value  ${Math.floor(totalValue(game.ship))} cr`, VIEW.width / 2 - 200, 372, 15, PALETTE.text, 'left');
      text(String(Math.floor(totalValue(game.ship))), VIEW.width / 2 + 200, 372, 15, PALETTE.text, 'right', '700');
      text(`Fuel left  ${Math.round(game.ship.fuel)}`, VIEW.width / 2 - 200, 400, 15, PALETTE.text, 'left');
      text(String(Math.round(game.ship.fuel)), VIEW.width / 2 + 200, 400, 15, PALETTE.text, 'right', '700');
      text(`Time bonus  ${solsLeft} sols × 15`, VIEW.width / 2 - 200, 428, 15, PALETTE.text, 'left');
      text(String(solsLeft * 15), VIEW.width / 2 + 200, 428, 15, PALETTE.text, 'right', '700');
      text(`SCORE  ${expedition.score}`, VIEW.width / 2, 500, 26, PALETTE.gold, 'center', '800');
      if (expedition.score > best) text('A new best expedition!', VIEW.width / 2, 534, 15, PALETTE.green, 'center', '700');
    } else {
      text('EXPEDITION LOST', VIEW.width / 2, 260, 44, PALETTE.red, 'center', '800');
      text(expedition.failReason, VIEW.width / 2, 306, 16, PALETTE.muted, 'center');
      text(`Worlds charted: ${game.expedition.charted()} · Final value: ${Math.floor(totalValue(game.ship))} cr`, VIEW.width / 2, 344, 15, PALETTE.text, 'center');
    }
    text('Press SPACE to fly again', VIEW.width / 2, 580, 16, PALETTE.accent, 'center', '700');
  }

  /** Paint one frame of `game` on `screen`. */
  function draw(game, screen, best) {
    const cam = cameraFor(game.ship);
    game.camera = cam;
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawStarfield(ctx, game.starfield, cam.x + VIEW.width / 2, cam.y + VIEW.height / 2, game.time);
    ctx.save();
    for (const planet of game.system.planets) drawPlanet(planet, cam, game.time);
    for (const station of [game.system.home, ...game.system.outposts]) drawStation(station, cam, game.time);
    for (const anomaly of game.system.anomalies) drawAnomaly(anomaly, cam, game.time);
    for (const node of game.system.nodes) {
      const planet = game.system.planets.find((p) => p.id === node.planetId);
      if (planet && planet.scanned && !node.harvested) drawNode(node, cam, game.time);
    }
    drawShip(game.ship, cam, game.time);
    drawScanRing(game, cam);
    drawTractorBeam(game, cam);
    ctx.restore();
    // Edge arrows for the things that matter when they are off screen.
    if (game.ship.waypoint) drawOffscreenArrow(game, cam, game.ship.waypoint, 'NAV', PALETTE.waypoint);
    if (game.expedition.state.scanTarget) drawOffscreenArrow(game, cam, game.expedition.state.scanTarget, 'SCAN', PALETTE.accent);
    if (screen !== SCREEN_TITLE) {
      drawTopBar(game);
      drawResources(game);
      drawLog(game);
      drawMinimap(game);
      drawTargetPanel(game);
      drawHints(game);
      if (game.expedition.state.dockedAt && screen === SCREEN_PLAY) drawDocked(game);
    }
    if (screen === SCREEN_TITLE) drawTitle(game, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(game, best);
  }

  return { draw, cameraFor };
}
