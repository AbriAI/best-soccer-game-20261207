// Keyboard and mouse, both driving the same controlled player.
// Keyboard: WASD or arrows to run, Shift to sprint, Space to shoot, X or K
// to pass, Enter to start or restart, P or Escape to pause.
// Mouse: hold the left button and the player runs toward the pointer; a
// quick left click while you have the ball shoots toward the pointer;
// right click passes to the best-placed mate. The canvas scales the
// 1280x720 pitch to the window, so pointer positions are mapped back.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas) {
  const keys = new Set();
  const actions = { value: 0 };
  const mouse = { x: 0, y: 0, held: false, clicked: false, rightClicked: false };
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function updateScale() {
    const rect = canvas.getBoundingClientRect();
    scale = Math.min(rect.width / 1280, rect.height / 720);
    offsetX = (rect.width - 1280 * scale) / 2;
    offsetY = (rect.height - 720 * scale) / 2;
  }

  function toPitch(event) {
    updateScale();
    return {
      x: (event.clientX - canvas.getBoundingClientRect().left - offsetX) / scale,
      y: (event.clientY - canvas.getBoundingClientRect().top - offsetY) / scale,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.key.toLowerCase());
    if (event.key === 'Enter' || event.key === ' ') actions.value |= ACTION_CONFIRM;
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') actions.value |= ACTION_PAUSE;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const point = toPitch(event);
    mouse.x = point.x;
    mouse.y = point.y;
    if (event.button === 0) {
      mouse.held = true;
      mouse.clicked = true;
    }
    if (event.button === 2) mouse.rightClicked = true;
  });
  canvas.addEventListener('pointermove', (event) => {
    const point = toPitch(event);
    mouse.x = point.x;
    mouse.y = point.y;
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) mouse.held = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function direction(player) {
    let mx = 0;
    let my = 0;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (keys.has('w') || keys.has('arrowup')) my -= 1;
    if (keys.has('s') || keys.has('arrowdown')) my += 1;
    if (mx === 0 && my === 0 && mouse.held && player) {
      const dx = mouse.x - player.x;
      const dy = mouse.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 14) {
        mx = dx / dist;
        my = dy / dist;
      }
    }
    return { mx, my };
  }

  function sprint() {
    return keys.has('shift');
  }

  function shoot() {
    return keys.has(' ') || mouse.clicked;
  }

  function pass() {
    return keys.has('x') || keys.has('k') || mouse.rightClicked;
  }

  /** One-shot actions and clicks, consumed by the caller each frame. */
  function takeActions() {
    const taken = actions.value;
    actions.value = 0;
    return taken;
  }

  /** The pointer the last click named, and whether it was a click. */
  function takeClick() {
    const clicked = mouse.clicked;
    mouse.clicked = false;
    const right = mouse.rightClicked;
    mouse.rightClicked = false;
    return { clicked, right, x: mouse.x, y: mouse.y };
  }

  return { direction, sprint, shoot, pass, takeActions, takeClick };
}
