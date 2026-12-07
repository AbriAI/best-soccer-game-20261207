// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh match for a fixed time, steered by a simple
// autopilot that plays the controlled red player the way a hurried human
// would, so every frame is what a short game really looks like and the same
// seed always gives the same frame.
import { FIELD, MATCH_SECONDS, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 42;
const END_LIMIT_SECONDS = MATCH_SECONDS + 30;

const GOAL_X = FIELD.pitchX + FIELD.pitchWidth;
const GOAL_Y = FIELD.pitchY + FIELD.pitchHeight / 2;

/** The autopilot's input for the controlled red player, from the live state. */
function autopilotInput(state) {
  const controlled = state.controlled;
  const idle = { mx: 0, my: 0, sprint: false, shoot: false, pass: false };
  if (!controlled) return idle;
  const ball = state.ball;
  if (ball.owner === controlled) {
    const dx = GOAL_X - controlled.x;
    const dy = GOAL_Y - controlled.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < 400) return { mx: 0, my: 0, sprint: false, shoot: true, pass: false };
    const presser = state.players.find(
      (p) => p.team === 'blue' && p.role !== 'GK'
        && Math.hypot(p.x - controlled.x, p.y - controlled.y) < 52,
    );
    if (presser) {
      // Pass only to a mate no blue player is marking; otherwise step off
      // the defender's line and keep the ball.
      const mates = state.players.filter((p) => p.team === 'red' && p !== controlled);
      let best = null;
      let bestScore = -Infinity;
      for (const mate of mates) {
        const mdx = mate.x - controlled.x;
        const mdy = mate.y - controlled.y;
        const mdist = Math.hypot(mdx, mdy) || 1;
        const forward = mdx / mdist;
        const scoreFor = forward * 1.4 - mdist / 700;
        if (scoreFor > bestScore) {
          bestScore = scoreFor;
          best = mate;
        }
      }
      const open = best && !state.players.some(
        (p) => p.team === 'blue' && Math.hypot(p.x - best.x, p.y - best.y) < 65,
      );
      if (open) return { mx: 0, my: 0, sprint: false, shoot: false, pass: true };
      const awayX = controlled.x - presser.x;
      const awayY = controlled.y - presser.y;
      const awayLen = Math.hypot(awayX, awayY) || 1;
      const mx = (dx / dist) * 0.55 + (awayX / awayLen) * 0.85;
      const my = (dy / dist) * 0.55 + (awayY / awayLen) * 0.85;
      const len = Math.hypot(mx, my) || 1;
      return { mx: mx / len, my: my / len, sprint: false, shoot: false, pass: false };
    }
    return { mx: dx / dist, my: dy / dist, sprint: dist > 220, shoot: false, pass: false };
  }
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist < 10) return idle;
  return { mx: dx / dist, my: dy / dist, sprint: dist > 140, shoot: false, pass: false };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, autopilotInput(world.state));
    }
    return { screen: SCREEN_TITLE };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    world.step(STEP, autopilotInput(world.state));
    if (world.state.phase === 'over') break;
  }
  return { screen: world.state.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY };
}
