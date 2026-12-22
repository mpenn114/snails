import type { CueRequest, VoiceMood } from '@snails/render';
import type { SimEvent } from '@snails/core';

/** A point on the map. */
export interface Point {
  x: number;
  y: number;
  z: number;
}

/** What the voice director knows about the field. */
export interface VoiceScene {
  /** Living snails by id. */
  positions: ReadonlyMap<string, Point>;
  activeSnail: string | null;
  rand: () => number;
}

/** A snail this close (m, beyond the blast radius) is frightened by an explosion. */
export const SCARE_MARGIN_M = 3;

type Of<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;

const voice = (snailId: string, mood: VoiceMood, delay: number): CueRequest => ({
  id: 'voice',
  snailId,
  mood,
  delay,
});

function scared(e: Of<'explosion'>, scene: VoiceScene, hurt: ReadonlySet<string>): CueRequest[] {
  for (const [id, p] of scene.positions) {
    const d = Math.hypot(p.x - e.position.x, p.y - e.position.y, p.z - e.position.z);
    if (!hurt.has(id) && d <= e.radius + SCARE_MARGIN_M) return [voice(id, 'scared', 0.25)];
  }
  return [];
}

/** Reactions to one event that is not damage or death (those are handled together). */
function reaction(e: SimEvent, scene: VoiceScene): CueRequest[] {
  switch (e.type) {
    case 'turnStarted':
      return e.snailId ? [voice(e.snailId, 'select', 0.55)] : [];
    case 'projectileFired':
      // Mostly a grunt of effort, sometimes a taunt.
      return scene.rand() < 0.35
        ? [voice(e.snailId, 'taunt', 0.35)]
        : [voice(e.snailId, 'effort', 0)];
    case 'meleeStruck':
      return [voice(e.snailId, 'effort', 0)];
    case 'snailJumped':
      return scene.rand() < 0.3 ? [voice(e.snailId, 'effort', 0)] : [];
    case 'crateCollected':
      return [voice(e.snailId, 'cheer', 0.4)];
    case 'matchEnded':
      return scene.activeSnail ? [voice(scene.activeSnail, 'cheer', 2.6)] : [];
    default:
      return [];
  }
}

/**
 * What the snails say about a batch of events: at most one line per snail and three per batch,
 * with deaths first, then pain, then fright and chatter.
 * @param events the batch
 * @param scene positions and the active snail
 */
export function snailVoices(events: readonly SimEvent[], scene: VoiceScene): CueRequest[] {
  const dead: CueRequest[] = [];
  const pain: CueRequest[] = [];
  const hurt = new Set<string>();
  for (const e of events) {
    if (e.type === 'snailDied' || e.type === 'snailDrowned') {
      if (!hurt.has(`dead:${e.snailId}`)) dead.push(voice(e.snailId, 'die', 0.15));
      hurt.add(`dead:${e.snailId}`).add(e.snailId);
    } else if (e.type === 'snailDamaged') {
      if (e.remaining > 0 && !hurt.has(e.snailId)) pain.push(voice(e.snailId, 'ouch', 0.08));
      hurt.add(e.snailId);
    }
  }
  const gloat =
    dead.length && scene.activeSnail && !hurt.has(scene.activeSnail)
      ? [voice(scene.activeSnail, 'cheer', 1.6)]
      : [];
  const rest = events.flatMap((e) =>
    e.type === 'explosion' ? scared(e, scene, hurt) : reaction(e, scene),
  );
  const seen = new Set<string>();
  return [...dead, ...pain, ...rest, ...gloat]
    .filter((c) => !seen.has(c.snailId!) && !!seen.add(c.snailId!))
    .slice(0, 3);
}
