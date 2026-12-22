import type { SimEvent } from '@snails/core';
import { describe, expect, it, vi } from 'vitest';
import { createEventCueMapper, cuesForEvent } from './event-cues.js';
import { blastScale, heartbeatIntervalMs, landScale, shellTapHz, CUE_IDS } from './recipes.js';
import {
  loadAudioSettings,
  muteFromQuery,
  parseAudioSettings,
  saveAudioSettings,
} from './settings.js';
import { fakeContext as fakeCtx } from './fake-context.js';
import { duckFor, soundFor } from './sounds.js';
import { WEAPON_SOUND_IDS } from './sfx-weapons.js';
import { renderCue } from './player.js';
import { createMixer, clipCurve, CEILING } from './mixer.js';
import { createFlights, flightKind, flightPitch } from './flight.js';
import { createVoicePool } from './voice-pool.js';
import { karplusStrong } from './buffers.js';
import { voicePitch, PHRASES, type VoiceMood } from './voices.js';
import { audioContextFactory, createSynth } from './synth.js';

const ev = (e: unknown): SimEvent => e as SimEvent;

describe('recipes', () => {
  it('scales explosions by radius', () => {
    expect(blastScale(10).size).toBeGreaterThan(blastScale(1).size);
    expect(blastScale(undefined)).toEqual(blastScale(2.5));
    expect(blastScale(-1)).toEqual(blastScale(2.5));
    expect(duckFor({ id: 'explosion', radius: 6 })!.amount).toBeGreaterThan(
      duckFor({ id: 'explosion', radius: 1 })!.amount,
    );
    expect(duckFor({ id: 'jump' })).toBeUndefined();
  });
  it('pitches shell taps by material', () => {
    expect(shellTapHz('crystal')).toBeGreaterThan(shellTapHz('stone'));
    expect(shellTapHz('nope')).toBe(shellTapHz(undefined));
  });
  it('builds every cue, every weapon launch and every voice', () => {
    const ctx = fakeCtx();
    const mixer = createMixer(ctx.ac);
    for (const id of CUE_IDS) {
      expect(renderCue(ctx.ac, mixer, { id }, 0).end, id).toBeGreaterThan(0);
    }
    for (const weaponId of [...WEAPON_SOUND_IDS, 'mod:unknown']) {
      expect(renderCue(ctx.ac, mixer, { id: 'fire', weaponId }, 0).end).toBeGreaterThan(0);
    }
    for (const mood of Object.keys(PHRASES) as VoiceMood[]) {
      expect(renderCue(ctx.ac, mixer, { id: 'voice', mood, snailId: 'x' }, 0).end).toBeGreaterThan(
        0,
      );
    }
    expect(WEAPON_SOUND_IDS.length).toBeGreaterThanOrEqual(11);
    expect(soundFor('voice').bus).toBe('voice');
  });
  it('gives each snail a stable voice', () => {
    expect(voicePitch('a')).toBe(voicePitch('a'));
    expect(voicePitch('a')).not.toBe(voicePitch('b'));
    expect(voicePitch(undefined)).toBeGreaterThanOrEqual(220);
  });
  it('heartbeat speeds up as health falls', () => {
    expect(heartbeatIntervalMs(50)).toBeNull();
    expect(heartbeatIntervalMs(0)).toBeNull();
    expect(heartbeatIntervalMs(5)!).toBeLessThan(heartbeatIntervalMs(25)!);
  });
});

