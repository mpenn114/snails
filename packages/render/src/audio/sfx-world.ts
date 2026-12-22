/** Movement, crates, hazards and snail-body sounds. */
import { bell, between, hiss, mallet, tone, vary, type Kit } from './kit.js';
import { landScale } from './recipes.js';

/** Springy boing. */
export function jump(k: Kit, air: boolean): void {
  const f = vary(k, air ? 340 : 190);
  tone(k, { f, to: f * 2.4, dur: 0.2, g: 0.55, vib: { rate: 24, depth: 0.09 } });
  tone(k, { f: f * 2, to: f * 4.8, dur: 0.12, g: 0.08, wave: 'triangle' });
  hiss(k, { dur: 0.08, g: 0.15, filter: { type: 'bandpass', f: air ? 2600 : 1300, q: 1 } });
}

/** Thud with a squish, scaled by impact speed. */
export function land(k: Kit, impact: number | undefined): void {
  const s = landScale(impact);
  tone(k, { f: vary(k, 150 - s * 50), to: 42, dur: 0.12 + s * 0.16, g: 0.45 + s * 0.5 });
  hiss(k, {
    dur: 0.08 + s * 0.14,
    g: 0.3 + s * 0.35,
    filter: { type: 'lowpass', f: 500 + s * 700 },
  });
  hiss(k, {
    at: 0.03,
    dur: 0.09,
    g: 0.1 + s * 0.15,
    filter: { type: 'bandpass', f: 900, to: 300, q: 5 },
  });
}

/** One wet crawl step; subtle by design. */
export function squelch(k: Kit): void {
  const f = vary(k, 620, 0.3);
  hiss(k, { dur: 0.13, attack: 0.03, g: 0.4, filter: { type: 'bandpass', f, to: f * 0.4, q: 6 } });
  tone(k, { f: vary(k, 170, 0.2), to: 95, dur: 0.08, g: 0.14 });
}

/** Parachute whistle and a little chime. */
export function crateSpawn(k: Kit): void {
  tone(k, { f: 1500, to: 700, dur: 0.7, g: 0.08, attack: 0.1, vib: { rate: 6, depth: 0.02 } });
  [784, 988, 1175].forEach((f, i) => bell(k, f, i * 0.09, 0.13, 0.5));
}

/** Wooden box hitting the ground. */
export function crateLand(k: Kit): void {
  mallet(k, vary(k, 180), 0, 0.55, 0.16);
  mallet(k, vary(k, 240), 0.07, 0.25, 0.12);
  tone(k, { f: 110, to: 50, dur: 0.18, g: 0.5 });
  hiss(k, { dur: 0.15, g: 0.25, filter: { type: 'lowpass', f: 1100 } });
}

/** Box smashed to splinters. */
export function crateBreak(k: Kit): void {
  for (let i = 0; i < 7; i++) {
    mallet(k, between(k, 180, 600), Math.pow(k.rand(), 1.5) * 0.25, 0.22, 0.1);
  }
  hiss(k, { dur: 0.2, g: 0.5, filter: { type: 'bandpass', f: 1600, q: 1 } });
}

/** Rising bubbly arpeggio. */
export function heal(k: Kit): void {
  [523, 659, 784, 1047, 1319].forEach((f, i) => {
    tone(k, { at: i * 0.07, f, to: f * 1.02, dur: 0.35, g: 0.16, attack: 0.02 });
    bell(k, f * 2, i * 0.07 + 0.02, 0.05, 0.4);
  });
  hiss(k, { dur: 0.8, attack: 0.3, g: 0.07, filter: { type: 'highpass', f: 6000 } });
}

/** Radar-like warning pips for delayed effects. */
export function incoming(k: Kit): void {
  for (const at of [0, 0.16, 0.32]) {
    tone(k, { at, f: 1180, dur: 0.09, g: 0.18, wave: 'triangle', hold: 0.04 });
  }
}

/** Sudden death: a two-cycle hand-cranked siren. */
export function siren(k: Kit): void {
  for (const at of [0, 1.1]) {
    for (const d of [1, 1.5]) {
      tone(k, {
        at,
        wave: 'sawtooth',
        f: 330 * d,
        to: 660 * d,
        sweep: 0.55,
        dur: 1.15,
        attack: 0.15,
        hold: 0.75,
        g: 0.14 / d,
        filter: { type: 'lowpass', f: 2200 },
      });
    }
  }
  tone(k, { f: 55, to: 45, dur: 2.2, g: 0.2, attack: 0.2, hold: 1.4 });
}

/** Water surging upwards. */
export function waterRise(k: Kit): void {
  hiss(k, { dur: 2, attack: 0.7, g: 0.45, filter: { type: 'lowpass', f: 250, to: 1500, q: 1.5 } });
  for (let i = 0; i < 16; i++) {
    const f = between(k, 180, 600);
    tone(k, { at: 0.2 + k.rand() * 1.4, f, to: f * 2, dur: 0.07, g: 0.12 });
  }
}

/** Lub-dub. */
export function heartbeat(k: Kit): void {
  tone(k, { f: 78, to: 42, dur: 0.16, g: 0.6, attack: 0.012 });
  tone(k, { at: 0.18, f: 66, to: 38, dur: 0.18, g: 0.42, attack: 0.012 });
}

/** Rubbery rope snap. */
export function ropeTwang(k: Kit): void {
  tone(k, { f: vary(k, 220), to: 160, dur: 0.4, g: 0.3, vib: { rate: 26, depth: 0.25 } });
  hiss(k, { dur: 0.04, g: 0.4, filter: { type: 'bandpass', f: 2500, q: 2 } });
}
