// The game's rules and state, with no drawing and no browser in it: the turkey, the farmer
// chasing it, the ovens and carving knives it must dodge, the corn it grabs, the distance
// to the forest, the score, the lives and the level. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.

import { CORN, ESCAPE_DISTANCE, FARMER, FIELD, KNIFE, LEVEL, LIVES, OVEN, PLAYER, POOL_SIZE, SCORE } from './config.js';

export const KIND_KNIFE = 0;
export const KIND_OVEN = 1;
export const KIND_CORN = 2;

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_DASH = 4;
export const EVENT_OVER_CAUGHT = 8;
export const EVENT_OVER_ESCAPED = 16;

/** Pixels of scrolling that make one metre of escape distance. */
const PX_PER_METRE = 25;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random) {
  const player = {
    x: PLAYER.homeX,
    y: 380,
    width: PLAYER.width,
    height: PLAYER.height,
    invulnerable: 0,
    dashTime: 0,
    dashCooldown: 0,
  };
  const items = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    items.push({ active: false, kind: KIND_KNIFE, x: 0, y: 0, width: 0, height: 0, speed: 0, spin: 0 });
  }
  const state = {
    player,
    items,
    score: 0,
    corn: 0,
    lives: LIVES,
    level: 1,
    distance: 0,
    scroll: 0,
    farmerGap: FARMER.startGap,
    elapsed: 0,
    knifeTimer: 0,
    ovenTimer: 0,
    cornTimer: 0,
    outcome: null,
  };

  /** Points banked for hazards that flew past untouched. */
  let dodged = 0;

  function reset() {
    player.x = PLAYER.homeX;
    player.y = 380;
    player.invulnerable = 0;
    player.dashTime = 0;
    player.dashCooldown = 0;
    for (const item of items) item.active = false;
    state.score = 0;
    state.corn = 0;
    state.lives = LIVES;
    state.level = 1;
    state.distance = 0;
    state.scroll = 0;
    state.farmerGap = FARMER.startGap;
    state.elapsed = 0;
    state.knifeTimer = KNIFE.interval;
    state.ovenTimer = OVEN.interval;
    state.cornTimer = CORN.interval;
    state.outcome = null;
    dodged = 0;
  }

  function freeItem() {
    for (let index = 0; index < items.length; index += 1) if (!items[index].active) return items[index];
    return null;
  }

  function addGap(amount) {
    state.farmerGap = Math.min(FARMER.maxGap, Math.max(0, state.farmerGap + amount));
  }

  /** How fast the farm scrolls past, in pixels per second, before any dash boost. */
  function scrollSpeed() {
    return 235 + 18 * (state.level - 1);
  }

  function spawnKnife() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_KNIFE;
    item.width = KNIFE.width;
    item.height = KNIFE.height;
    item.x = FIELD.width + 60;
    item.y = 120 + random() * 460;
    item.speed = scrollSpeed() + KNIFE.extraSpeed + KNIFE.extraSpeedPerLevel * (state.level - 1) + random() * 60;
    item.spin = random() * Math.PI * 2;
  }

  function spawnOven() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_OVEN;
    item.width = OVEN.minWidth + random() * (OVEN.maxWidth - OVEN.minWidth);
    item.height = OVEN.height;
    item.x = FIELD.width + 60;
    item.y = FIELD.groundY - item.height;
    item.speed = scrollSpeed();
    item.spin = 0;
  }

  function spawnCorn() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_CORN;
    item.width = CORN.size;
    item.height = CORN.size;
    item.x = FIELD.width + 60;
    item.y = 140 + random() * 420;
    item.speed = scrollSpeed();
    item.spin = 0;
  }

  function knifeInterval() {
    return Math.max(KNIFE.minInterval, KNIFE.interval * KNIFE.intervalScale ** (state.level - 1));
  }

  function ovenInterval() {
    return Math.max(OVEN.minInterval, OVEN.interval * OVEN.intervalScale ** (state.level - 1));
  }

  /**
   * One fixed step. `steer` is { x: -1..1, y: -1..1 }. With `harmless` set (the title
   * screen's backdrop) the farm scrolls and things fly past, but nothing touches the
   * turkey, nothing scores and the farmer holds his distance.
   */
  function step(dt, steer, dashRequested, harmless) {
    let events = 0;
    state.elapsed += dt;
    state.level = Math.min(LEVEL.max, 1 + Math.floor(state.distance / LEVEL.metres));

    if (player.dashTime > 0) player.dashTime = Math.max(0, player.dashTime - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (dashRequested && !harmless && player.dashCooldown === 0 && player.dashTime === 0) {
      player.dashTime = PLAYER.dashTime;
      player.dashCooldown = PLAYER.dashCooldown;
      addGap(FARMER.dashBonus);
      events |= EVENT_DASH;
    }

    const speed = scrollSpeed() * (player.dashTime > 0 ? PLAYER.dashBoost : 1);
    state.scroll += speed * dt;
    state.distance = state.scroll / PX_PER_METRE;

    const move = PLAYER.speed * (player.dashTime > 0 ? 1.4 : 1);
    player.x = Math.min(PLAYER.maxX, Math.max(PLAYER.minX, player.x + steer.x * move * dt));
    player.y = Math.min(PLAYER.maxY, Math.max(PLAYER.minY, player.y + steer.y * move * dt));
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    if (!harmless) {
      // The farmer gains on a tired turkey as the run wears on, and loses ground
      // while the turkey runs clean.
      state.farmerGap += (FARMER.pullAway - (state.level - 1) * 0.12) * dt;
      state.farmerGap = Math.min(FARMER.maxGap, state.farmerGap);
      if (state.farmerGap <= 0) {
        state.farmerGap = 0;
        state.outcome = 'caught';
        return events | EVENT_OVER_CAUGHT;
      }
      if (state.distance >= ESCAPE_DISTANCE) {
        state.outcome = 'escaped';
        state.score += state.lives * SCORE.lifeBonus;
        return events | EVENT_OVER_ESCAPED;
      }
    }

    state.knifeTimer -= dt;
    if (state.knifeTimer <= 0) {
      spawnKnife();
      state.knifeTimer += knifeInterval();
    }
    state.ovenTimer -= dt;
    if (state.ovenTimer <= 0) {
      spawnOven();
      state.ovenTimer += ovenInterval();
    }
    state.cornTimer -= dt;
    if (state.cornTimer <= 0) {
      spawnCorn();
      state.cornTimer += CORN.interval + random() * CORN.intervalJitter;
    }

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item.active) continue;
      item.x -= item.speed * dt;
      if (item.kind === KIND_KNIFE) item.spin += dt * 9;
      if (item.x + item.width < -40) {
        item.active = false;
        if (!harmless && item.kind !== KIND_CORN) dodged += item.kind === KIND_KNIFE ? KNIFE.points : OVEN.points;
        continue;
      }
      if (harmless || player.invulnerable > 0 || player.dashTime > 0) continue;
      // Knives are forgiving: only the blade's middle counts.
      const box = item.kind === KIND_KNIFE
        ? { x: item.x + 8, y: item.y + 4, width: item.width - 16, height: item.height - 8 }
        : item;
      if (!overlaps(box, player)) continue;
      if (item.kind === KIND_CORN) {
        item.active = false;
        state.corn += 1;
        state.score += CORN.points;
        addGap(FARMER.cornBonus);
        events |= EVENT_CORN;
      } else {
        item.active = false;
        state.lives -= 1;
        player.invulnerable = PLAYER.invulnerable;
        state.farmerGap = Math.max(0, state.farmerGap - (item.kind === KIND_OVEN ? FARMER.ovenPenalty : FARMER.hitPenalty));
        events |= EVENT_HIT;
        if (state.lives === 0 || state.farmerGap === 0) {
          state.outcome = 'caught';
          return events | EVENT_OVER_CAUGHT;
        }
      }
    }
    // Distance itself scores, a little at a time.
    state.score = Math.floor(state.distance) * SCORE.perMetre + state.corn * CORN.points + dodged;
    return events;
  }

  return { state, reset, step };
}
