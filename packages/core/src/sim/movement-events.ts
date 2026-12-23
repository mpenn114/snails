/** Events announced by snail movement. */

/** A snail launched itself into a jump (`air` for an extra mid-air jump). */
export interface SnailJumpedEvent {
  type: 'snailJumped';
  /** True for a backflip. */
  flip?: boolean;
  snailId: string;
  air: boolean;
}

/** A crawling snail refused to go on: the face ahead is too steep, or a deadly drop. */
export interface ClimbBlockedEvent {
  type: 'climbBlocked';
  snailId: string;
  reason: 'wall' | 'edge';
}
