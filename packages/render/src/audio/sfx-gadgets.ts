/** The expansion arsenal and map hazards: launches, blasts and gadget sounds. */
import { bell, between, hiss, mallet, pluck, tone, vary, type Kit } from './kit.js';

type Design = (k: Kit) => void;

/** A cartoon sneeze in three parts: "ah", "aah", "CHOO". */
export function sneeze(k: Kit): void {
  const breath = (at: number, f: number, len: number, g: number): void => {
    const vowel = { type: 'bandpass' as const, f: f * 2.2, to: f * 3, q: 4 };
    tone(k, {
      at,
      wave: 'sawtooth',
      f,
      to: f * 1.35,
      dur: len,
      g,
      attack: len * 0.6,
      filter: vowel,
    });
    hiss(k, {
      at,
      dur: len,
      attack: len * 0.7,
      g: g * 0.5,
      filter: { type: 'bandpass', f: 2000, q: 1 },
    });
  };
  breath(0, 300, 0.22, 0.45);
  breath(0.3, 370, 0.3, 0.6);
  const at = 0.72;
  hiss(k, { at, dur: 0.07, attack: 0.002, g: 0.9, filter: { type: 'highpass', f: 3000 } });
  hiss(k, {
    at: at + 0.04,
    dur: 0.45,
    g: 0.8,
    filter: { type: 'bandpass', f: 3200, to: 500, q: 0.8 },
  });
  tone(k, {
    at: at + 0.05,
    wave: 'sawtooth',
    f: 620,
    to: 190,
    dur: 0.32,
    g: 0.5,
    filter: { type: 'bandpass', f: 900, to: 500, q: 3 },
  });
  tone(k, { at, f: 140, to: 45, dur: 0.2, g: 0.6 });
}

/** Soil and leaves bursting upwards into a wall. */
export function wallGrow(k: Kit): void {
  hiss(k, { dur: 0.8, attack: 0.15, g: 0.55, filter: { type: 'lowpass', f: 200, to: 1800, q: 2 } });
  tone(k, { f: 60, to: 130, dur: 0.6, g: 0.4, attack: 0.05 });
  // Leaves popping out in a rising run.
  [0, 3, 7, 10, 12, 15].forEach((semi, i) => {
    mallet(k, 262 * Math.pow(2, semi / 12), 0.12 + i * 0.08, 0.3, 0.16);
  });
}

/** A miniature tornado. */
export function whirl(k: Kit): void {
  for (let i = 0; i < 5; i++) {
    const f = 400 + i * 260;
    hiss(k, {
      at: i * 0.16,
      dur: 0.3,
      attack: 0.12,
      g: 0.45,
      filter: { type: 'bandpass', f, to: f * 2.2, q: 5 },
    });
  }
  tone(k, { f: 180, to: 760, dur: 1, g: 0.2, attack: 0.2, vib: { rate: 8, depth: 0.12 } });
}

/** Sizzling rain that eats things. */
export function acidCloud(k: Kit): void {
  hiss(k, { dur: 1.4, attack: 0.2, hold: 0.5, g: 0.13, filter: { type: 'highpass', f: 3800 } });
  for (let i = 0; i < 22; i++) {
    const f = between(k, 700, 2600);
    tone(k, { at: k.rand() * 1.2, f, to: f * 0.5, dur: 0.04, g: 0.07 });
  }
  tone(k, {
    wave: 'sawtooth',
    f: 85,
    to: 62,
    dur: 1.1,
    g: 0.16,
    filter: { type: 'lowpass', f: 400 },
  });
}

/** A warm crystalline hum. */
export function saltGlow(k: Kit): void {
  for (const [i, f] of [622, 932, 1245, 1661].entries()) {
    tone(k, {
      at: i * 0.07,
      f,
      dur: 1.2,
      g: 0.09,
      attack: 0.25,
      vib: { rate: 4 + i, depth: 0.006 },
    });
  }
  bell(k, 2489, 0.3, 0.07, 0.8);
}

/** Two dry clicks and a confirming pip as the mine settles. */
export function mineArm(k: Kit): void {
  for (const [at, f] of [
    [0, 2600],
    [0.11, 3400],
  ] as const) {
    hiss(k, { at, dur: 0.018, g: 0.6, filter: { type: 'bandpass', f, q: 4 } });
    tone(k, { at, f: f / 6, dur: 0.035, g: 0.25, wave: 'square' });
  }
  tone(k, { at: 0.26, f: 880, dur: 0.08, g: 0.14, wave: 'triangle' });
}

