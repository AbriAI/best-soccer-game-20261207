// The match itself, with no drawing and no browser in it: the two teams, the
// ball, passing, shooting, tackling, stamina, goals, the clock and the crowd's
// excitement. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react (banner, sound) without the world knowing
// about screens. Nothing here allocates after createWorld returns.

import { BALL, FIELD, FORMATION, GOAL_BANNER_SECONDS, MATCH_SECONDS, PLAYER } from './config.js';

export const EVENT_GOAL_RED = 1;
export const EVENT_GOAL_BLUE = 2;
export const EVENT_SHOT = 4;
export const EVENT_PASS = 8;
export const EVENT_TACKLE = 16;
export const EVENT_END = 32;

const PITCH = {
  left: FIELD.pitchX,
  top: FIELD.pitchY,
  right: FIELD.pitchX + FIELD.pitchWidth,
  bottom: FIELD.pitchY + FIELD.pitchHeight,
};
const GOAL_TOP = FIELD.pitchY + (FIELD.pitchHeight - FIELD.goalMouth) / 2;
const GOAL_BOTTOM = GOAL_TOP + FIELD.goalMouth;
const GOAL_CENTRE_Y = FIELD.pitchY + FIELD.pitchHeight / 2;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a player stands at kickoff, in pitch coordinates. */
function anchorFor(team, slot) {
  const form = FORMATION[slot];
  const x = team === 'red'
    ? PITCH.left + form.x * (PITCH.right - PITCH.left)
    : PITCH.right - form.x * (PITCH.right - PITCH.left);
  const y = PITCH.top + form.y * (PITCH.bottom - PITCH.top);
  return { x, y };
}

