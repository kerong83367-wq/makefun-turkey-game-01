// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Everything is flat canvas shapes (a farm at sunset, a turkey, the farmer chasing
// it, glowing ovens, spinning carving knives, corn cobs), canvas text for the HUD and
// the panels. Text that holds a number is rebuilt only when the number changes, so a
// frame allocates nothing.
import { ESCAPE_DISTANCE, FARMER, FIELD, FONT, LIVES, PALETTE, PLAYER } from './config.js';
import { KIND_CORN, KIND_OVEN } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 720, top: 150, line: 34, bottom: 78 };
const HEART = '\u2665';

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const distanceLabel = cachedLabel('');
  const bestLabel = cachedLabel('Best ');
  const finalLabel = cachedLabel('Score ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function plain(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  /** The farm at sunset: sky, sun, barn, hills, fence and ground, all scrolling with the run. */
  function drawFarm(state) {
    const sky = context.createLinearGradient(0, 0, 0, FIELD.skyBottom);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.skyBottom);
    // Low sun.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(1050, 150, 52, 0, Math.PI * 2);
    context.fill();
    // Drifting clouds.
    context.fillStyle = 'rgba(253, 246, 227, 0.5)';
    for (let i = 0; i < 3; i += 1) {
      const cx = ((i * 430 - state.scroll * 0.12) % 1500 + 1500) % 1500 - 110;
      context.beginPath();
      context.ellipse(cx, 90 + i * 46, 70, 18, 0, 0, Math.PI * 2);
      context.fill();
    }
    // Far hill and the barn the turkey is running away from.
    context.fillStyle = PALETTE.hillFar;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    context.quadraticCurveTo(320, 520, 700, FIELD.groundY);
    context.quadraticCurveTo(1000, 560, FIELD.width, FIELD.groundY);
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
    const barnX = 980 - ((state.scroll * 0.5) % 1600);
    context.fillStyle = PALETTE.barn;
    context.fillRect(barnX, 470, 150, 130);
    context.fillStyle = PALETTE.barnRoof;
    context.beginPath();
    context.moveTo(barnX - 12, 472);
    context.lineTo(barnX + 75, 420);
    context.lineTo(barnX + 162, 472);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.panel;
    context.fillRect(barnX + 58, 540, 34, 60);
    // Near hill.
    context.fillStyle = PALETTE.hillNear;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    context.quadraticCurveTo(500, 590, FIELD.width, FIELD.groundY);
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
    // Ground.
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.groundTop;
    context.fillRect(0, FIELD.groundY, FIELD.width, 10);
    // Fence posts scrolling past.
    context.fillStyle = PALETTE.fence;
    const spacing = 130;
    const offset = state.scroll % spacing;
    for (let x = -offset; x < FIELD.width; x += spacing) {
      context.fillRect(x, FIELD.groundY - 42, 10, 42);
    }
    context.fillRect(0, FIELD.groundY - 34, FIELD.width, 6);
    // Falling autumn leaves, placed by a hash of their index so they never allocate.
    for (let i = 0; i < 26; i += 1) {
      const seed = i * 137.5;
      const lx = ((seed * 7 - state.scroll * (0.6 + (i % 3) * 0.25)) % 1400 + 1400) % 1400 - 60;
      const ly = (seed * 3 + state.elapsed * (22 + (i % 4) * 9)) % 620 + 20;
      context.fillStyle = PALETTE.leaf[i % PALETTE.leaf.length];
      context.save();
      context.translate(lx, ly);
      context.rotate(Math.sin(state.elapsed * 2 + i) * 0.8);
      context.fillRect(-5, -3, 10, 6);
      context.restore();
    }
  }

  /** The turkey: a fanned tail, a round body, a flapping wing, a head with a red wattle. */
  function drawTurkey(player, elapsed, dashing) {
    const cx = player.x + player.width / 2;
    const base = player.y + player.height;
    const bob = Math.sin(elapsed * 14) * (dashing ? 4 : 2);
    const flap = Math.sin(elapsed * 16) * 0.5;
    // Tail fan.
    for (let i = 0; i < 4; i += 1) {
      context.fillStyle = PALETTE.tail[i];
      context.save();
      context.translate(cx - 6, base - 14 + bob);
      context.rotate(-0.7 + i * 0.42);
      context.beginPath();
      context.ellipse(0, -34, 13, 34, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    // Body.
    context.fillStyle = PALETTE.turkeyBody;
    context.beginPath();
    context.ellipse(cx, base - 16 + bob, 30, 24, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.turkeyDark;
    context.beginPath();
    context.ellipse(cx - 4, base - 8 + bob, 18, 10, 0, 0, Math.PI * 2);
    context.fill();
    // Wing, flapping harder while dashing.
    context.fillStyle = PALETTE.wing;
    context.save();
    context.translate(cx - 2, base - 18 + bob);
    context.rotate(-0.5 - flap * (dashing ? 1.6 : 1));
    context.beginPath();
    context.ellipse(-8, 0, 16, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // Legs, running.
    context.strokeStyle = PALETTE.beak;
    context.lineWidth = 4;
    const step = Math.sin(elapsed * 18) * 8;
    context.beginPath();
    context.moveTo(cx - 8, base - 2);
    context.lineTo(cx - 8 + step, base + 8);
    context.moveTo(cx + 8, base - 2);
    context.lineTo(cx + 8 - step, base + 8);
    context.stroke();
    // Head, beak and wattle.
    context.fillStyle = PALETTE.head;
    context.beginPath();
    context.arc(cx + 24, base - 40 + bob, 12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.beak;
    context.beginPath();
    context.moveTo(cx + 34, base - 42 + bob);
    context.lineTo(cx + 46, base - 38 + bob);
    context.lineTo(cx + 34, base - 34 + bob);
    context.closePath();
    context.fill();
    context.fillStyle = '#222';
    context.beginPath();
    context.arc(cx + 28, base - 44 + bob, 2.4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wattle;
    context.beginPath();
    context.ellipse(cx + 30, base - 30 + bob, 4, 7, 0, 0, Math.PI * 2);
    context.fill();
    // Dash trail.
    if (dashing) {
      context.fillStyle = 'rgba(242, 201, 76, 0.35)';
      context.beginPath();
      context.ellipse(cx - 40, base - 16, 26, 12, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** The farmer, running in from the left: the closer he is, the more of him you see. */
  function drawFarmer(state) {
    const gap = state.farmerGap;
    // 10 px per metre behind the turkey's nose; he is fully on screen under ~8 m.
    const x = state.player.x - 70 - gap * 10;
    if (x < -140) return;
    const ground = FIELD.groundY;
    const run = Math.sin(state.elapsed * 16);
    const bob = Math.abs(Math.cos(state.elapsed * 16)) * 3;
    // Legs.
    context.strokeStyle = PALETTE.farmerOveralls;
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(x + 20, ground - 52);
    context.lineTo(x + 20 + run * 14, ground);
    context.moveTo(x + 34, ground - 52);
    context.lineTo(x + 34 - run * 14, ground);
    context.stroke();
    // Overalls and shirt.
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(x + 12, ground - 92, 40, 44);
    context.fillStyle = PALETTE.farmerShirt;
    context.fillRect(x + 8, ground - 118, 48, 30);
    // Arms pumping, one hand gripping a pitchfork.
    context.strokeStyle = PALETTE.farmerShirt;
    context.lineWidth = 8;
    context.beginPath();
    context.moveTo(x + 12, ground - 112);
    context.lineTo(x - 6, ground - 88 + run * 8);
    context.moveTo(x + 52, ground - 112);
    context.lineTo(x + 66, ground - 92 - run * 8);
    context.stroke();
    // Pitchfork.
    context.strokeStyle = '#8a6d3b';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x + 66, ground - 150);
    context.lineTo(x + 66, ground - 84);
    context.stroke();
    context.beginPath();
    context.moveTo(x + 58, ground - 150);
    context.lineTo(x + 58, ground - 132);
    context.moveTo(x + 66, ground - 150);
    context.lineTo(x + 66, ground - 132);
    context.moveTo(x + 74, ground - 150);
    context.lineTo(x + 74, ground - 132);
    context.stroke();
    // Head and straw hat.
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(x + 32, ground - 132 - bob, 15, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(x + 32, ground - 142 - bob, 26, 7, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(x + 20, ground - 158 - bob, 24, 16);
    // Angry eyes.
    context.fillStyle = '#222';
    context.fillRect(x + 38, ground - 138 - bob, 3, 3);
    context.fillRect(x + 46, ground - 138 - bob, 3, 3);
    // Shout.
    if (gap < 12) {
      plain('COME BACK HERE!', x + 30, ground - 178 - bob, 20, PALETTE.text, 'center');
    }
  }

  /** A hot oven on the ground: dark iron, a glowing door, smoke from the chimney. */
  function drawOven(item, elapsed) {
    context.fillStyle = PALETTE.ovenBody;
    context.fillRect(item.x, item.y, item.width, item.height);
    context.fillStyle = '#22262e';
    context.fillRect(item.x + 8, item.y + 8, item.width - 16, 18);
    // Glowing door.
    const flicker = 0.75 + Math.sin(elapsed * 9 + item.x) * 0.25;
    context.fillStyle = PALETTE.ovenDoor;
    context.globalAlpha = flicker;
    context.fillRect(item.x + item.width * 0.22, item.y + 34, item.width * 0.56, item.height - 46);
    context.globalAlpha = 1;
    context.fillStyle = PALETTE.ovenGlow;
    context.fillRect(item.x + item.width * 0.22, item.y + 34, item.width * 0.56, 6);
    // Chimney and smoke.
    context.fillStyle = PALETTE.ovenBody;
    context.fillRect(item.x + item.width - 26, item.y - 26, 18, 26);
    context.fillStyle = 'rgba(220, 220, 220, 0.55)';
    for (let i = 0; i < 3; i += 1) {
      const rise = ((elapsed * 24 + i * 26) % 78);
      context.beginPath();
      context.arc(item.x + item.width - 17 + Math.sin(elapsed * 2 + i) * 5, item.y - 30 - rise, 7 + rise * 0.08, 0, Math.PI * 2);
      context.fill();
    }
    plain('HOT!', item.x + item.width / 2, item.y - 34, 18, PALETTE.danger, 'center');
  }

  /** A carving knife, spinning as it flies at the turkey. */
  function drawKnife(item) {
    context.save();
    context.translate(item.x + item.width / 2, item.y + item.height / 2);
    context.rotate(item.spin);
    context.fillStyle = PALETTE.knifeBlade;
    context.beginPath();
    context.moveTo(-28, -6);
    context.lineTo(12, -6);
    context.lineTo(28, 0);
    context.lineTo(12, 6);
    context.lineTo(-28, 6);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.knifeHandle;
    context.fillRect(-28 - 14, -5, 14, 10);
    context.restore();
  }

  /** A corn cob, bobbing, with green husk leaves. */
  function drawCorn(item, elapsed) {
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2 + Math.sin(elapsed * 5 + item.x) * 3;
    context.fillStyle = PALETTE.cornHusk;
    context.beginPath();
    context.moveTo(cx - 12, cy + 8);
    context.lineTo(cx - 22, cy + 18);
    context.lineTo(cx - 8, cy + 12);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(cx + 12, cy + 8);
    context.lineTo(cx + 22, cy + 18);
    context.lineTo(cx + 8, cy + 12);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.corn;
    context.beginPath();
    context.ellipse(cx, cy, 12, 16, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#d9a83b';
    context.fillRect(cx - 8, cy - 8, 16, 2);
    context.fillRect(cx - 8, cy, 16, 2);
    context.fillRect(cx - 8, cy + 8, 16, 2);
  }

  function drawField(state) {
    drawFarm(state);
    drawFarmer(state);
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      if (!item.active) continue;
      if (item.kind === KIND_CORN) drawCorn(item, state.elapsed);
      else if (item.kind === KIND_OVEN) drawOven(item, state.elapsed);
      else drawKnife(item);
    }
    const player = state.player;
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (player.invulnerable === 0 || Math.floor(player.invulnerable * 10) % 2 === 1) {
      drawTurkey(player, state.elapsed, player.dashTime > 0);
    }
  }

  function drawHud(state) {
    // Top bar.
    context.fillStyle = 'rgba(20, 12, 6, 0.55)';
    context.fillRect(0, 0, FIELD.width, 64);
    context.textBaseline = 'top';
    plain(scoreLabel(state.score), 24, 16, 28, PALETTE.text, 'left');
    const dist = `${Math.floor(state.distance)} / ${ESCAPE_DISTANCE} m`;
    plain(dist, FIELD.width / 2, 16, 28, PALETTE.text, 'center');
    // Escape progress bar under the distance.
    context.fillStyle = 'rgba(253, 246, 227, 0.25)';
    context.fillRect(FIELD.width / 2 - 130, 50, 260, 8);
    context.fillStyle = PALETTE.good;
    context.fillRect(FIELD.width / 2 - 130, 50, 260 * Math.min(1, state.distance / ESCAPE_DISTANCE), 8);
    // Lives as hearts.
    let hearts = '';
    for (let i = 0; i < LIVES; i += 1) hearts += HEART;
    plain(hearts.slice(0, state.lives), FIELD.width - 24, 16, 28, PALETTE.danger, 'right');
    plain('Lives', FIELD.width - 24 - 96, 20, 20, PALETTE.muted, 'right');
    // Farmer gap meter, bottom left: how close the farmer is.
    context.fillStyle = 'rgba(20, 12, 6, 0.55)';
    context.fillRect(20, FIELD.height - 52, 300, 36);
    plain('FARMER', 32, FIELD.height - 42, 18, PALETTE.muted, 'left');
    const gapFrac = Math.min(1, state.farmerGap / FARMER.maxGap);
    context.fillStyle = gapFrac > 0.5 ? PALETTE.good : gapFrac > 0.25 ? PALETTE.ovenGlow : PALETTE.danger;
    context.fillRect(110, FIELD.height - 42, 190 * gapFrac, 14);
    plain(`${Math.max(0, state.farmerGap).toFixed(0)}m behind`, 118, FIELD.height - 44, 15, PALETTE.text, 'left');
    // Dash indicator, bottom right.
    const dashReady = state.player.dashCooldown === 0;
    plain(dashReady ? 'SPACE: DASH READY' : 'DASH...', FIELD.width - 24, FIELD.height - 42, 18, dashReady ? PALETTE.good : PALETTE.muted, 'right');
    // Level, under the score on the left so the sun and clouds never cover it.
    plain(`Level ${state.level}`, 24, 76, 20, PALETTE.text, 'left');
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent ?? PALETTE.panelEdge;
    context.lineWidth = 4;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      plain(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 24, PALETTE.corn, 'center');
  }

  const TITLE_LINES = [
    'Thanksgiving dinner is tonight — and YOU are the main course.',
    'Run 1200 m through the farm to the forest. Dodge the ovens,',
    'duck the carving knives, grab the corn — and stay ahead of',
    'the farmer. Three lives. One dash (Space). No second dinner.',
    '',
    'Move: Arrow keys / WASD, or hold the mouse · Dash: Space',
    'Pause: P · Mute: M',
    '',
  ];
  const PAUSED_LINES = ['The farmer is catching his breath too.'];
  const OVER_CAUGHT_LINES = ['', '', ''];
  const OVER_ESCAPED_LINES = ['', '', '', ''];

  /** Paint one frame: the farm, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, outcome) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[7] = bestLabel(best);
      drawPanel('GOBBLE DASH', TITLE_LINES, 'Press Space, Enter or click to run!', PALETTE.panelEdge);
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to keep running');
    } else if (screen === SCREEN_OVER && outcome === 'escaped') {
      OVER_ESCAPED_LINES[0] = finalLabel(state.score);
      OVER_ESCAPED_LINES[1] = `Distance ${Math.floor(state.distance)} m  ·  Corn ${state.corn}  ·  Lives left ${state.lives}`;
      OVER_ESCAPED_LINES[2] = bestLabel(best);
      OVER_ESCAPED_LINES[3] = 'The forest is yours. Happy Thanksgiving — as a guest, not dinner.';
      drawPanel('ESCAPED!', OVER_ESCAPED_LINES, 'Press Space or click to run again', PALETTE.good);
    } else if (screen === SCREEN_OVER) {
      OVER_CAUGHT_LINES[0] = finalLabel(state.score);
      OVER_CAUGHT_LINES[1] = `Distance ${Math.floor(state.distance)} m  ·  Corn ${state.corn}`;
      OVER_CAUGHT_LINES[2] = bestLabel(best);
      drawPanel('CAUGHT FOR DINNER', OVER_CAUGHT_LINES, 'Press Space or click to try again', PALETTE.danger);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
