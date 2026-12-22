/** A minimal stand-in AudioContext for tests: counts nodes, accepts every parameter call. */

/** The controllable fake. */
export interface FakeContext {
  ac: AudioContext;
  state: string;
  time: number;
  /** Makes node creation throw, to exercise error handling. */
  broken: boolean;
  closed: boolean;
  /** Nodes created by `create<Kind>`. */
  count(kind: string): number;
}

const param = (): object => ({
  value: 0,
  setValueAtTime: () => undefined,
  linearRampToValueAtTime: () => undefined,
  exponentialRampToValueAtTime: () => undefined,
  setTargetAtTime: () => undefined,
  cancelScheduledValues: () => undefined,
});

const node = (): object => ({
  connect: (n: unknown) => n,
  disconnect: () => undefined,
  start: () => undefined,
  stop: () => undefined,
  gain: param(),
  frequency: param(),
  Q: param(),
  pan: param(),
  playbackRate: param(),
  threshold: param(),
  knee: param(),
  ratio: param(),
  attack: param(),
  release: param(),
});

const KINDS = [
  'Oscillator',
  'Gain',
  'BiquadFilter',
  'BufferSource',
  'DynamicsCompressor',
  'WaveShaper',
  'Convolver',
  'StereoPanner',
];

/**
 * Creates a fake context.
 * @param state initial `state`
 */
export function fakeContext(state = 'running'): FakeContext {
  const counts = new Map<string, number>();
  const fake: FakeContext = {
    ac: undefined as unknown as AudioContext,
    state,
    time: 0,
    broken: false,
    closed: false,
    count: (kind) => counts.get(kind) ?? 0,
  };
  const ac: Record<string, unknown> = {
    sampleRate: 1000,
    destination: {},
    resume: async () => undefined,
    close: async () => void (fake.closed = true),
    createBuffer: (_channels: number, length: number) => {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
  };
  for (const kind of KINDS) {
    ac[`create${kind}`] = () => {
      if (fake.broken) throw new Error('broken');
      counts.set(kind, fake.count(kind) + 1);
      return node();
    };
  }
  Object.defineProperty(ac, 'state', { get: () => fake.state });
  Object.defineProperty(ac, 'currentTime', { get: () => fake.time });
  fake.ac = ac as unknown as AudioContext;
  return fake;
}
