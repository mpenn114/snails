import { describe, expect, it } from 'vitest';
import { declutterLabels, type LabelBox } from './label-declutter.js';

const box = (id: string, x: number, y: number, distance: number): LabelBox => ({
  id,
  x,
  y,
  width: 0.2,
  height: 0.05,
  distance,
});

describe('declutterLabels', () => {
  it('leaves separated labels untouched', () => {
    const r = declutterLabels([box('a', 0, 0, 5), box('b', 0.5, 0, 6)]);
    expect(r.every((p) => !p.hidden && p.offsetY === 0)).toBe(true);
  });

  it('shifts the farther of two overlapping labels up', () => {
    const r = declutterLabels([box('far', 0, 0, 20), box('near', 0.05, 0, 5)]);
    expect(r[0]).toEqual({ id: 'far', hidden: false, offsetY: 0.05 });
    expect(r[1]).toEqual({ id: 'near', hidden: false, offsetY: 0 });
  });

  it('hides labels when no slot is free', () => {
    const boxes = [0, 1, 2, 3, 4].map((i) => box(`s${i}`, 0, 0, i + 1));
    const r = declutterLabels(boxes, 3);
    expect(r.map((p) => p.hidden)).toEqual([false, false, false, false, true]);
  });
});

describe('declutterLabels packed cases', () => {
  const overlap = (a: LabelBox, ao: number, b: LabelBox, bo: number): boolean =>
    Math.abs(a.x - b.x) * 2 < a.width + b.width &&
    Math.abs(a.y + ao - (b.y + bo)) * 2 < a.height + b.height;

  it('never leaves two visible labels overlapping in a tight cluster', () => {
    const boxes: LabelBox[] = Array.from({ length: 8 }, (_, i) => ({
      id: `s${i}`,
      x: (i % 3) * 0.04,
      y: (i % 2) * 0.02,
      width: 0.15,
      height: 0.05,
      distance: 5 + i,
    }));
    const r = declutterLabels(boxes);
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        if (r[i]!.hidden || r[j]!.hidden) continue;
        expect(overlap(boxes[i]!, r[i]!.offsetY, boxes[j]!, r[j]!.offsetY)).toBe(false);
      }
  });

  it('gives a high-priority label its spot even when farther', () => {
    const r = declutterLabels([
      { ...box('active', 0, 0, 30), height: 0.1, priority: 1 },
      box('near', 0.02, 0, 3),
    ]);
    expect(r[0]).toEqual({ id: 'active', hidden: false, offsetY: 0 });
    expect(r[1]!.offsetY).toBeGreaterThan(0);
  });
});
