// Sky Courier — keyboard and mouse. Held keys give pitch, roll and throttle;
// one-shot presses (start, pause, restart, mute) are queued as flags and
// taken once by the loop, so a press between two frames is never lost and
// never counted twice. Dragging with the mouse steers too.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const PITCH_UP = new Set(['ArrowUp', 'KeyW']);
const PITCH_DOWN = new Set(['ArrowDown', 'KeyS']);
const ROLL_LEFT = new Set(['ArrowLeft', 'KeyA']);
const ROLL_RIGHT = new Set(['ArrowRight', 'KeyD']);
const THROTTLE_UP = new Set(['ShiftLeft', 'ShiftRight', 'Equal', 'NumpadAdd']);
const THROTTLE_DOWN = new Set(['ControlLeft', 'ControlRight', 'Minus', 'NumpadSubtract']);
const CONFIRM = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput() {
  const held = new Set();
  let actions = 0;
  let mousePitch = 0;
  let mouseRoll = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (
      PITCH_UP.has(event.code) || PITCH_DOWN.has(event.code) ||
      ROLL_LEFT.has(event.code) || ROLL_RIGHT.has(event.code) ||
      THROTTLE_UP.has(event.code) || THROTTLE_DOWN.has(event.code)
    ) {
      held.add(event.code);
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    held.clear();
    dragging = false;
    mousePitch = 0;
    mouseRoll = 0;
  });

  window.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) return;
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
  });
  window.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    mouseRoll += (event.clientX - lastX) * 0.004;
    mousePitch += (event.clientY - lastY) * 0.004;
    lastX = event.clientX;
    lastY = event.clientY;
    mouseRoll = Math.max(-1, Math.min(1, mouseRoll));
    mousePitch = Math.max(-1, Math.min(1, mousePitch));
  });
  window.addEventListener('pointerup', () => {
    dragging = false;
    mousePitch = 0;
    mouseRoll = 0;
  });

  function axis(up, down) {
    const has = (set) => {
      for (const code of set) if (held.has(code)) return true;
      return false;
    };
    return (has(up) ? 1 : 0) - (has(down) ? 1 : 0);
  }

  return {
    // Steering for this frame: { pitch, roll, throttleDelta, airbrake }.
    // Pitch +1 is nose up, roll +1 is banked right.
    controls() {
      const has = (set) => {
        for (const code of set) if (held.has(code)) return true;
        return false;
      };
      const pitch = axis(PITCH_UP, PITCH_DOWN) - mousePitch;
      const roll = axis(ROLL_RIGHT, ROLL_LEFT) + mouseRoll;
      const throttleDelta = (has(THROTTLE_UP) ? 0.55 : 0) - (has(THROTTLE_DOWN) ? 0.55 : 0);
      return {
        pitch: Math.max(-1, Math.min(1, pitch)),
        roll: Math.max(-1, Math.min(1, roll)),
        throttleDelta,
        airbrake: held.has('KeyB'),
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
