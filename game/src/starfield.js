// The backdrop: three parallax layers of stars plus a few soft nebula clouds.
// Stars live in view space and wrap, so the backdrop is endless in every
// direction; nebulae live in world space, so they stay fixed to the map.

import { VIEW, WORLD } from './config.js';
import { range } from './random.js';

const LAYERS = [
  { count: 130, factor: 0.12, size: 1, alpha: 0.5 },
  { count: 90, factor: 0.25, size: 1.6, alpha: 0.75 },
  { count: 45, factor: 0.45, size: 2.4, alpha: 1 },
];

const NEBULA_COLORS = ['#1d3a6e', '#4a2a6e', '#0f4a4a', '#6e2a3a', '#2a4a1d'];

export function createStarfield(random) {
  const layers = LAYERS.map((layer) => {
    const stars = [];
    for (let index = 0; index < layer.count; index += 1) {
      stars.push({
        x: random() * (VIEW.width + 80),
        y: random() * (VIEW.height + 80),
        twinkle: random() * Math.PI * 2,
        speed: range(random, 0.4, 1.4),
      });
    }
    return { ...layer, stars };
  });
  const nebulae = [];
  for (let index = 0; index < 7; index += 1) {
    nebulae.push({
      x: range(random, 200, WORLD.width - 200),
      y: range(random, 200, WORLD.height - 200),
      radius: range(random, 320, 640),
      color: NEBULA_COLORS[index % NEBULA_COLORS.length],
    });
  }
  return { layers, nebulae };
}

function wrap(value, size) {
  const wrapped = value % size;
  return wrapped < 0 ? wrapped + size : wrapped;
}

/**
 * Paint the backdrop for a camera centred on (camX, camY). `time` drives the
 * slow twinkle of the stars.
 */
export function drawStarfield(ctx, starfield, camX, camY, time) {
  for (const nebula of starfield.nebulae) {
    const sx = nebula.x - camX;
    const sy = nebula.y - camY;
    if (sx < -nebula.radius || sx > VIEW.width + nebula.radius) continue;
    if (sy < -nebula.radius || sy > VIEW.height + nebula.radius) continue;
    const gradient = ctx.createRadialGradient(sx, sy, 0, sx, sy, nebula.radius);
    gradient.addColorStop(0, `${nebula.color}55`);
    gradient.addColorStop(1, `${nebula.color}00`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(sx, sy, nebula.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const layer of starfield.layers) {
    const ox = wrap(-camX * layer.factor, VIEW.width + 80);
    const oy = wrap(-camY * layer.factor, VIEW.height + 80);
    for (const star of layer.stars) {
      const x = wrap(star.x + ox, VIEW.width + 80) - 40;
      const y = wrap(star.y + oy, VIEW.height + 80) - 40;
      const alpha = layer.alpha * (0.65 + 0.35 * Math.sin(time * star.speed + star.twinkle));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#dfe9ff';
      ctx.fillRect(x, y, layer.size, layer.size);
    }
  }
  ctx.globalAlpha = 1;
}