describe('movement and pickup cues', () => {
  it('maps jumps, landings, crates, research and water', () => {
    expect(cuesForEvent(ev({ type: 'snailJumped', air: false }))).toEqual([{ id: 'jump' }]);
    expect(cuesForEvent(ev({ type: 'snailJumped', air: true }))).toEqual([{ id: 'airJump' }]);
    expect(cuesForEvent(ev({ type: 'snailLanded', impactSpeed: 1 }))).toEqual([]);
    expect(cuesForEvent(ev({ type: 'snailLanded', impactSpeed: 9 }))).toEqual([
      { id: 'land', impact: 9 },
    ]);
    expect(cuesForEvent(ev({ type: 'crateLanded' }))).toEqual([{ id: 'crateLand' }]);
    expect(cuesForEvent(ev({ type: 'crateCollected' }))).toEqual([{ id: 'cratePickup' }]);
    expect(cuesForEvent(ev({ type: 'crateDestroyed', reason: 'water' }))).toEqual([
      { id: 'splash' },
    ]);
    expect(cuesForEvent(ev({ type: 'crateDestroyed', reason: 'explosion' }))).toEqual([
      { id: 'crateBreak' },
    ]);
    expect(cuesForEvent(ev({ type: 'researchStarted' }))).toEqual([{ id: 'researchStart' }]);
  });
  it('scales the landing thud with impact', () => {
    expect(landScale(undefined)).toBe(0);
    expect(landScale(100)).toBe(1);
    expect(landScale(9)).toBeGreaterThan(landScale(4));
  });
  it('maps hazards, melee and areas', () => {
    const ids = (e: unknown) => cuesForEvent(ev(e)).map((c) => c.id);
    expect(ids({ type: 'meleeStruck' })).toEqual(['bonk']);
    expect(ids({ type: 'suddenDeathStarted' })).toEqual(['siren']);
    expect(ids({ type: 'waterRose' })).toEqual(['waterRise']);
    expect(ids({ type: 'areaCreated', kind: 'base:spore-cloud' })).toEqual(['sporePuff']);
    expect(ids({ type: 'areaCreated', kind: 'base:puddle' })).toEqual(['goo']);
    expect(ids({ type: 'crateCollected', healed: 20 })).toEqual(['cratePickup', 'heal']);
    expect(ids({ type: 'matchEnded', status: 'draw' })).toEqual(['defeat']);
  });
});

describe('expansion weapons and hazards', () => {
  it('has a launch design for every new weapon and maps the new events', () => {
    for (const w of 'lettuce-wall dew-whirl pepper-sneeze seed-pod-mine conker-splitter acid-rain egg-timer frost-lettuce salt-lamp swap-slug'.split(
      ' ',
    )) {
      expect(WEAPON_SOUND_IDS, w).toContain(`base:${w}`);
    }
    const ids = (e: unknown) => cuesForEvent(ev(e)).map((c) => c.id);
    expect(ids({ type: 'meleeStruck', weaponId: 'base:pepper-sneeze' })).toEqual(['sneeze']);
    expect(ids({ type: 'objectTriggered', kind: 'barrel' })).toEqual(['barrelHiss']);
    expect(ids({ type: 'objectTriggered', kind: 'mine' })).toEqual(['mineBeep']);
    expect(ids({ type: 'objectRemoved', kind: 'barrel', reason: 'exploded' })).toEqual([
      'barrelBurst',
    ]);
    expect(ids({ type: 'mushroomBounced' })).toEqual(['boing']);
    expect(ids({ type: 'snailJumped', flip: true })).toEqual(['backflip']);
    expect(ids({ type: 'snailShelled' })).toEqual(['retreat']);
    expect(ids({ type: 'snailRespawned' })).toEqual(['hatch']);
    expect(ids({ type: 'scheduledCreated', weaponId: 'base:egg-timer' })).toEqual(['eggStick']);
    expect(ids({ type: 'areaCreated', kind: 'base:acid-cloud' })).toEqual(['acidCloud']);
  });
});

