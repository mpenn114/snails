import { describe, expect, it } from 'vitest';
import { Announcer } from './announcer';
import { LINES } from './announcer-lines';
import { SITUATIONS } from './tracker-types';

describe('announcer', () => {
  it('has at least ten unique lines per situation', () => {
    for (const s of SITUATIONS) {
      expect(new Set(LINES[s]).size).toBeGreaterThanOrEqual(10);
    }
  });

  it('uses every line once before repeating, never twice in a row', () => {
    let x = 0.13;
    const a = new Announcer(() => (x = (x * 7.31) % 1));
    const n = LINES.miss.length;
    const seen: string[] = [];
    for (let i = 0; i < n * 3; i++) seen.push(a.line('miss', 'Gary'));
    for (let k = 0; k < 3; k++) expect(new Set(seen.slice(k * n, (k + 1) * n)).size).toBe(n);
    seen.slice(1).forEach((line, i) => expect(line).not.toBe(seen[i]));
  });

  it('fills the name in', () => {
    const a = new Announcer(() => 0);
    for (let i = 0; i < LINES.selfHit.length; i++) {
      expect(a.line('selfHit', 'Gary')).not.toContain('{snail}');
    }
  });
});
