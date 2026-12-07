// Everything the eye sees, and nothing else: the stands and crowd, the
// striped pitch and its markings, the goals, the players and the ball, the
// scoreboard and clock, and the title, pause, goal and full-time screens.
// The canvas is a fixed 1280x720 logical area scaled to the window.

import { FIELD, FONT, PALETTE, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PITCH = {
  left: FIELD.pitchX,
  top: FIELD.pitchY,
  right: FIELD.pitchX + FIELD.pitchWidth,
  bottom: FIELD.pitchY + FIELD.pitchHeight,
};
const GOAL_TOP = FIELD.pitchY + (FIELD.pitchHeight - FIELD.goalMouth) / 2;
const GOAL_BOTTOM = GOAL_TOP + FIELD.goalMouth;
const CENTRE_Y = FIELD.pitchY + FIELD.pitchHeight / 2;
const CENTRE_X = FIELD.pitchX + FIELD.pitchWidth / 2;

/** The crowd: fixed seats around the pitch, each with its own colour and bounce phase. */
function makeCrowd() {
  let seed = 1234567;
  const next = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const dots = [];
  for (let i = 0; i < 340; i += 1) {
    const side = i % 4;
    let x;
    let y;
    if (side === 0) {
      x = 16 + next() * (FIELD.width - 32);
      y = 14 + next() * 34;
    } else if (side === 1) {
      x = 16 + next() * (FIELD.width - 32);
      y = FIELD.height - 48 + next() * 34;
    } else if (side === 2) {
      x = 12 + next() * 44;
      y = FIELD.pitchY + next() * FIELD.pitchHeight;
    } else {
      x = FIELD.width - 56 + next() * 44;
      y = FIELD.pitchY + next() * FIELD.pitchHeight;
    }
    dots.push({
      x,
      y,
      colour: PALETTE.crowd[Math.floor(next() * PALETTE.crowd.length)],
      phase: next() * Math.PI * 2,
      size: 3 + next() * 3,
    });
  }
  return dots;
}

const CROWD = makeCrowd();

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let lastBall = { x: 0, y: 0 };
  let time = 0;

  function fitCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    canvas.width = Math.round(FIELD.width * scale * dpr);
    canvas.height = Math.round(FIELD.height * scale * dpr);
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
    return scale;
  }

  function drawCrowd(state, dt) {
    time += dt;
    const excitement = state.excitement;
    for (const dot of CROWD) {
      const bounce = Math.abs(Math.sin(time * (2 + excitement * 6) + dot.phase)) * excitement * 7;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, dot.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Stands.
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, FIELD.width, 52);
    ctx.fillStyle = PALETTE.standRoof;
    ctx.fillRect(0, 52, FIELD.width, 6);
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, FIELD.height - 52, FIELD.width, 52);
    // Mowing stripes.
    const stripes = 11;
    const stripeWidth = FIELD.pitchWidth / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      ctx.fillRect(FIELD.pitchX + i * stripeWidth, FIELD.pitchY, stripeWidth + 1, FIELD.pitchHeight);
    }
    // Markings.
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(FIELD.pitchX, FIELD.pitchY, FIELD.pitchWidth, FIELD.pitchHeight);
    ctx.beginPath();
    ctx.moveTo(CENTRE_X, FIELD.pitchY);
    ctx.lineTo(CENTRE_X, FIELD.pitchY + FIELD.pitchHeight);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 5, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.line;
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x = side === 0 ? FIELD.pitchX : FIELD.pitchX + FIELD.pitchWidth;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x, x + dir * 150), CENTRE_Y - 150, 150, 300);
      ctx.strokeRect(Math.min(x, x + dir * 62), CENTRE_Y - 92, 62, 184);
      ctx.beginPath();
      ctx.arc(x + dir * 105, CENTRE_Y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, CENTRE_Y, 62, side === 0 ? -Math.PI / 2 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI * 1.5);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, start] of [
      [FIELD.pitchX, FIELD.pitchY, 0],
      [FIELD.pitchX + FIELD.pitchWidth, FIELD.pitchY, Math.PI / 2],
      [FIELD.pitchX + FIELD.pitchWidth, FIELD.pitchY + FIELD.pitchHeight, Math.PI],
      [FIELD.pitchX, FIELD.pitchY + FIELD.pitchHeight, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, start, start + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const x = side === 0 ? FIELD.pitchX : FIELD.pitchX + FIELD.pitchWidth;
      const outer = side === 0 ? x - FIELD.goalDepth : x;
      // Net.
      ctx.fillStyle = 'rgba(238, 246, 238, 0.16)';
      ctx.fillRect(Math.min(outer, x), GOAL_TOP, FIELD.goalDepth, FIELD.goalMouth);
      ctx.strokeStyle = 'rgba(238, 246, 238, 0.5)';
      ctx.lineWidth = 1;
      for (let gy = GOAL_TOP; gy <= GOAL_BOTTOM; gy += 14) {
        ctx.beginPath();
        ctx.moveTo(Math.min(outer, x), gy);
        ctx.lineTo(Math.max(outer, x), gy);
        ctx.stroke();
      }
      for (let gx = Math.min(outer, x); gx <= Math.max(outer, x); gx += 14) {
        ctx.beginPath();
        ctx.moveTo(gx, GOAL_TOP);
        ctx.lineTo(gx, GOAL_BOTTOM);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, GOAL_TOP);
      ctx.lineTo(outer, GOAL_TOP);
      ctx.lineTo(outer, GOAL_BOTTOM);
      ctx.lineTo(x, GOAL_BOTTOM);
      ctx.stroke();
    }
  }

  function drawPlayer(p, isControlled) {
    const team = TEAMS[p.team];
    const shirt = p.role === 'GK' ? team.keeper : team.shirt;
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 13, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * 12, p.y + p.faceY * 12);
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.slot + 1), p.x, p.y + 0.5);
    if (isControlled) {
      // Gold ring and marker for the player you control.
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 30);
      ctx.lineTo(p.x - 7, p.y - 40);
      ctx.lineTo(p.x + 7, p.y - 40);
      ctx.closePath();
      ctx.fill();
      // Stamina bar.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(p.x - 18, p.y + 24, 36, 5);
      ctx.fillStyle = p.stamina < 25 ? '#e23b3b' : '#37c978';
      ctx.fillRect(p.x - 18, p.y + 24, 36 * (p.stamina / 100), 5);
    }
  }

  function drawBall(ball) {
    const speed = Math.hypot(ball.vx, ball.vy);
    // Motion trail when the ball is flying.
    if (speed > 260 && !ball.owner) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lastBall.x, lastBall.y);
      ctx.lineTo(ball.x, ball.y);
      ctx.stroke();
    }
    // Shadow stays on the grass; the ball lifts by its height.
    const lift = ball.z;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 8, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    const radius = 9 + lift * 0.02;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(ball.x - 3, ball.y - lift - 2, 2.2, 0, Math.PI * 2);
    ctx.arc(ball.x + 3, ball.y - lift + 2, 2.2, 0, Math.PI * 2);
    ctx.arc(ball.x + 1, ball.y - lift - 4, 1.8, 0, Math.PI * 2);
    ctx.fill();
    lastBall = { x: ball.x, y: ball.y };
  }

  function clockText(clock) {
    const total = Math.max(0, Math.ceil(clock));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function drawScoreboard(state) {
    const w = 420;
    const h = 52;
    const x = (FIELD.width - w) / 2;
    const y = 8;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.font = 'bold 24px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.red.shirt;
    ctx.fillText('EMB', x + 52, y + h / 2);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${state.score.red}  –  ${state.score.blue}`, x + w / 2, y + h / 2);
    ctx.fillStyle = TEAMS.blue.shirt;
    ctx.fillText('AZU', x + w - 52, y + h / 2);
    // Clock on the right of the board.
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x + w + 10, y, 108, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(x + w + 10, y, 108, h);
    ctx.fillStyle = state.clock <= 10 && state.phase === 'play' ? '#ff6b5e' : PALETTE.text;
    ctx.font = 'bold 24px ' + FONT;
    ctx.fillText(clockText(state.clock), x + w + 64, y + h / 2);
    ctx.font = '12px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText('EMBERFIELD CUP', 14, 26);
    ctx.textAlign = 'right';
    ctx.fillText(state.phase === 'over' ? 'FULL TIME' : '90-SECOND MATCH', FIELD.width - 14, 26);
  }

  function overlayPanel(title, lines, accent) {
    ctx.fillStyle = 'rgba(10, 14, 24, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = 'rgba(16, 22, 35, 0.88)';
    const w = 640;
    const h = 300;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = accent || PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent || PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.fillText(title, FIELD.width / 2, y + 56);
    ctx.font = '18px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    lines.forEach((line, i) => {
      ctx.fillText(line, FIELD.width / 2, y + 118 + i * 32);
    });
  }

  function draw(state, screen, info) {
    fitCanvas();
    drawPitch();
    drawGoals();
    drawCrowd(state, 1 / 60);
    for (const p of state.players) {
      drawPlayer(p, screen === SCREEN_PLAY && state.controlled === p);
    }
    drawBall(state.ball);
    drawScoreboard(state);

    if (state.phase === 'goal' && state.goalTeam) {
      const team = TEAMS[state.goalTeam];
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 84px ' + FONT;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillText('GOAL!', FIELD.width / 2 + 4, CENTRE_Y + 4);
      ctx.fillStyle = team.shirt;
      ctx.fillText('GOAL!', FIELD.width / 2, CENTRE_Y);
      ctx.font = 'bold 26px ' + FONT;
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`${team.name} score! ${state.score.red} – ${state.score.blue}`, FIELD.width / 2, CENTRE_Y + 62);
    }

    if (screen === SCREEN_TITLE) {
      overlayPanel('EMBERFIELD CUP', [
        '5-a-side street soccer — Ember Reds vs Azure Blues',
        'Move: WASD / arrows or hold the mouse  •  Sprint: Shift',
        'Shoot: Space or click  •  Pass: X or right-click  •  Pause: P',
        'First to lead at full time wins. Press Enter or click to kick off.',
      ], PALETTE.gold);
      if (info && info.lastResult) {
        ctx.font = '16px ' + FONT;
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(info.lastResult, FIELD.width / 2, FIELD.height / 2 + 176);
      }
    } else if (screen === SCREEN_PAUSED) {
      overlayPanel('PAUSED', ['Take a breath. The match waits for you.', 'Press P or Enter to resume.'], PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      const won = state.score.red > state.score.blue;
      const drawn = state.score.red === state.score.blue;
      overlayPanel(
        drawn ? 'DRAW' : won ? 'EMB WIN!' : 'AZU WIN',
        [
          `Full time: Ember Reds ${state.score.red} – ${state.score.blue} Azure Blues`,
          drawn
            ? 'Honours even at Emberfield tonight.'
            : won
              ? 'The Reds take the cup under the lights.'
              : 'The Blues steal it at the death.',
          'Press Enter or click to play again.',
        ],
        drawn ? PALETTE.text : won ? TEAMS.red.shirt : TEAMS.blue.shirt,
      );
    }
  }

  return { draw };
}
