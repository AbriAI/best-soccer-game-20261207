// Every tuning number and colour in one place. The match is played on a
// fixed 1280x720 logical pitch; the renderer scales it to the window, so no
// rule below depends on the screen size.

export const FIELD = {
  width: 1280,
  height: 720,
  // The pitch itself, inside the stands.
  pitchX: 90,
  pitchY: 70,
  pitchWidth: 1100,
  pitchHeight: 580,
  goalDepth: 34,
  goalMouth: 190,
};

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** A full match lasts 90 seconds of play. */
export const MATCH_SECONDS = 90;

/** How long the GOAL! banner stays up after a goal. */
export const GOAL_BANNER_SECONDS = 2.2;

export const BALL = {
  radius: 9,
  friction: 0.985,
  // A free ball slower than this is treated as stopped.
  restSpeed: 12,
  // How close a player must be to trap a loose ball.
  trapRadius: 22,
  // How close a player must be to take the ball off an opponent.
  tackleRadius: 26,
  shootSpeed: 940,
  passSpeed: 560,
  dribbleOffset: 16,
};

export const PLAYER = {
  radius: 15,
  baseSpeed: 245,
  sprintSpeed: 335,
  dribbleSpeed: 205,
  // Stamina: sprinting drains it, standing still refills it fastest.
  staminaMax: 100,
  sprintDrain: 24,
  recoverIdle: 16,
  recoverRun: 8,
  // Below this stamina a player can no longer sprint at full pace.
  tiredBelow: 25,
  tiredSpeed: 195,
  // Seconds after a tackle before the same player can tackle again.
  tackleCooldown: 0.55,
  // Seconds after losing the ball before a player can be tackled again.
  shieldSeconds: 0.45,
};

/** 5-a-side: goalkeeper, defender, midfielder, two forwards. */
export const FORMATION = [
  { role: 'GK', x: 0.06, y: 0.5 },
  { role: 'DF', x: 0.26, y: 0.28 },
  { role: 'MF', x: 0.42, y: 0.62 },
  { role: 'FW', x: 0.62, y: 0.3 },
  { role: 'FW', x: 0.66, y: 0.68 },
];

export const TEAMS = {
  red: {
    name: 'Ember Reds',
    short: 'EMB',
    shirt: '#e23b3b',
    shorts: '#ffffff',
    trim: '#7a1010',
    keeper: '#f2c94c',
  },
  blue: {
    name: 'Azure Blues',
    short: 'AZU',
    shirt: '#2f6fe0',
    shorts: '#0b1e3f',
    trim: '#123a7a',
    keeper: '#37c978',
  },
};

export const PALETTE = {
  backdrop: '#101623',
  stand: '#1a2233',
  standRoof: '#232f47',
  pitchA: '#3d9b4f',
  pitchB: '#378e47',
  line: '#eef6ee',
  crowd: ['#f2c94c', '#e23b3b', '#2f6fe0', '#f5f0e6', '#37c978', '#e88bb1'],
  panel: '#101623',
  panelEdge: '#2b3a55',
  text: '#f2f5fa',
  muted: '#9aa7bd',
  gold: '#f2c94c',
  ball: '#f8f8f8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the last result is kept between visits (this browser only). */
export const LAST_RESULT_KEY = 'emberfield-cup.last-result';
