// Gobble Dash — Turkey's Great Escape: every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 640, skyBottom: 640 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How far, in metres, the turkey must run to reach the forest and escape. */
export const ESCAPE_DISTANCE = 1200;

export const PLAYER = {
  width: 64,
  height: 56,
  /** Home x the turkey hovers around; the player can drift a little either side of it. */
  homeX: 300,
  minX: 120,
  maxX: 560,
  minY: 90,
  maxY: 600,
  speed: 420,
  /** Seconds of mercy after a hit, while the turkey blinks. */
  invulnerable: 1.6,
  dashTime: 0.35,
  dashCooldown: 2.5,
  dashBoost: 1.9,
};

export const LIVES = 3;

/** The farmer starts this far behind (metres). At zero he grabs the turkey. */
export const FARMER = {
  startGap: 26,
  /** The gap never grows past this: the farmer always stays in sight, hunting. */
  maxGap: 30,
  /** Metres per second the turkey pulls away while running clean. */
  pullAway: 0.9,
  hitPenalty: 6,
  ovenPenalty: 8,
  cornBonus: 2,
  dashBonus: 1,
};

export const KNIFE = {
  width: 58,
  height: 16,
  /** Extra speed on top of the scroll, so knives overtake the turkey. */
  extraSpeed: 260,
  extraSpeedPerLevel: 16,
  interval: 1.15,
  intervalScale: 0.92,
  minInterval: 0.5,
  points: 5,
};

export const OVEN = {
  minWidth: 92,
  maxWidth: 140,
  height: 96,
  interval: 2.6,
  intervalScale: 0.9,
  minInterval: 1.1,
  points: 5,
};

export const CORN = {
  size: 30,
  interval: 1.1,
  intervalJitter: 0.9,
  points: 25,
};

/** Metres of running per level; speeds and spawn rates stop growing at the last level. */
export const LEVEL = { metres: 150, max: 8 };

/** How many flying / standing things can exist at once; the pool is allocated once, at boot. */
export const POOL_SIZE = 48;

/** Points per metre run, and the bonus per life left on an escape. */
export const SCORE = { perMetre: 2, lifeBonus: 150 };

export const PALETTE = {
  backdrop: '#241a12',
  skyTop: '#f7b267',
  skyMid: '#f4845f',
  skyBottom: '#e3645a',
  sun: '#ffd166',
  hillFar: '#8a5a3b',
  hillNear: '#6b4226',
  ground: '#7a4a21',
  groundTop: '#a4713a',
  fence: '#5d3a1e',
  barn: '#7c2d26',
  barnRoof: '#5d1f1a',
  leaf: ['#e07a2f', '#f2c94c', '#c94f3d', '#8fae4a'],
  turkeyBody: '#8a5230',
  turkeyDark: '#6e3f22',
  tail: ['#a0522d', '#d2691e', '#e8a33c', '#c94f3d'],
  head: '#e8e0d0',
  beak: '#f2a541',
  wattle: '#e5534b',
  wing: '#5f3a1d',
  farmerHat: '#d9a441',
  farmerShirt: '#3e6b8e',
  farmerOveralls: '#2f4d6d',
  farmerSkin: '#e8b98a',
  ovenBody: '#3a3f4a',
  ovenDoor: '#ff7b2f',
  ovenGlow: '#ffb347',
  knifeBlade: '#dfe5ec',
  knifeHandle: '#7a4a26',
  corn: '#f2c94c',
  cornHusk: '#7fae4a',
  panel: '#2b1d12',
  panelEdge: '#f2c94c',
  text: '#fdf6e3',
  muted: '#d8b98a',
  danger: '#ff5a4e',
  good: '#7fd069',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'gobble-dash.best';
