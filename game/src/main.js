// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { LAST_RESULT_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_END, EVENT_GOAL_BLUE, EVENT_GOAL_RED, EVENT_PASS, EVENT_SHOT, EVENT_TACKLE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

/** Tiny synthesized sounds, made only after the first gesture. */
let audio = null;
function ensureAudio() {
  if (audio) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    audio = null;
  }
}
function beep(frequency, seconds, type, gain) {
  if (!audio) return;
  try {
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();
    oscillator.type = type || 'sine';
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(gain || 0.08, audio.currentTime);
    envelope.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + seconds);
    oscillator.connect(envelope);
    envelope.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + seconds);
  } catch {
    // Sound is garnish: a failure here must never stop the match.
  }
}
function cheer() {
  beep(523, 0.18, 'triangle', 0.1);
  window.setTimeout(() => beep(659, 0.18, 'triangle', 0.1), 120);
  window.setTimeout(() => beep(784, 0.3, 'triangle', 0.1), 240);
}

function readLastResult() {
  try {
    return window.localStorage.getItem(LAST_RESULT_KEY) || '';
  } catch {
    return '';
  }
}

function saveLastResult(value) {
  try {
    window.localStorage.setItem(LAST_RESULT_KEY, value);
  } catch {
    // Storage can be off: the result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { lastResult: readLastResult() });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    ensureAudio();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Ember Reds kick off. 90 seconds on the clock.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const result = `Last match: Ember Reds ${world.state.score.red} – ${world.state.score.blue} Azure Blues`;
    saveLastResult(result);
    announce(`Full time. ${result}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL_RED) {
      cheer();
      announce(`Goal! Ember Reds score. ${world.state.score.red} – ${world.state.score.blue}.`);
    } else if (events & EVENT_GOAL_BLUE) {
      beep(220, 0.3, 'sawtooth', 0.06);
      announce(`Goal for Azure Blues. ${world.state.score.red} – ${world.state.score.blue}.`);
    } else if (events & EVENT_SHOT) {
      beep(180, 0.08, 'square', 0.05);
    } else if (events & EVENT_PASS) {
      beep(440, 0.05, 'sine', 0.04);
    } else if (events & EVENT_TACKLE) {
      beep(140, 0.06, 'square', 0.04);
    }
    if (events & EVENT_END) endGame();
  }

  function stepGame() {
    const controlled = world.state.controlled;
    const dir = input.direction(controlled);
    const click = input.takeClick();
    let aim = null;
    if (click.clicked && controlled && world.state.ball.owner === controlled) {
      aim = { x: click.x, y: click.y };
    }
    const events = world.step(STEP, {
      mx: dir.mx,
      my: dir.my,
      sprint: input.sprint(),
      shoot: input.shoot(),
      pass: input.pass(),
      aim,
    });
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        stepGame();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { lastResult: readLastResult() });
  }

  canvas.addEventListener('pointerdown', () => {
    ensureAudio();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
  });

  // Leaving the tab pauses a running game rather than letting it play unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfield Cup. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
