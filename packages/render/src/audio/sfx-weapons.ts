/** Launch sounds, one design per weapon. */
import { bell, between, hiss, mallet, pluck, tone, vary, type Kit } from './kit.js';
import { GADGET_LAUNCHES } from './sfx-gadgets.js';

type Design = (k: Kit) => void;

/** Cork-pop body shared by the lobbed weapons. */
function pop(k: Kit, f: number, g = 0.5): void {
  tone(k, { f: vary(k, f), to: f * 0.35, dur: 0.14, g });
  hiss(k, { dur: 0.05, g: g * 0.6, filter: { type: 'bandpass', f: f * 6, q: 0.8 } });
  hiss(k, { at: 0.02, dur: 0.22, g: g * 0.25, filter: { type: 'highpass', f: 2500 } });
}

/** A run of tiny grains, used for rattles, scuttles and grit. */
function grains(k: Kit, n: number, span: number, f: number, g: number, q = 6): void {
  for (let i = 0; i < n; i++) {
    const at = (i / n) * span + between(k, 0, span / n);
    hiss(k, {
      at,
      dur: between(k, 0.012, 0.035),
      g: g * between(k, 0.5, 1),
      filter: { type: 'bandpass', f: f * between(k, 0.75, 1.35), q },
    });
  }
}

const DESIGNS: Readonly<Record<string, Design>> = {
  ...GADGET_LAUNCHES,
  // Glass cellar shaken twice.
  'base:salt-shaker': (k) => {
    grains(k, 14, 0.13, 5200, 0.55);
    for (let i = 0; i < 12; i++) {
      hiss(k, {
        at: 0.2 + i * 0.01,
        dur: 0.02,
        g: 0.45,
        filter: { type: 'bandpass', f: between(k, 4000, 8000), q: 7 },
      });
    }
    bell(k, 2100, 0.2, 0.08, 0.25);
  },
  'base:slime-grenade': (k) => {
    pop(k, 190);
    tone(k, { f: 90, to: 320, dur: 0.18, g: 0.3, vib: { rate: 28, depth: 0.18 } });
  },
  'base:slime-rope': (k) => {
    pluck(k, { f: vary(k, 165), dur: 0.8, g: 0.6, bright: 0.2 });
    tone(k, { f: 200, to: 1300, dur: 0.28, g: 0.18, vib: { rate: 35, depth: 0.1 } });
  },
  // A bright droplet bloop.
  'base:dew-bomb': (k) => {
    tone(k, { f: vary(k, 420), to: 980, dur: 0.1, g: 0.4 });
    tone(k, { at: 0.07, f: 620, to: 1500, dur: 0.09, g: 0.25 });
    pop(k, 150, 0.35);
  },
  'base:spore-cloud': (k) => {
    hiss(k, { dur: 0.55, attack: 0.06, g: 0.45, filter: { type: 'bandpass', f: 500, to: 1900 } });
    grains(k, 8, 0.4, 3000, 0.2);
    tone(k, { f: 130, to: 70, dur: 0.2, g: 0.35 });
  },
  // Wings and skittering feet.
  'base:beetle-barrage': (k) => {
    for (const d of [1, 1.07, 0.94]) {
      tone(k, {
        wave: 'sawtooth',
        f: 118 * d,
        to: 190 * d,
        dur: 0.75,
        g: 0.14,
        attack: 0.1,
        hold: 0.3,
        vib: { rate: 38 * d, depth: 0.2 },
        filter: { type: 'bandpass', f: 1100, q: 1.2 },
      });
    }
    grains(k, 24, 0.6, 2600, 0.3, 9);
  },
  'base:radula-missile': (k) => {
    hiss(k, {
      dur: 0.9,
      attack: 0.05,
      hold: 0.25,
      g: 0.5,
      filter: { type: 'bandpass', f: 500, to: 3200 },
    });
    tone(k, {
      f: 75,
      to: 210,
      dur: 0.6,
      g: 0.35,
      wave: 'sawtooth',
      filter: { type: 'lowpass', f: 700 },
    });
    tone(k, { f: 140, to: 40, dur: 0.18, g: 0.6 });
  },
  // Rising motor grind.
  'base:shell-drill': (k) => {
    for (const d of [1, 1.013]) {
      tone(k, {
        wave: 'sawtooth',
        f: 70 * d,
        to: 165 * d,
        dur: 0.9,
        g: 0.24,
        hold: 0.6,
        vib: { rate: 46, depth: 0.12 },
        filter: { type: 'lowpass', f: 900, to: 2600, q: 3 },
      });
    }
    grains(k, 16, 0.8, 1700, 0.35, 3);
  },
  'base:pebble-roller': (k) => {
    for (let i = 0; i < 7; i++) {
      tone(k, {
        at: i * 0.075 * (1 - i * 0.04),
        f: vary(k, 130, 0.2),
        to: 60,
        dur: 0.08,
        g: 0.4 - i * 0.03,
      });
    }
    hiss(k, { dur: 0.6, attack: 0.08, g: 0.3, filter: { type: 'lowpass', f: 420 } });
  },
  'base:pebble-toss': (k) => {
    mallet(k, vary(k, 330), 0, 0.55, 0.14);
    hiss(k, {
      dur: 0.2,
      attack: 0.05,
      g: 0.8,
      filter: { type: 'bandpass', f: 800, to: 2400, q: 1.5 },
    });
  },
  // Big swoosh before the clack.
  'base:shell-bash': (k) => {
    hiss(k, {
      dur: 0.22,
      attack: 0.12,
      g: 0.55,
      filter: { type: 'bandpass', f: 400, to: 2600, q: 1.8 },
    });
    mallet(k, 260, 0.17, 0.5, 0.18);
  },
  // Bicycle bell and a paper flutter.
  'base:snail-mail': (k) => {
    bell(k, 1568, 0, 0.22, 0.5);
    bell(k, 1568, 0.13, 0.22, 0.6);
    grains(k, 10, 0.35, 1500, 0.25, 1.5);
  },
};

/** Weapon ids with a bespoke launch design. */
export const WEAPON_SOUND_IDS: readonly string[] = Object.keys(DESIGNS);

/**
 * Schedules the launch sound of a weapon; unknown and mod weapons get a generic pop.
 * @param k the sound instance
 * @param weaponId weapon id
 */
export function launch(k: Kit, weaponId: string | undefined): void {
  const design = weaponId ? DESIGNS[weaponId] : undefined;
  if (design) design(k);
  else pop(k, 230);
}
