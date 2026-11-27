// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over, with
// two different endings — caught for dinner, or escaped to the forest.
// Keyboard steers with arrows/WASD and dashes with Space; holding the mouse steers the
// turkey toward the pointer, so it plays with mouse alone too.
//
// ?seed=N fixes the run's pattern. ?shot=start|play|end|escaped (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, FIELD, LIVES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CORN, EVENT_DASH, EVENT_HIT, EVENT_OVER_CAUGHT, EVENT_OVER_ESCAPED } from './world.js';
import { ACTION_CONFIRM, ACTION_DASH, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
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
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.outcome);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let outcome = null;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.start();
    world.reset();
    outcome = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. ${LIVES} lives. Run 1200 metres to the forest.`);
  }

  function endGame(escaped) {
    outcome = escaped ? 'escaped' : 'caught';
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (escaped) {
      audio.escape();
      announce(`Escaped! Score ${world.state.score}. Best ${best}.`);
    } else {
      audio.caught();
      announce(`Caught for dinner. Score ${world.state.score}. Best ${best}.`);
    }
  }

  /** Keyboard steering, or toward the held pointer when the mouse is steering. */
  function steer() {
    const pointer = input.pointer();
    if (pointer !== null) {
      const scale = Math.min(pointer.width / FIELD.width, pointer.height / FIELD.height);
      const ox = (pointer.width - FIELD.width * scale) / 2;
      const oy = (pointer.height - FIELD.height * scale) / 2;
      const tx = (pointer.x - ox) / scale;
      const ty = (pointer.y - oy) / scale;
      const cx = world.state.player.x + world.state.player.width / 2;
      const cy = world.state.player.y + world.state.player.height / 2;
      const dx = tx - cx;
      const dy = ty - cy;
      if (Math.abs(dx) < 14 && Math.abs(dy) < 14) return { x: 0, y: 0 };
      return {
        x: Math.max(-1, Math.min(1, dx / 60)),
        y: Math.max(-1, Math.min(1, dy / 60)),
      };
    }
    return input.keys();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    // Space is the dash in play — and on the title / game-over screens it also starts
    // the run, as the prompt promises ("Press Space, Enter or click").
    const startPressed = (actions & ACTION_CONFIRM) ||
      ((screen === SCREEN_TITLE || screen === SCREEN_OVER) && (actions & ACTION_DASH));
    if (startPressed) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  function step(dashRequested) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: Math.sin(world.state.elapsed * 2) * 0.4 }, false, true);
      return;
    }
    const events = world.step(STEP, steer(), dashRequested, false);
    if (events & EVENT_OVER_ESCAPED) endGame(true);
    else if (events & EVENT_OVER_CAUGHT) endGame(false);
    else if (events & EVENT_HIT) {
      audio.hit();
      announce(world.state.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${world.state.lives} lives left.`);
    } else if (events & EVENT_CORN) audio.corn();
    else if (events & EVENT_DASH) audio.dash();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    let dash = Boolean(actions & ACTION_DASH) && screen === SCREEN_PLAY;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(dash);
        dash = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, outcome);
  }

  // Leaving the tab pauses a running game rather than letting knives fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Gobble Dash. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
