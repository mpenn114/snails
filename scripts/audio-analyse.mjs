// Level statistics, WAV encoding and a spectrogram PNG for the audio preview (no dependencies).
import { deflateSync } from 'node:zlib';

/** One biquad pass (direct form I). */
function biquad(x, b0, b1, b2, a1, a2) {
  const y = new Float32Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
}

/** BS.1770 K-weighting (48 kHz coefficients, close enough at 44.1 kHz for comparisons). */
const kWeight = (x) =>
  biquad(
    biquad(x, 1.53512486, -2.69169619, 1.19839281, -1.69065929, 0.73248077),
    1,
    -2,
    1,
    -1.99004745,
    0.99007225,
  );

/** Loudness of the loudest 400 ms window and the gated programme loudness, in LUFS. */
function loudness(channels, rate) {
  const weighted = channels.map(kWeight);
  const size = Math.floor(rate * 0.4);
  const blocks = [];
  for (let at = 0; at + size <= weighted[0].length; at += size / 4) {
    let sum = 0;
    for (const c of weighted) for (let i = at; i < at + size; i++) sum += c[i | 0] ** 2;
    blocks.push(sum / size);
  }
  const lufs = (p) => -0.691 + 10 * Math.log10(p + 1e-12);
  const gated = blocks.filter((p) => lufs(p) > -60);
  const mean = gated.reduce((a, b) => a + b, 0) / Math.max(1, gated.length);
  return { max: lufs(Math.max(...blocks)), integrated: lufs(mean) };
}

function wavBytes(channels, rate) {
  const n = channels[0].length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 2; c++) {
      buf.writeInt16LE(
        Math.round(Math.max(-1, Math.min(1, channels[c][i])) * 32767),
        44 + i * 4 + c * 2,
      );
    }
  }
  return buf;
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(ang * k);
        const s = Math.sin(ang * k);
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * c - im[b] * s;
        const ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  let c = 0xffffffff;
  for (const byte of body) c = crcTable[(c ^ byte) & 255] ^ (c >>> 8);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE((c ^ 0xffffffff) >>> 0, out.length - 4);
  return out;
}

/** 900x380 image: waveform strip above a log-frequency (40 Hz .. 16 kHz) spectrogram. */
function picture(mono, rate) {
  const W = 900;
  const H = 380;
  const WAVE = 80;
  const N = 2048;
  const px = Buffer.alloc((W * 3 + 1) * H);
  const set = (x, y, r, g, b) => px.set([r, g, b], y * (W * 3 + 1) + 1 + x * 3);
  const step = mono.length / W;
  for (let x = 0; x < W; x++) {
    let peak = 0;
    for (let i = Math.floor(x * step); i < (x + 1) * step; i++)
      peak = Math.max(peak, Math.abs(mono[i] ?? 0));
    const h = Math.round(peak * (WAVE / 2 - 1));
    for (let y = WAVE / 2 - h; y <= WAVE / 2 + h; y++) set(x, y, 120, 220, 140);
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    const start = Math.floor(x * step) - N / 2;
    for (let i = 0; i < N; i++)
      re[i] = (mono[start + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    fft(re, im);
    for (let y = WAVE; y < H; y++) {
      const f = 40 * Math.pow(400, 1 - (y - WAVE) / (H - WAVE));
      const bin = Math.round((f * N) / rate);
      const db = 20 * Math.log10(Math.hypot(re[bin], im[bin]) / (N / 4) + 1e-9);
      const v = Math.max(0, Math.min(1, (db + 80) / 70));
      set(
        x,
        y,
        Math.round(255 * Math.min(1, v * 1.6)),
        Math.round(255 * v * v),
        Math.round(200 * Math.sin(Math.PI * v)),
      );
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W, 0);
  head.writeUInt32BE(H, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(px)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Statistics, WAV bytes and spectrogram PNG of a stereo render. */
export function analyse(channels, rate) {
  let peak = 0;
  let sum = 0;
  let bad = 0;
  let last = 0;
  const mono = new Float32Array(channels[0].length);
  for (let i = 0; i < mono.length; i++) {
    mono[i] = (channels[0][i] + channels[1][i]) / 2;
    for (const c of channels) {
      const v = c[i];
      if (!Number.isFinite(v)) bad++;
      peak = Math.max(peak, Math.abs(v));
    }
    sum += mono[i];
    if (Math.abs(mono[i]) > 0.003) last = i;
  }
  const l = loudness(channels, rate);
  return {
    stats: {
      peak: +peak.toFixed(3),
      dc: +(sum / mono.length).toFixed(4),
      bad,
      maxLufs: +l.max.toFixed(1),
      lufs: +l.integrated.toFixed(1),
      length: +(last / rate).toFixed(2),
    },
    wav: wavBytes(channels, rate),
    png: picture(mono, rate),
  };
}