/** Accelerating beeps for the mine's one and a half second fuse. */
export function mineBeep(k: Kit): void {
  let at = 0;
  for (let i = 0; i < 8; i++) {
    tone(k, {
      at,
      f: 1760 + i * 45,
      dur: 0.07,
      g: 0.14,
      wave: 'square',
      hold: 0.045,
      filter: { type: 'lowpass', f: 3500 },
    });
    at += 0.3 - i * 0.03;
  }
}

/** A pufferball swelling and hissing. */
export function barrelHiss(k: Kit): void {
  hiss(k, {
    dur: 1.45,
    attack: 1.2,
    g: 0.45,
    filter: { type: 'bandpass', f: 1800, to: 6500, q: 1.6 },
  });
  tone(k, { f: 140, to: 420, dur: 1.45, g: 0.2, attack: 1, vib: { rate: 17, depth: 0.08 } });
}

/** Splintering staves and a puff of spores, layered over the blast. */
export function barrelBurst(k: Kit): void {
  for (let i = 0; i < 9; i++) {
    mallet(k, between(k, 120, 520), Math.pow(k.rand(), 2) * 0.3, 0.3, 0.14);
  }
  tone(k, { f: 95, to: 38, dur: 0.6, g: 0.55 });
  hiss(k, {
    at: 0.08,
    dur: 1,
    attack: 0.1,
    g: 0.25,
    filter: { type: 'lowpass', f: 1500, to: 300 },
  });
}

/** A rubbery mushroom trampoline. */
export function boing(k: Kit): void {
  const f = vary(k, 150, 0.08);
  tone(k, { f, to: f * 2.6, sweep: 0.18, dur: 0.55, g: 0.5, vib: { rate: 15, depth: 0.22 } });
  tone(k, { f: f * 2, to: f * 5.2, sweep: 0.18, dur: 0.3, g: 0.12, wave: 'triangle' });
  hiss(k, { dur: 0.06, g: 0.25, filter: { type: 'lowpass', f: 700 } });
}

/** Two snails changing places: a warble down meeting a warble up. */
export function swap(k: Kit): void {
  tone(k, { f: 1400, to: 350, dur: 0.45, g: 0.18, vib: { rate: 22, depth: 0.1 } });
  tone(k, { f: 350, to: 1400, dur: 0.45, g: 0.18, vib: { rate: 22, depth: 0.1 } });
  bell(k, 1568, 0.45, 0.16, 0.6);
  hiss(k, { at: 0.4, dur: 0.12, g: 0.25, filter: { type: 'highpass', f: 2500 } });
}

/** A clockwork tick-tock, winding up. */
function ticks(k: Kit, from: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const f = i % 2 ? 1900 : 2500;
    hiss(k, { at: from + i * 0.16, dur: 0.02, g: 0.55, filter: { type: 'bandpass', f, q: 9 } });
    mallet(k, f / 3, from + i * 0.16, 0.14, 0.05);
  }
}

/** The egg sticks: splat, then ticking. */
export function eggStick(k: Kit): void {
  tone(k, { f: 260, to: 90, dur: 0.12, g: 0.45 });
  hiss(k, { dur: 0.12, g: 0.4, filter: { type: 'lowpass', f: 1800, to: 300, q: 5 } });
  ticks(k, 0.2, 8);
}

/** A springy somersault: a boing with a whoosh that wheels round. */
export function backflip(k: Kit): void {
  tone(k, { f: vary(k, 260), to: 780, dur: 0.22, g: 0.35, vib: { rate: 20, depth: 0.1 } });
  hiss(k, {
    at: 0.05,
    dur: 0.3,
    attack: 0.15,
    g: 0.3,
    filter: { type: 'bandpass', f: 800, to: 3000, q: 3 },
  });
  tone(k, { at: 0.2, f: 700, to: 350, dur: 0.18, g: 0.18 });
}

/** Squeezing into the shell: a slurp, then a hollow clop. */
export function retreat(k: Kit): void {
  hiss(k, {
    dur: 0.22,
    attack: 0.12,
    g: 0.4,
    filter: { type: 'bandpass', f: 1600, to: 300, q: 6 },
  });
  tone(k, { f: 420, to: 110, dur: 0.22, g: 0.25 });
  mallet(k, vary(k, 300), 0.2, 0.55, 0.16);
}

/** An egg cracking open to a happy little flourish. */
export function hatch(k: Kit): void {
  for (const at of [0, 0.16, 0.28]) {
    hiss(k, { at, dur: 0.03, g: 0.55, filter: { type: 'highpass', f: 2500 } });
  }
  tone(k, { at: 0.34, f: 250, to: 900, dur: 0.12, g: 0.4 });
  [784, 1047, 1319, 1568].forEach((f, i) => bell(k, f, 0.45 + i * 0.07, 0.14, 0.6));
}

