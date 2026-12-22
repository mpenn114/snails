import { findSnail } from '../entities/snail.js';
import type { CommandHandler } from '../sim/types.js';
import type { Snail } from '../state/types.js';
import { setPhase } from './turn-phases.js';

/** Damage multiplier for a direct (melee) hit on a snail drawn into its shell. */
export const SHELL_DIRECT_DAMAGE = 0.6;
/** Damage multiplier for a blast on a snail drawn into its shell. */
export const SHELL_BLAST_DAMAGE = 0.4;
/** Knockback multiplier for a snail drawn into its shell. */
export const SHELL_KNOCKBACK = 0.5;
/** Fall damage multiplier for a snail drawn into its shell. */
export const SHELL_FALL_DAMAGE = 0.5;
/** Extra seconds a shelled snail spends coming out at the start of its next turn. */
export const SHELL_EMERGE_SECONDS = 2;

/** Damage multiplier from the snail's defensive stance (1 when not shelled). */
export function shellDamageFactor(snail: Snail, melee: boolean): number {
  if (snail.shelled !== true) return 1;
  return melee ? SHELL_DIRECT_DAMAGE : SHELL_BLAST_DAMAGE;
}

/**
 * Shell retreat: the active snail draws into its shell, which ends its turn (from the action or
 * the retreat phase). It stays protected until its own next turn begins. Ignored in the air.
 */
export const shellCommandHandler: CommandHandler<'shell'> = (ctx, cmd) => {
  const snail = findSnail(ctx.state, cmd.snailId);
  const phase = ctx.state.turn.phase;
  if (!snail?.alive || snail.grounded === false) return;
  if (phase !== 'action' && phase !== 'retreat') return;
  snail.shelled = true;
  snail.moveIntent = { direction: 0, turn: 0, jumpRequested: false };
  ctx.emit({ type: 'snailShelled', snailId: snail.id });
  setPhase(ctx.state, 'settle', ctx.emit);
};
