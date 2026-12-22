import type { BranchColumn, TechCard } from './research-model';

/** Vertical distance between tiers in CSS px. */
export const ROW_PX = 98;
/** Distance from a node's top to the centre of its round icon. */
export const NODE_CENTRE_PX = 34;

/** A node placed on the tree: `x` is the horizontal position in percent of the branch panel. */
export interface PlacedNode {
  card: TechCard;
  x: number;
  row: number;
}

/** A prerequisite connector between two placed nodes. */
export interface TreeLink {
  from: PlacedNode;
  to: PlacedNode;
}

/** Layout of one branch panel. */
export interface BranchLayout {
  nodes: PlacedNode[];
  links: TreeLink[];
  rows: number;
}

/** Lane centres for one or two nodes of a tier. */
const LANES = [27, 73] as const;

/** Lane of each card of one tier: children go under their parent when the lane is free. */
function lanes(cards: readonly TechCard[], placed: ReadonlyMap<string, PlacedNode>): number[] {
  if (cards.length === 1) {
    const parent = placed.get(cards[0]?.prerequisites[0] ?? '');
    return [parent ? parent.x : 50];
  }
  const taken = new Set<number>();
  const wished = cards.map((c) => {
    const x = placed.get(c.prerequisites[0] ?? '')?.x;
    if (x === undefined || taken.has(x) || !(LANES as readonly number[]).includes(x)) return null;
    taken.add(x);
    return x;
  });
  return wished.map((x) => {
    if (x !== null) return x;
    const free = LANES.find((l) => !taken.has(l)) ?? LANES[0];
    taken.add(free);
    return free;
  });
}

/** Places the cards of one branch in tier rows and lists the prerequisite links. */
export function layoutBranch(column: BranchColumn): BranchLayout {
  const tiers = [...new Set(column.cards.map((c) => c.tier))].sort((a, b) => a - b);
  const placed = new Map<string, PlacedNode>();
  tiers.forEach((tier, row) => {
    const cards = column.cards.filter((c) => c.tier === tier);
    const xs = lanes(cards, placed);
    cards.forEach((card, i) => placed.set(card.id, { card, x: xs[i] ?? 50, row }));
  });
  const nodes = [...placed.values()];
  const links = nodes.flatMap((to) =>
    to.card.prerequisites.flatMap((id) => {
      const from = placed.get(id);
      return from ? [{ from, to }] : [];
    }),
  );
  return { nodes, links, rows: tiers.length };
}
