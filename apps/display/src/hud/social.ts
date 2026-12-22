import type { PredictionResult, ServerMessage } from '@snails/protocol';
import { mountEmoteBubbles } from '@snails/render';
import type { MatchRenderer } from '@snails/render';
import type { DisplayClient } from '../net/client';
import type { Award } from './awards';

/** The Fortune Teller card for the best predictor, or null when nobody has scored. */
export function fortuneAward(standings: PredictionResult['standings']): Award | null {
  const best = [...standings].sort((a, b) => b.points - a.points)[0];
  if (!best || best.points === 0) return null;
  return {
    id: 'fortune',
    title: 'Fortune Teller',
    blurb: 'Called the most shots',
    snailId: '',
    name: best.name,
    teamId: best.teamId,
    value: `${best.points} pts`,
  };
}

/** Shows emotes over snails on the TV and feeds the Fortune Teller award. */
export function mountSocial(
  client: DisplayClient,
  renderer: MatchRenderer,
  root: HTMLElement,
  awards: { addAward(award: Award): void },
): void {
  const bubbles = mountEmoteBubbles(renderer, root);
  const names = new Map<string, string>();
  const previous = client.onMessage;
  client.onMessage = (m: ServerMessage) => {
    previous(m);
    if (m.type === 'lobbyState') for (const p of m.players) names.set(p.id, p.name);
    else if (m.type === 'emoteShown') {
      bubbles.show(m.playerId, m.snailId, m.emote, names.get(m.playerId));
    } else if (m.type === 'predictionResult') {
      const card = fortuneAward(m.standings);
      if (card) awards.addAward(card);
    }
  };
}