describe('event cues', () => {
  it('maps events', () => {
    expect(cuesForEvent(ev({ type: 'projectileFired', weaponId: 'w' }))).toEqual([
      { id: 'fire', weaponId: 'w' },
    ]);
    expect(cuesForEvent(ev({ type: 'explosion', weaponId: 'w', radius: 3 }))[0]).toMatchObject({
      id: 'explosion',
      radius: 3,
    });
    expect(cuesForEvent(ev({ type: 'snailDied' }))).toEqual([{ id: 'death' }]);
    expect(cuesForEvent(ev({ type: 'snailDrowned' }))).toEqual([{ id: 'splash' }]);
    expect(cuesForEvent(ev({ type: 'turnStarted', teamId: 't' }))).toEqual([{ id: 'turnStart' }]);
    expect(cuesForEvent(ev({ type: 'turnStarted', teamId: null }))).toEqual([]);
    expect(cuesForEvent(ev({ type: 'hillScored' }))).toEqual([{ id: 'hillScored' }]);
    expect(cuesForEvent(ev({ type: 'researchCompleted' }))).toEqual([{ id: 'researchComplete' }]);
    expect(cuesForEvent(ev({ type: 'matchEnded', status: 'won' }))).toEqual([{ id: 'victory' }]);
    expect(cuesForEvent(ev({ type: 'matchEnded', status: 'playing' }))).toEqual([]);
    expect(cuesForEvent(ev({ type: 'tick' }))).toEqual([]);
  });
  it('plays crack only when crossing a threshold', () => {
    const dmg = (amount: number, remaining: number) =>
      cuesForEvent(ev({ type: 'snailDamaged', amount, remaining }));
    expect(dmg(10, 80).map((c) => c.id)).toEqual(['hurt']);
    expect(dmg(20, 60).map((c) => c.id)).toEqual(['hurt', 'crack']);
    expect(dmg(50, 0).map((c) => c.id)).toEqual(['hurt']);
  });
  it('matches crack cues to the crack state of the snail max health', () => {
    const e = ev({ type: 'snailDamaged', snailId: 's', amount: 20, remaining: 130 });
    expect(cuesForEvent(e, { maxHealthOf: () => 200 }).map((c) => c.id)).toEqual(['hurt']);
    expect(cuesForEvent(e, { maxHealthOf: () => 180 }).map((c) => c.id)).toEqual(['hurt', 'crack']);
  });
  it('uses material for shell hits', () => {
    const m = createEventCueMapper({
      materialOf: (id) => (id === 'c' ? 'crystal' : id === 's' ? 'stone' : undefined),
    });
    const hit = (snailId?: string) => m.map([ev({ type: 'projectileHit', snailId })]);
    expect(hit('c')[0]!.id).toBe('crystalChime');
    expect(hit('s')[0]).toEqual({ id: 'shellTap', material: 'stone' });
    expect(hit('x')[0]).toEqual({ id: 'shellTap' });
    expect(hit()).toEqual([]);
  });
});

describe('settings', () => {
  it('parses defensively', () => {
    expect(parseAudioSettings(null)).toEqual({ muted: false, volume: 0.8 });
    expect(parseAudioSettings('{bad')).toEqual({ muted: false, volume: 0.8 });
    expect(parseAudioSettings('5')).toEqual({ muted: false, volume: 0.8 });
    expect(parseAudioSettings('{"muted":true,"volume":4}')).toEqual({ muted: true, volume: 1 });
    expect(parseAudioSettings('{"volume":"x"}').volume).toBe(0.8);
  });
  it('survives storage errors and round-trips', () => {
    const boom = (): never => {
      throw new Error('x');
    };
    const bad = { getItem: boom, setItem: boom };
    expect(loadAudioSettings(bad).volume).toBe(0.8);
    expect(() => saveAudioSettings(bad, { muted: true, volume: 0.1 })).not.toThrow();
    let v = '';
    const ok = {
      getItem: () => v,
      setItem: (_k: string, s: string) => {
        v = s;
      },
    };
    saveAudioSettings(ok, { muted: true, volume: 0.3 });
    expect(loadAudioSettings(ok)).toEqual({ muted: true, volume: 0.3 });
    expect(loadAudioSettings(undefined).muted).toBe(false);
  });
  it('keeps bus volumes when a caller only saves master settings', () => {
    let v = '{"volume":1,"levels":{"music":0.2,"sfx":9,"voice":"x"}}';
    const store = {
      getItem: () => v,
      setItem: (_k: string, s: string) => {
        v = s;
      },
    };
    expect(loadAudioSettings(store).levels).toEqual({ music: 0.2, sfx: 1 });
    saveAudioSettings(store, { muted: false, volume: 0.5 });
    expect(loadAudioSettings(store)).toEqual({
      muted: false,
      volume: 0.5,
      levels: { music: 0.2, sfx: 1 },
    });
  });
  it('reads the mute query', () => {
    expect(muteFromQuery('?mute=1')).toBe(true);
    expect(muteFromQuery('?mute=true')).toBe(true);
    expect(muteFromQuery('?mute=0')).toBe(false);
    expect(muteFromQuery('')).toBe(false);
  });
});