/** Launch sounds of the expansion weapons. */
export const GADGET_LAUNCHES: Readonly<Record<string, Design>> = {
  // Seed packet: tear and rattle.
  'base:lettuce-wall': (k) => {
    hiss(k, { dur: 0.14, attack: 0.05, g: 0.5, filter: { type: 'highpass', f: 2200 } });
    for (let i = 0; i < 9; i++) mallet(k, between(k, 700, 1500), 0.12 + i * 0.028, 0.13, 0.05);
  },
  'base:dew-whirl': (k) => {
    hiss(k, {
      dur: 0.45,
      attack: 0.15,
      g: 0.55,
      filter: { type: 'bandpass', f: 500, to: 2600, q: 4 },
    });
    tone(k, { f: 300, to: 1100, dur: 0.4, g: 0.25, vib: { rate: 13, depth: 0.16 } });
  },
  'base:pepper-sneeze': sneeze,
  'base:seed-pod-mine': (k) => {
    pluck(k, { f: 196, dur: 0.4, g: 0.55, bright: 0.3 });
    hiss(k, { dur: 0.05, g: 0.35, filter: { type: 'bandpass', f: 1400, q: 2 } });
    mallet(k, 330, 0.08, 0.3, 0.12);
  },
  // A radish planted with a thump and a lit fuse.
  'base:boom-radish': (k) => {
    mallet(k, 180, 0, 0.55, 0.16);
    hiss(k, { dur: 0.7, g: 0.3, filter: { type: 'highpass', f: 3200 } });
  },
  // Husk creaking and knocking.
  'base:conker-splitter': (k) => {
    mallet(k, vary(k, 240), 0, 0.55, 0.14);
    mallet(k, vary(k, 320), 0.09, 0.35, 0.1);
    hiss(k, {
      dur: 0.25,
      attack: 0.08,
      g: 0.45,
      filter: { type: 'bandpass', f: 700, to: 2000, q: 1.5 },
    });
  },
  'base:acid-rain': (k) => {
    tone(k, { f: 220, to: 660, dur: 0.3, g: 0.3, vib: { rate: 31, depth: 0.2 } });
    hiss(k, { dur: 0.4, g: 0.3, filter: { type: 'highpass', f: 4000 } });
  },
  'base:egg-timer': (k) => {
    ticks(k, 0, 3);
    bell(k, 2637, 0.48, 0.14, 0.35);
  },
  // A frosty glass shimmer.
  'base:frost-lettuce': (k) => {
    [2093, 2637, 3136, 3951].forEach((f, i) => bell(k, f, i * 0.045, 0.1, 0.45));
    hiss(k, { dur: 0.3, attack: 0.1, g: 0.3, filter: { type: 'highpass', f: 5000 } });
  },
  'base:salt-lamp': (k) => {
    tone(k, { f: 311, to: 622, dur: 0.35, g: 0.3, attack: 0.08 });
    bell(k, 1245, 0.18, 0.2, 0.7);
  },
  'base:swap-slug': (k) => {
    tone(k, { f: 90, to: 270, dur: 0.3, g: 0.45, vib: { rate: 26, depth: 0.2 } });
    hiss(k, { dur: 0.2, g: 0.4, filter: { type: 'lowpass', f: 1500, to: 350, q: 6 } });
  },
};

/** Extra layers on the blasts of particular expansion weapons. */
export const GADGET_BLASTS: Readonly<Record<string, Design>> = {
  // The alarm bell of a kitchen timer.
  'base:egg-timer': (k) => {
    for (let i = 0; i < 18; i++) bell(k, i % 2 ? 2093 : 2217, i * 0.05, 0.16, 0.2);
  },
  // Ice shattering.
  'base:frost-lettuce': (k) => {
    for (let i = 0; i < 16; i++)
      bell(k, between(k, 2200, 5200), Math.pow(k.rand(), 1.5) * 0.5, 0.09, 0.25);
    hiss(k, { dur: 0.6, g: 0.35, filter: { type: 'highpass', f: 5000 } });
  },
  'base:conker': (k) => {
    mallet(k, vary(k, 300, 0.25), 0, 0.5, 0.15);
    mallet(k, vary(k, 450, 0.25), 0.04, 0.3, 0.1);
  },
  // Dry seeds spraying.
  'base:seed-pod-mine': (k) => {
    for (let i = 0; i < 24; i++)
      mallet(k, between(k, 600, 2400), Math.pow(k.rand(), 2) * 0.55, 0.1, 0.05);
  },
  'base:pepper-sneeze': (k) => hiss(k, { dur: 0.3, g: 0.4, filter: { type: 'highpass', f: 2000 } }),
};
