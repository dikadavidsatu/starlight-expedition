// Keyboard and mouse input. Held keys give thrust and steering; one-shot
// presses (scan, dock, rescue, pause, confirm, shop) are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost
// and never counted twice. A click sets a nav waypoint in world space (the
// caller translates the pointer with the camera); clicking a body targets it.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN_DOCK = 4;
export const ACTION_RESCUE = 8;
export const ACTION_SHOP_1 = 16;
export const ACTION_SHOP_2 = 32;
export const ACTION_SHOP_3 = 64;
export const ACTION_MUTE = 128;

const TURN_LEFT = new Set(['ArrowLeft', 'KeyA']);
const TURN_RIGHT = new Set(['ArrowRight', 'KeyD']);
const THRUST = new Set(['ArrowUp', 'KeyW']);
const BRAKE = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SCAN_DOCK = new Set(['KeyE']);
const RESCUE = new Set(['KeyH']);
const MUTE = new Set(['KeyM']);
const TRACTOR = new Set(['Space']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let mouse = { x: 0, y: 0 };
  let clicked = null;

  function press(code) {
    if (TURN_LEFT.has(code) || TURN_RIGHT.has(code) || THRUST.has(code) || BRAKE.has(code) || TRACTOR.has(code)) {
      held.add(code);
      // Space is also the confirm key: a tap starts or restarts, holding it runs the tractor.
      if (code === 'Space') actions |= ACTION_CONFIRM;
      return true;
    }
    if (CONFIRM.has(code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(code)) actions |= ACTION_PAUSE;
    else if (SCAN_DOCK.has(code)) actions |= ACTION_SCAN_DOCK;
    else if (RESCUE.has(code)) actions |= ACTION_RESCUE;
    else if (MUTE.has(code)) actions |= ACTION_MUTE;
    else if (code === 'Digit1') actions |= ACTION_SHOP_1;
    else if (code === 'Digit2') actions |= ACTION_SHOP_2;
    else if (code === 'Digit3') actions |= ACTION_SHOP_3;
    else return false;
    return true;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (press(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    mouse = point;
    clicked = point;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    turn() {
      let turn = 0;
      for (const code of held) {
        if (TURN_LEFT.has(code)) turn -= 1;
        if (TURN_RIGHT.has(code)) turn += 1;
      }
      return turn;
    },
    thrust() {
      for (const code of held) if (THRUST.has(code)) return true;
      return false;
    },
    brake() {
      for (const code of held) if (BRAKE.has(code)) return true;
      return false;
    },
    /** True while the tractor key (Space) is held: pulls in a nearby node. */
    tractor() {
      for (const code of held) if (TRACTOR.has(code)) return true;
      return false;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The pointer position in canvas pixels, and the last click, if any. */
    pointer() {
      return mouse;
    },
    /** The last click since the previous call, or null. */
    takeClick() {
      const point = clicked;
      clicked = null;
      return point;
    },
  };
}
