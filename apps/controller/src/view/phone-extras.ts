import { mountEmoteBubbles } from '@snails/render';
import type { MatchRenderer } from '@snails/render';
import type { ServerMessage } from '@snails/protocol';

/** The phone view's cosmetic extras: emote bubbles. */
export class PhoneExtras {
  private readonly bubbles;

  constructor(renderer: MatchRenderer, container: HTMLElement) {
    this.bubbles = mountEmoteBubbles(renderer, container);
  }

  /** Feeds a server message. */
  onMessage(msg: ServerMessage): void {
    if (msg.type === 'emoteShown') this.bubbles.show(msg.playerId, msg.snailId, msg.emote);
  }

  dispose(): void {
    this.bubbles.dispose();
  }
}