describe('synth', () => {
  it('no-ops without WebAudio', () => {
    const s = createSynth({ createContext: undefined });
    s.unlock();
    s.play({ id: 'fire' });
    s.startMusic();
    s.startAmbience();
    s.syncFlights([]);
    expect(s.isUnlocked()).toBe(false);
    s.dispose();
  });
  it('plays after unlock, respects mute, volume and the voice cap', () => {
    const ctx = fakeCtx('suspended');
    const s = createSynth({ createContext: () => ctx.ac, maxVoices: 3 });
    s.play({ id: 'fire' });
    expect(ctx.count('Oscillator')).toBe(0);
    s.unlock();
    ctx.state = 'running';
    for (let i = 0; i < 6; i++) s.play({ id: 'explosion', radius: 3 });
    s.play({ id: 'victory' });
    expect(s.voices()).toBeLessThanOrEqual(3);
    s.setVolume(2);
    expect(s.getVolume()).toBe(1);
    s.setMuted(true);
    const n = ctx.count('Oscillator');
    s.play({ id: 'fire' });
    expect(ctx.count('Oscillator')).toBe(n);
    s.dispose();
    expect(ctx.closed).toBe(true);
  });
  it('runs music and ambience only while audible, and follows the mood', () => {
    vi.useFakeTimers();
    const ctx = fakeCtx();
    const s = createSynth({ createContext: () => ctx.ac });
    s.unlock();
    s.setMuted(true);
    s.startMusic();
    expect(ctx.count('Oscillator')).toBe(0);
    s.setMuted(false);
    s.startAmbience();
    vi.advanceTimersByTime(200);
    const first = ctx.count('Oscillator');
    expect(first).toBeGreaterThan(0);
    s.setMood('sudden');
    ctx.time = 10;
    vi.advanceTimersByTime(200);
    expect(ctx.count('Oscillator')).toBeGreaterThan(first);
    s.stopMusic();
    s.stopAmbience();
    expect(vi.getTimerCount()).toBe(0);
    s.dispose();
    vi.useRealTimers();
  });
  it('swallows synthesis errors and rate-limits frequent cues', () => {
    const ctx = fakeCtx();
    const s = createSynth({ createContext: () => ctx.ac });
    s.unlock();
    s.play({ id: 'squelch' });
    const n = ctx.count('BufferSource');
    s.play({ id: 'squelch' });
    expect(ctx.count('BufferSource')).toBe(n);
    ctx.broken = true;
    expect(() => s.play({ id: 'fire' })).not.toThrow();
    s.dispose();
  });
  it('builds a factory from prefixed constructors', () => {
    expect(audioContextFactory({})).toBeUndefined();
    const W = vi.fn();
    audioContextFactory({ webkitAudioContext: W as never })?.();
    expect(W).toHaveBeenCalled();
  });
});

describe('mix safety', () => {
  it('never lets the final stage exceed the ceiling', () => {
    const curve = clipCurve();
    expect(Math.max(...curve)).toBeLessThanOrEqual(CEILING);
    expect(Math.min(...curve)).toBeGreaterThanOrEqual(-CEILING);
    expect(curve[1024]).toBeCloseTo(0);
  });
  it('steals only quieter-priority voices', () => {
    const pool = createVoicePool(1);
    const kill = vi.fn();
    expect(pool.admit(5, 0)).toBe(true);
    pool.add({ priority: 5, end: 10, kill });
    expect(pool.admit(3, 1)).toBe(false);
    expect(pool.admit(9, 1)).toBe(true);
    expect(kill).toHaveBeenCalled();
    pool.add({ priority: 9, end: 2, kill });
    expect(pool.count(3)).toBe(0);
  });
  it('plucks a string at the requested period without DC', () => {
    const out = new Float32Array(4000);
    karplusStrong(out, 100, 0.5);
    let sum = 0;
    let peak = 0;
    for (const v of out) {
      sum += v;
      peak = Math.max(peak, Math.abs(v));
    }
    expect(peak).toBeLessThanOrEqual(1.001);
    expect(Math.abs(sum / out.length)).toBeLessThan(0.02);
  });
  it('follows projectiles with one loop each', () => {
    expect(flightKind('base:radula-missile')).toBe('rocket');
    expect(flightPitch('whistle', { vy: 10, speed: 10 })).toBeGreaterThan(
      flightPitch('whistle', { vy: -10, speed: 10 }),
    );
    const ctx = fakeCtx();
    const f = createFlights(ctx.ac, createMixer(ctx.ac), 2);
    const s = (id: string) => ({ id, weaponId: 'base:dew-bomb', pan: 0, vy: 0, speed: 5 });
    f.sync([s('a'), s('b'), s('c')]);
    f.sync([s('a'), s('b')]);
    const n = ctx.count('Oscillator');
    expect(n).toBe(4);
    f.stopAll();
  });
});
