// Boot and the one loop: input is read every frame, the game advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and over. Clicking a world targets it and sets a nav waypoint
// at scan distance; clicking empty space sets a waypoint there.
//
// ?seed=N fixes the star map. ?shot=start|play|scan|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP, VIEW } from './config.js';
import { createGame, stepGame } from './game.js';
import { createAudio } from './audio.js';
import {
  ACTION_CONFIRM,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_RESCUE,
  ACTION_SCAN_DOCK,
  ACTION_SHOP_1,
  ACTION_SHOP_2,
  ACTION_SHOP_3,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EVENT_BOUGHT, EVENT_COMPLETE, EVENT_DOCKED, EVENT_FAILED, EVENT_FUEL_LOW, EVENT_HARVESTED, EVENT_RESCUED, EVENT_SCANNED, EVENT_SOLD, EVENT_SCAN_START } from './expedition.js';
import { visibleBodies } from './system.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    // A fresh expedition needs a fresh ship and map state: rebuild the game.
    const fresh = createGame(Math.floor(Math.random() * 4294967296));
    game.starfield = fresh.starfield;
    game.system = fresh.system;
    game.ship = fresh.ship;
    game.expedition = fresh.expedition;
    game.targetBody = null;
    game.nearStation = null;
    game.nearScannable = null;
    game.nearNode = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Expedition launched. Chart eight worlds, hold 120 credits of value, dock home.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const expedition = game.expedition.state;
    if (expedition.outcome === 'complete') {
      if (expedition.score > best) {
        best = expedition.score;
        saveBest(best);
      }
      audio.complete();
      announce(`Expedition complete. Score ${expedition.score}. Best ${best}.`);
    } else {
      audio.warning();
      announce(`Expedition lost. ${expedition.failReason}`);
    }
  }

  function playSounds(events) {
    if (events & EVENT_SCANNED) audio.discovered();
    else if (events & EVENT_SCAN_START) audio.scanPing();
    if (events & EVENT_HARVESTED) audio.discovered();
    if (events & EVENT_DOCKED) audio.docked();
    if (events & EVENT_SOLD) audio.bought();
    if (events & EVENT_BOUGHT) audio.bought();
    if (events & EVENT_RESCUED) audio.rescued();
    if (events & EVENT_FUEL_LOW) audio.warning();
    if (events & EVENT_FAILED) audio.warning();
  }

  /** Turn a canvas click into a nav waypoint, or a target when it lands on a body. */
  function handleClick(point) {
    if (!point || screen !== SCREEN_PLAY) return;
    const rect = canvas.getBoundingClientRect();
    const logicalX = (point.x / rect.width) * VIEW.width;
    const logicalY = (point.y / rect.height) * VIEW.height;
    const worldX = logicalX + game.camera.x;
    const worldY = logicalY + game.camera.y;
    let hit = null;
    let hitDistance = Infinity;
    for (const body of visibleBodies(game.system)) {
      const d = Math.hypot(worldX - body.x, worldY - body.y) - body.radius;
      if (d < 30 && d < hitDistance) {
        hit = body;
        hitDistance = d;
      }
    }
    if (hit) {
      game.targetBody = hit;
      // Park at scan distance, facing the body, instead of flying into it.
      const dx = game.ship.x - hit.x;
      const dy = game.ship.y - hit.y;
      const length = Math.hypot(dx, dy) || 1;
      const standoff = hit.radius + 130;
      game.ship.waypoint = { x: hit.x + (dx / length) * standoff, y: hit.y + (dy / length) * standoff };
      announce(`Target: ${hit.name}, ${hit.kind}.`);
    } else {
      game.targetBody = null;
      game.ship.waypoint = { x: worldX, y: worldY };
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const actions = input.takeActions();
    const drive = {
      turn: input.turn(),
      thrust: input.thrust(),
      brake: input.brake(),
      tractor: input.tractor(),
      scanDock: Boolean(actions & ACTION_SCAN_DOCK),
      rescue: Boolean(actions & ACTION_RESCUE),
      shopChoice: (actions & ACTION_SHOP_1) ? 1 : (actions & ACTION_SHOP_2) ? 2 : (actions & ACTION_SHOP_3) ? 3 : 0,
    };
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    handleClick(input.takeClick());

    if (actions & ACTION_CONFIRM) audio.unlock();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startGame();
      game.time += Math.min(accumulator, STEP);
      accumulator = 0;
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
        accumulator = 0;
      } else {
        while (accumulator >= STEP) {
          const events = stepGame(game, drive, STEP);
          playSounds(events);
          accumulator -= STEP;
          if (game.expedition.state.outcome) {
            endGame();
            break;
          }
        }
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      accumulator = 0;
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startGame();
      accumulator = 0;
    }

    renderer.draw(game, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the sols run out unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starlight Expedition. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
