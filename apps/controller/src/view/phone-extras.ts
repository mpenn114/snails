import { createGhostShot, mountEmoteBubbles } from '@snails/render';
import type { MatchRenderer } from '@snails/render';
import type { ServerMessage } from '@snails/protocol';
import { findMyTeams } from '../controls/my-turn';
import { ShotMemory } from './shot-memory';
import type { ShotEvent, ShotPoint } from './shot-memory';

/** The phone view's cosmetic extras: emote bubbles and the ghost of my team's last shot. */
export class PhoneExtras {
  private readonly bubbles;
  private readonly ghost = createGhostShot();
  private readonly shots = new ShotMemory();
  private readonly removeGhost: () => void;
  private players: { id: string; teamId: string | null; teamIds?: readonly string[] }[] = [];
  private activeTeam: string | null = null;

  constructor(
    renderer: MatchRenderer,
    container: HTMLElement,
    private readonly me: () => string | null,
  ) {
    this.bubbles = mountEmoteBubbles(renderer, container);
    this.removeGhost = renderer.addLayer({ name: 'ghost-shot', group: this.ghost.group });
  }

  /** Feeds a server message; `projectiles` are the ones of a decoded snapshot. */
  onMessage(
    msg: ServerMessage,
    events: readonly ShotEvent[] = [],
    projectiles: readonly { id: string; position: ShotPoint }[] = [],
  ): void {
    if (msg.type === 'lobbyState') this.players = msg.players;
    else if (msg.type === 'emoteShown') {
      this.bubbles.show(msg.playerId, msg.snailId, msg.emote);
    } else if (msg.type === 'turnStart') {
      this.activeTeam = msg.teamId;
      this.shots.turnStart();
      const mine = findMyTeams(this.me(), this.players).includes(msg.teamId);
      this.ghost.set(mine ? this.shots.last(msg.teamId) : null);
    } else if (msg.type === 'snapshot') this.shots.sample(projectiles);
    else if (msg.type === 'eventBatch') {
      // The old shot is off the picture as soon as the new one leaves.
      if (events.some((e) => e.type === 'projectileFired')) this.ghost.set(null);
      this.shots.events(events, () => this.activeTeam ?? undefined);
    }
  }

  dispose(): void {
    this.removeGhost();
    this.ghost.dispose();
    this.bubbles.dispose();
  }
}
