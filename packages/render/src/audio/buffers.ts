/** Pure sample-buffer generators (noise, plucked string, reverb impulse) with per-context caches. */

const noiseCache = new WeakMap<object, AudioBuffer>();
const pluckCache = new WeakMap<object, Map<string, AudioBuffer>>();

/** Seconds of looping white noise shared by every noise voice. */
export const NOISE_SECONDS = 2;

/**
 * Two seconds of white noise, generated once per context.
 * @param ac context
 */
export function noiseBufferFor(ac: BaseAudioContext): AudioBuffer {
  const hit = noiseCache.get(ac);
  if (hit) return hit;
  const len = Math.max(1, Math.floor(ac.sampleRate * NOISE_SECONDS));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noiseCache.set(ac, buf);
  return buf;
}

/**
 * Karplus-Strong plucked string into `out` (peak about 1).
 * @param out destination samples
 * @param period delay-line length in samples (at least 2)
 * @param bright 0 (soft, nylon) .. 1 (bright, wire)
 * @param rand random source
 */
export function karplusStrong(
  out: Float32Array,
  period: number,
  bright: number,
  rand: () => number = Math.random,
): void {
  const n = Math.max(2, Math.floor(period));
  const line = new Float32Array(n);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const w = rand() * 2 - 1;
    prev = prev + (w - prev) * (0.25 + 0.75 * bright);
    line[i] = prev;
  }
  let mean = 0;
  for (let i = 0; i < n; i++) mean += line[i]! / n;
  let peak = 1e-6;
  for (let i = 0; i < n; i++) {
    line[i] = line[i]! - mean;
    peak = Math.max(peak, Math.abs(line[i]!));
  }
  const damp = 0.994 + 0.0045 * bright;
  for (let i = 0; i < out.length; i++) {
    const j = i % n;
    const v = line[j]!;
    out[i] = v / peak;
    line[j] = damp * 0.5 * (v + line[(j + 1) % n]!);
  }
  const fade = Math.min(out.length, 400);
  for (let i = 0; i < fade; i++) out[out.length - 1 - i]! *= i / fade;
}

/**
 * Cached pluck sample for a pitch. Returns the buffer and the playback rate that tunes it exactly.
 * @param ac context
 * @param freq pitch in Hz
 * @param bright brightness 0..1
 */
export function pluckBuffer(
  ac: BaseAudioContext,
  freq: number,
  bright: number,
): { buffer: AudioBuffer; rate: number } {
  const period = Math.max(2, Math.floor(ac.sampleRate / Math.max(20, freq)));
  // The averaging filter adds half a sample of delay, so the loop is period + 0.5 long.
  const rate = (freq * (period + 0.5)) / ac.sampleRate;
  let cache = pluckCache.get(ac);
  if (!cache) pluckCache.set(ac, (cache = new Map()));
  const key = `${period}:${bright.toFixed(1)}`;
  let buffer = cache.get(key);
  if (!buffer) {
    buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.4), ac.sampleRate);
    karplusStrong(buffer.getChannelData(0), period, bright);
    cache.set(key, buffer);
  }
  return { buffer, rate };
}

/**
 * Stereo exponentially decaying, progressively darker noise: a small-garden reverb impulse.
 * @param ac context
 * @param seconds tail length
 */
export function impulseResponse(ac: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / len;
      const k = 0.8 - 0.65 * t;
      low += (Math.random() * 2 - 1 - low) * k;
      d[i] = low * Math.pow(1 - t, 3);
    }
  }
  return buf;
}