export function createWorld(random) {
  const players = [];
  for (const team of ['red', 'blue']) {
    for (let slot = 0; slot < FORMATION.length; slot += 1) {
      const anchor = anchorFor(team, slot);
      players.push({
        team,
        slot,
        role: FORMATION[slot].role,
        x: anchor.x,
        y: anchor.y,
        homeX: anchor.x,
        homeY: anchor.y,
        faceX: team === 'red' ? 1 : -1,
        faceY: 0,
        stamina: PLAYER.staminaMax,
        tackleTimer: 0,
        shieldTimer: 0,
        shootTimer: 0,
        moving: false,
        sprinting: false,
      });
    }
  }

  const ball = { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, owner: null, receiver: null };
  const score = { red: 0, blue: 0 };
  const state = {
    players,
    ball,
    score,
    clock: MATCH_SECONDS,
    phase: 'play',
    goalTimer: 0,
    goalTeam: null,
    excitement: 0.35,
    kickoffTeam: 'red',
    controlled: null,
  };

  function teamPlayers(team) {
    return players.filter((p) => p.team === team);
  }

  function nearestPlayer(team, x, y, includeKeeper) {
    let best = null;
    let bestDist = Infinity;
    for (const p of players) {
      if (p.team !== team) continue;
      if (!includeKeeper && p.role === 'GK') continue;
      const d = distance(p.x, p.y, x, y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  function resetPositions(kickoffTeam) {
    for (const p of players) {
      p.x = p.homeX;
      p.y = p.homeY;
      p.faceX = p.team === 'red' ? 1 : -1;
      p.faceY = 0;
      p.stamina = PLAYER.staminaMax;
      p.tackleTimer = 0;
      p.shieldTimer = 0;
      p.shootTimer = 0;
    }
    ball.x = (PITCH.left + PITCH.right) / 2;
    ball.y = GOAL_CENTRE_Y;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.receiver = null;
    const kicker = teamPlayers(kickoffTeam).find((p) => p.role === 'FW' && p.slot === 4)
      || teamPlayers(kickoffTeam)[3];
    ball.owner = kicker;
    // The kicker settles the ball first: no instant tackle at kickoff.
    kicker.shieldTimer = 0.9;
    kicker.shootTimer = 0.6;
    state.kickoffTeam = kickoffTeam;
    state.controlled = kickoffTeam === 'red'
      ? kicker
      : nearestPlayer('red', ball.x, ball.y, false);
  }

  function reset() {
    score.red = 0;
    score.blue = 0;
    state.clock = MATCH_SECONDS;
    state.phase = 'play';
    state.goalTimer = 0;
    state.goalTeam = null;
    state.excitement = 0.35;
    resetPositions('red');
  }

  function opponentGoalX(team) {
    return team === 'red' ? PITCH.right : PITCH.left;
  }

  function ownGoalX(team) {
    return team === 'red' ? PITCH.left : PITCH.right;
  }

  function speedOf(p, sprinting, withBall) {
    let speed = sprinting ? PLAYER.sprintSpeed : PLAYER.baseSpeed;
    if (withBall) speed = Math.min(speed, PLAYER.dribbleSpeed);
    if (p.stamina < PLAYER.tiredBelow) speed = Math.min(speed, PLAYER.tiredSpeed);
    return speed;
  }

  function movePlayer(p, mx, my, dt, sprinting) {
    // Cooldowns tick whether the player is moving or standing still.
    if (p.tackleTimer > 0) p.tackleTimer -= dt;
    if (p.shieldTimer > 0) p.shieldTimer -= dt;
    if (p.shootTimer > 0) p.shootTimer -= dt;
    const len = Math.hypot(mx, my);
    p.moving = len > 0.01;
    p.sprinting = sprinting && p.moving && p.stamina > 0;
    if (!p.moving) return;
    const nx = mx / len;
    const ny = my / len;
    const speed = speedOf(p, p.sprinting, ball.owner === p);
    p.x += nx * speed * dt;
    p.y += ny * speed * dt;
    p.faceX = nx;
    p.faceY = ny;
    if (p.role === 'GK') {
      p.x = p.team === 'red'
        ? clamp(p.x, PITCH.left - 12, PITCH.left + 90)
        : clamp(p.x, PITCH.right - 90, PITCH.right + 12);
    } else {
      p.x = clamp(p.x, PITCH.left - 6, PITCH.right + 6);
    }
    p.y = clamp(p.y, PITCH.top + 4, PITCH.bottom - 4);
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.recoverRun * dt);
  }

  function giveBallTo(p) {
    ball.owner = p;
    ball.receiver = null;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    // A fresh receiver settles the ball first: no instant pass or shot, and
    // a short shield so the ball cannot change hands every half second.
    p.shootTimer = Math.max(p.shootTimer, 0.6);
    p.shieldTimer = Math.max(p.shieldTimer, 0.9);
    if (p.team === 'red') state.controlled = p;
    else state.controlled = nearestPlayer('red', ball.x, ball.y, false);
  }

  /** The mate doPass would pick: best placed ahead of the passer. */
  function bestPassMate(p) {
    const mates = teamPlayers(p.team).filter((m) => m !== p);
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const dx = mate.x - p.x;
      const dy = mate.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      // Prefer a mate ahead of the passer, toward the opponent goal, not too far.
      const forward = (dx * (p.team === 'red' ? 1 : -1)) / dist;
      const scoreFor = forward * 1.4 - dist / 700 + (mate.role === 'FW' ? 0.25 : 0);
      if (scoreFor > bestScore) {
        bestScore = scoreFor;
        best = mate;
      }
    }
    return best;
  }

  function doPass(p) {
    const best = bestPassMate(p);
    if (best === null) return false;
    const dx = best.x - p.x;
    const dy = best.y - p.y;
    const dist = Math.hypot(dx, dy) || 1;
    // Lead the receiver slightly along their facing.
    const leadX = best.x + best.faceX * 24;
    const leadY = best.y + best.faceY * 24;
    const lx = leadX - p.x;
    const ly = leadY - p.y;
    const llen = Math.hypot(lx, ly) || 1;
    ball.vx = (lx / llen) * BALL.passSpeed;
    ball.vy = (ly / llen) * BALL.passSpeed;
    ball.z = 0;
    ball.vz = 0;
    ball.owner = null;
    ball.receiver = best;
    p.shootTimer = 0.5;
    return true;
  }

  function doShoot(p, aim) {
    if (p.shootTimer > 0) return false;
    const goalX = opponentGoalX(p.team);
    // A mouse click names the target; otherwise aim at the goal's centre.
    const aimY = aim
      ? clamp(aim.y, GOAL_TOP + 10, GOAL_BOTTOM - 10)
      : GOAL_CENTRE_Y + (random() - 0.5) * (FIELD.goalMouth - 40);
    const aimX = aim ? clamp(aim.x, goalX - 60, goalX + 60) : goalX;
    const dx = aimX - p.x;
    const dy = aimY - p.y;
    const dist = Math.hypot(dx, dy) || 1;
    const power = clamp(1.15 - dist / 1400, 0.75, 1.15);
    ball.vx = (dx / dist) * BALL.shootSpeed * power;
    ball.vy = (dy / dist) * BALL.shootSpeed * power;
    // A shot rises: the ball lifts off the grass and drops back down.
    ball.vz = 230 + random() * 140;
    ball.owner = null;
    ball.receiver = null;
    p.shootTimer = 0.45;
    state.excitement = Math.min(1, state.excitement + 0.18);
    return true;
  }

  /** Where an AI player wants to go: chase, support, or hold its anchor. */
  function aiMove(p) {
    const goalX = opponentGoalX(p.team);
    const hasBall = ball.owner === p;
    if (hasBall) {
      const dx = goalX - p.x;
      const dy = GOAL_CENTRE_Y - p.y;
      const dist = Math.hypot(dx, dy);
      // Pressed hard? Step sideways off the defender's line instead of
      // running straight into them.
      const foeTeam = p.team === 'red' ? 'blue' : 'red';
      const foe = nearestPlayer(foeTeam, p.x, p.y, false);
      if (foe && distance(foe.x, foe.y, p.x, p.y) < 52) {
        const awayX = p.x - foe.x;
        const awayY = p.y - foe.y;
        const awayLen = Math.hypot(awayX, awayY) || 1;
        const mx = (dx / (dist || 1)) * 0.55 + (awayX / awayLen) * 0.85;
        const my = (dy / (dist || 1)) * 0.55 + (awayY / awayLen) * 0.85;
        const len = Math.hypot(mx, my) || 1;
        return { mx: mx / len, my: my / len, sprint: false };
      }
      return { mx: dx / (dist || 1), my: dy / (dist || 1), sprint: dist > 200 };
    }
    if (p.role === 'GK') {
      const gx = ownGoalX(p.team) + (p.team === 'red' ? 26 : -26);
      let gy = clamp(ball.y, GOAL_TOP + 20, GOAL_BOTTOM - 20);
      // A loose ball flying at this goal: read where it will cross the line
      // and get there. A keeper who only watches the ball's present spot
      // concedes passes that sail past them.
      if (!ball.owner) {
        const towardGoal = p.team === 'red' ? ball.vx < -60 : ball.vx > 60;
        if (towardGoal) {
          const lineX = ownGoalX(p.team);
          const timeToLine = (lineX - ball.x) / ball.vx;
          if (timeToLine > 0 && timeToLine < 0.55) {
            gy = clamp(ball.y + ball.vy * timeToLine, GOAL_TOP + 10, GOAL_BOTTOM - 10);
          }
        }
      }
      const out = ball.owner && ball.owner.team !== p.team
        ? clamp(1 - distance(ball.x, ball.y, gx, gy) / 500, 0, 0.6) : 0;
      const tx = gx + (p.team === 'red' ? out * 60 : -out * 60);
      return { mx: (tx - p.x) / 60, my: (gy - p.y) / 60, sprint: false };
    }
    // The closest outfield player on the defending side presses the ball.
    const nearest = nearestPlayer(p.team, ball.x, ball.y, false);
    const isPresser = nearest === p && (!ball.owner || ball.owner.team !== p.team);
    if (isPresser) {
      const dx = ball.x - p.x;
      const dy = ball.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      return { mx: dx / dist, my: dy / dist, sprint: dist > 120 };
    }
    // Everyone else: hold a shifted anchor, leaning toward the ball.
    const shiftX = (ball.x - (PITCH.left + PITCH.right) / 2) * 0.22;
    const shiftY = (ball.y - GOAL_CENTRE_Y) * 0.3;
    const tx = clamp(p.homeX + shiftX * (p.team === 'red' ? 1 : -1), PITCH.left, PITCH.right);
    const ty = clamp(p.homeY + shiftY, PITCH.top, PITCH.bottom);
    const dx = tx - p.x;
    const dy = ty - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 12) return { mx: 0, my: 0, sprint: false };
    return { mx: dx / dist, my: dy / dist, sprint: false };
  }

  function aiAct(p) {
    if (ball.owner !== p) return 0;
    // A keeper who gathers the ball distributes it, never dribbles upfield.
    if (p.role === 'GK') {
      if (p.shootTimer <= 0) return doPass(p) ? EVENT_PASS : 0;
      return 0;
    }
    const goalX = opponentGoalX(p.team);
    const dist = distance(p.x, p.y, goalX, GOAL_CENTRE_Y);
    // Shoot when in range; pass only when pressed AND a mate is open.
    const presser = nearestPlayer(p.team === 'red' ? 'blue' : 'red', p.x, p.y, false);
    const pressed = presser && distance(presser.x, presser.y, p.x, p.y) < 46;
    if (dist < 400 && p.shootTimer <= 0) {
      return doShoot(p) ? EVENT_SHOT : 0;
    }
    if (pressed && p.shootTimer <= 0) {
      const mate = bestPassMate(p);
      if (mate) {
        const foeNearMate = nearestPlayer(p.team === 'red' ? 'blue' : 'red', mate.x, mate.y, true);
        const mateOpen = !foeNearMate || distance(foeNearMate.x, foeNearMate.y, mate.x, mate.y) > 65;
        if (mateOpen && random() < 0.6) {
          return doPass(p) ? EVENT_PASS : 0;
        }
      }
    }
    return 0;
  }

  function tryTackles() {
    if (!ball.owner) return 0;
    const owner = ball.owner;
    if (owner.shieldTimer > 0) return 0;
    let events = 0;
    const foes = teamPlayers(owner.team === 'red' ? 'blue' : 'red');
    for (const foe of foes) {
      if (foe.tackleTimer > 0) continue;
      if (distance(foe.x, foe.y, owner.x, owner.y) > BALL.tackleRadius + 8) continue;
      foe.tackleTimer = PLAYER.tackleCooldown;
      // A tackle usually wins the ball; sometimes it only pokes it loose.
      if (random() < 0.6) {
        owner.shieldTimer = PLAYER.shieldSeconds;
        giveBallTo(foe);
        events |= EVENT_TACKLE;
      } else {
        ball.owner = null;
        ball.vx = (owner.faceX * 160) + (random() - 0.5) * 120;
        ball.vy = (owner.faceY * 160) + (random() - 0.5) * 120;
        ball.receiver = null;
        owner.shieldTimer = PLAYER.shieldSeconds;
        events |= EVENT_TACKLE;
      }
      break;
    }
    return events;
  }

  function stepBall(dt) {
    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + o.faceX * BALL.dribbleOffset;
      ball.y = o.y + o.faceY * BALL.dribbleOffset;
      ball.vx = 0;
      ball.vy = 0;
      if (ball.z > 0) ball.z = Math.max(0, ball.z - 320 * dt);
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.vx *= BALL.friction;
    ball.vy *= BALL.friction;
    if (ball.z > 0 || ball.vz > 0) {
      ball.z += ball.vz * dt;
      ball.vz -= 900 * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = 0;
      }
    }
    if (Math.hypot(ball.vx, ball.vy) < BALL.restSpeed) {
      ball.vx = 0;
      ball.vy = 0;
    }
    // Goal or bounce at each end.
    if (ball.x < PITCH.left) {
      if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM && ball.z <= 70) {
        return EVENT_GOAL_BLUE;
      }
      ball.x = PITCH.left;
      ball.vx = Math.abs(ball.vx) * 0.55;
    } else if (ball.x > PITCH.right) {
      if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM && ball.z <= 70) {
        return EVENT_GOAL_RED;
      }
      ball.x = PITCH.right;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
    if (ball.y < PITCH.top) {
      ball.y = PITCH.top;
      ball.vy = Math.abs(ball.vy) * 0.55;
    } else if (ball.y > PITCH.bottom) {
      ball.y = PITCH.bottom;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    // Trapping: the intended receiver traps easily, anyone else needs a slow
    // ball, and a keeper reaches a little further than an outfielder. A very
    // fast ball at the keeper is parried as often as it is held: it deflects
    // away instead of being trapped clean.
    for (const p of players) {
      if (p.shieldTimer > 0) continue;
      const radius = ball.receiver === p ? 34 : p.role === 'GK' ? 30 : BALL.trapRadius;
      const speed = Math.hypot(ball.vx, ball.vy);
      if (distance(p.x, p.y, ball.x, ball.y) < radius
        && (ball.receiver === p || speed < 430 || p.role === 'GK')) {
        if (p.role === 'GK' && speed > 520 && random() < 0.5) {
          ball.vx = -ball.vx * 0.35 + (random() - 0.5) * 260;
          ball.vy = (random() - 0.5) * 420;
          ball.receiver = null;
          continue;
        }
        giveBallTo(p);
        break;
      }
    }
    return 0;
  }

  function step(dt, input) {
    let events = 0;
    state.excitement = Math.max(0.12, state.excitement - 0.12 * dt);

    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      if (state.goalTimer <= 0) {
        state.phase = 'play';
        state.goalTeam = null;
      }
      // Players jog back; the ball stays where the goal happened.
      for (const p of players) {
        const dx = p.homeX - p.x;
        const dy = p.homeY - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 8) movePlayer(p, dx / dist, dy / dist, dt, false);
      }
      return 0;
    }
    if (state.phase === 'over') return 0;

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      return EVENT_END;
    }

    // Controlled red player: the human (or the autopilot in a screenshot).
    const controlled = state.controlled;
    if (controlled) {
      movePlayer(controlled, input.mx, input.my, dt, input.sprint);
      if (ball.owner === controlled) {
        if (input.shoot) {
          if (doShoot(controlled, input.aim)) events |= EVENT_SHOT;
        } else if (input.pass) {
          if (doPass(controlled)) events |= EVENT_PASS;
        }
      }
    }

    // Everyone else plays their own game.
    for (const p of players) {
      if (p === controlled) continue;
      const move = aiMove(p);
      movePlayer(p, move.mx, move.my, dt, move.sprint);
      events |= aiAct(p);
    }

    events |= tryTackles();
    const ballEvent = stepBall(dt);
    if (ballEvent === EVENT_GOAL_RED || ballEvent === EVENT_GOAL_BLUE) {
      const scoringTeam = ballEvent === EVENT_GOAL_RED ? 'red' : 'blue';
      score[scoringTeam] += 1;
      state.phase = 'goal';
      state.goalTimer = GOAL_BANNER_SECONDS;
      state.goalTeam = scoringTeam;
      state.excitement = 1;
      events |= ballEvent;
      // Kickoff goes to the team that conceded, once the banner clears.
      state.kickoffTeam = scoringTeam === 'red' ? 'blue' : 'red';
      // Reset positions for the restart while the banner shows.
      resetPositions(state.kickoffTeam);
      state.phase = 'goal';
      state.goalTeam = scoringTeam;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
