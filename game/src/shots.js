// The screenshot scenes behind ?shot=start|play|end|escaped. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (look ahead at each spot the turkey could fly to, keep clear of knives and ovens,
// chase the nearest corn when that is safe), so the frame is what a real game looks like
// and the same seed always gives the same frame. The end scene's pilot is reckless, so
// it is caught, as a hurried player is; the escaped scene's pilot plays carefully all
// the way to the forest.
import { FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER_CAUGHT, EVENT_OVER_ESCAPED, KIND_CORN, KIND_KNIFE, KIND_OVEN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 34;
const END_LIMIT_SECONDS = 600;
const ESCAPED_LIMIT_SECONDS = 420;
const SAMPLE = 1 / 30;
/** How far ahead, in seconds, the careful pilot checks each spot it could fly to. */
const HORIZON = 1.0;
/** Extra room, each side, it keeps between the turkey and a hazard. */
const MARGIN = 14;

function boxAt(item, t) {
  return { x: item.x - item.speed * t, y: item.y, width: item.width, height: item.height };
}

/** Would the turkey, flying toward (tx, ty), be hit at time t? */
function hitAt(state, tx, ty, t) {
  const player = state.player;
  const step = PLAYER.speed * t;
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  const px = dist <= step || dist === 0 ? tx : player.x + (dx / dist) * step;
  const py = dist <= step || dist === 0 ? ty : player.y + (dy / dist) * step;
  for (let index = 0; index < state.items.length; index += 1) {
    const item = state.items[index];
    if (!item.active || item.kind === KIND_CORN) continue;
    const future = boxAt(item, t);
    const pad = item.kind === KIND_KNIFE ? 8 : 0;
    if (
      future.x + pad < px + player.width + MARGIN &&
      future.x + future.width - pad > px - MARGIN &&
      future.y < py + player.height &&
      future.y + future.height > py
    ) {
      return true;
    }
  }
  return false;
}

/** Seconds until flying toward (tx, ty) runs the turkey into a hazard; Infinity when it never does. */
function timeToHit(state, tx, ty, horizon) {
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    if (hitAt(state, tx, ty, t)) return t;
  }
  return Infinity;
}

/**
 * The careful pilot: of the spots it could fly to, the safest; among safe ones, the one
 * nearest the corn. Flying left buys time against knives racing in from the right, so
 * the spots span x as well as y.
 */
function autopilot(state) {
  const player = state.player;
  let corn = null;
  for (let index = 0; index < state.items.length; index += 1) {
    const item = state.items[index];
    if (item.active && item.kind === KIND_CORN && (corn === null || item.x < corn.x)) corn = item;
  }
  const targets = [];
  for (const tx of [180, 300, 460]) {
    for (const ty of [140, 240, 340, 440, 520]) targets.push([tx, ty]);
  }
  targets.push([player.x, player.y]);
  if (corn !== null) targets.push([corn.x, corn.y]);
  let best = [player.x, player.y];
  let bestTime = -1;
  let bestCornDistance = Infinity;
  for (const [tx, ty] of targets) {
    const cx = Math.min(PLAYER.maxX, Math.max(PLAYER.minX, tx));
    const cy = Math.min(PLAYER.maxY, Math.max(PLAYER.minY, ty));
    const time = timeToHit(state, cx, cy, HORIZON);
    const cornDistance = corn === null ? 0 : Math.hypot(cx - corn.x, cy - corn.y);
    if (time > bestTime || (time === bestTime && cornDistance < bestCornDistance)) {
      bestTime = time;
      best = [cx, cy];
      bestCornDistance = cornDistance;
    }
  }
  const dx = best[0] - player.x;
  const dy = best[1] - player.y;
  const steer = {
    x: dx > 12 ? 1 : dx < -12 ? -1 : 0,
    y: dy > 12 ? 1 : dy < -12 ? -1 : 0,
  };
  // A hazard about to arrive with nowhere safe to go: dash through it.
  const dash = bestTime !== Infinity && bestTime < 0.25 && player.dashCooldown === 0;
  return { steer, dash };
}

/** The reckless pilot: flies straight at the nearest knife, so the end scene gets caught. */
function recklessPilot(state) {
  let knife = null;
  for (let index = 0; index < state.items.length; index += 1) {
    const item = state.items[index];
    if (item.active && item.kind === KIND_KNIFE && (knife === null || item.x < knife.x)) knife = item;
  }
  if (knife === null) return { steer: { x: 0, y: 0 }, dash: false };
  const dy = knife.y - state.player.y;
  return { steer: { x: 0, y: dy > 8 ? 1 : dy < -8 ? -1 : 0 }, dash: false };
}

/**
 * Set `world` to the named scene (start, play, end or escaped; any other name is start)
 * and return the screen to draw over it, the outcome and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end' && name !== 'escaped') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { x: 0, y: 0 }, false, true);
    }
    return { screen: SCREEN_TITLE, outcome: null, best: 0 };
  }
  if (name === 'end') {
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      const pilot = recklessPilot(world.state);
      const events = world.step(STEP, pilot.steer, pilot.dash, false);
      if (events & EVENT_OVER_CAUGHT) break;
    }
    return { screen: SCREEN_OVER, outcome: 'caught', best: world.state.score };
  }
  if (name === 'escaped') {
    for (let index = 0; index < ESCAPED_LIMIT_SECONDS / STEP; index += 1) {
      const pilot = autopilot(world.state);
      const events = world.step(STEP, pilot.steer, pilot.dash, false);
      if (events & EVENT_OVER_ESCAPED) break;
      if (events & EVENT_OVER_CAUGHT) break;
    }
    const escaped = world.state.outcome === 'escaped';
    return { screen: escaped ? SCREEN_OVER : SCREEN_PLAY, outcome: escaped ? 'escaped' : null, best: world.state.score };
  }
  for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
    const pilot = autopilot(world.state);
    const events = world.step(STEP, pilot.steer, pilot.dash, false);
    if (events & (EVENT_OVER_CAUGHT | EVENT_OVER_ESCAPED)) break;
  }
  const over = world.state.lives === 0 || world.state.outcome !== null;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, outcome: world.state.outcome, best: world.state.score };
}
