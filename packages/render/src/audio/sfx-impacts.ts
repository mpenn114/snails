/** Explosions, wet impacts, shell knocks and water. */
import { between, hiss, mallet, tone, vary, type Kit } from './kit.js';
import { bell } from './kit.js';
import { blastScale, shellTapHz } from './recipes.js';
import { GADGET_BLASTS } from './sfx-gadgets.js';

/** Falling clods and grit after a blast. */
function debris(k: Kit, size: number, g: number): void {
  const n = Math.round(10 + size * 10);
  for (let i = 0; i < n; i++) {
    const at = 0.12 + Math.pow(k.rand(), 1.6) * 0.9 * size;
    hiss(k, {
      at,
      dur: between(k, 0.02, 0.07),
      g: g * between(k, 0.08, 0.28),
      filter: { type: 'bandpass', f: between(k, 300, 2600), q: 3 },
    });
  }
}

/** The body of every blast: crack, pitched thump, sub drop, rumble and debris. */
function boom(k: Kit, size: number, g: number, bright: number): void {
  hiss(k, { dur: 0.05, g: 0.9 * g, attack: 0.001, filter: { type: 'highpass', f: 900 } });
  tone(k, { f: vary(k, 190 / size), to: 42, dur: 0.22 * size, g: 0.85 * g, wave: 'triangle' });
  tone(k, { f: 78 / size, to: 30, dur: 0.75 * size, g: 0.8 * g, hold: 0.08 });
  hiss(k, {
    dur: 0.8 * size,
    g: 0.75 * g,
    hold: 0.05,
    filter: { type: 'lowpass', f: bright, to: 140, q: 0.7 },
  });
  hiss(k, {
    at: 0.05,
    dur: 1.3 * size,
    attack: 0.1,
    g: 0.3 * g,
    filter: { type: 'lowpass', f: 260 },
  });
  debris(k, size, g);
}

/** Wet slime splat with bubbling tail. */
export function goo(k: Kit, g = 1): void {
  hiss(k, { dur: 0.25, g: 0.7 * g, filter: { type: 'lowpass', f: 2600, to: 260, q: 7 } });
  tone(k, { f: vary(k, 260), to: 70, dur: 0.22, g: 0.45 * g, vib: { rate: 30, depth: 0.25 } });
  for (let i = 0; i < 6; i++) {
    const f = between(k, 250, 700);
    tone(k, { at: 0.1 + i * 0.06 + k.rand() * 0.03, f, to: f * 2.1, dur: 0.045, g: 0.16 * g });
  }
}

/** Soft fungal puff with a dusty sparkle. */
export function sporePuff(k: Kit): void {
  hiss(k, { dur: 0.9, attack: 0.08, g: 0.45, filter: { type: 'lowpass', f: 2400, to: 300 } });
  tone(k, { f: 120, to: 55, dur: 0.3, g: 0.4 });
  for (let i = 0; i < 8; i++) {
    bell(k, between(k, 1800, 3600), 0.1 + i * 0.07, 0.035, 0.25);
  }
}

/** Salt spraying: a sizzling rattle. */
function saltBurst(k: Kit): void {
  for (let i = 0; i < 40; i++) {
    hiss(k, {
      at: Math.pow(k.rand(), 2) * 0.6,
      dur: 0.018,
      g: between(k, 0.15, 0.45),
      filter: { type: 'bandpass', f: between(k, 3500, 9000), q: 5 },
    });
  }
}

/**
 * Schedules an explosion, flavoured by the weapon.
 * @param k the sound instance
 * @param weaponId weapon that exploded
 * @param radius blast radius in metres
 */
export function explosion(k: Kit, weaponId: string | undefined, radius: number | undefined): void {
  const { size, gain } = blastScale(radius);
  if (weaponId === 'base:slime-grenade') {
    boom(k, size * 0.75, gain * 0.75, 1600);
    goo(k, gain);
  } else if (weaponId === 'base:salt-shaker') {
    boom(k, size * 0.6, gain * 0.7, 5000);
    saltBurst(k);
  } else if (weaponId === 'base:spore-cloud') {
    boom(k, size * 0.55, gain * 0.5, 1200);
    sporePuff(k);
  } else if (weaponId === 'base:dew-bomb') {
    boom(k, size * 0.7, gain * 0.65, 2200);
    splash(k, gain * 0.8);
  } else if (weaponId && weaponId in GADGET_BLASTS) {
    boom(k, size * 0.6, gain * 0.6, 2800);
    GADGET_BLASTS[weaponId]!(k);
  } else {
    boom(k, size, gain, weaponId === 'base:shell-drill' ? 4200 : 3000);
  }
}

/** Plunge, spray and bubbles. */
export function splash(k: Kit, g = 1): void {
  tone(k, { f: vary(k, 320), to: 90, dur: 0.2, g: 0.45 * g });
  hiss(k, {
    dur: 0.6,
    attack: 0.012,
    g: 0.55 * g,
    filter: { type: 'bandpass', f: 1800, to: 600, q: 0.7 },
  });
  hiss(k, { at: 0.06, dur: 0.7, attack: 0.1, g: 0.2 * g, filter: { type: 'highpass', f: 4000 } });
  for (let i = 0; i < 7; i++) {
    const f = between(k, 400, 900);
    tone(k, { at: 0.22 + i * 0.08 + k.rand() * 0.04, f, to: f * 1.9, dur: 0.05, g: 0.12 * g });
  }
}

/** Hollow knock on a shell; `g` scales it. */
export function shellKnock(k: Kit, material: string | undefined, g = 1): void {
  const f = vary(k, shellTapHz(material), 0.07);
  mallet(k, f, 0, 0.5 * g, 0.2);
  tone(k, { f: f * 2.76, dur: 0.07, g: 0.2 * g });
  hiss(k, { dur: 0.02, g: 0.35 * g, filter: { type: 'bandpass', f: f * 5, q: 2 } });
}

/** Cartoon melee bonk: a heavy knock and a wobbling spring. */
export function bonk(k: Kit): void {
  shellKnock(k, 'stone', 1.3);
  tone(k, { f: 150, to: 60, dur: 0.18, g: 0.7 });
  tone(k, { at: 0.04, f: 500, to: 260, dur: 0.3, g: 0.2, vib: { rate: 19, depth: 0.2 } });
}

/** Shell splitting. */
export function crack(k: Kit): void {
  for (let i = 0; i < 4; i++) {
    hiss(k, {
      at: i * 0.028 + k.rand() * 0.015,
      dur: 0.025,
      g: 0.6 - i * 0.1,
      filter: { type: 'highpass', f: 2500 },
    });
  }
  tone(k, { f: vary(k, 1500), to: 600, dur: 0.06, g: 0.2, wave: 'square' });
}
