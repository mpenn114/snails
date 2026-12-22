import type { ReplayReason } from '@snails/render';

const HEADLINES: Record<ReplayReason, string> = {
  kill: 'Shell cracked',
  drown: 'Gone swimming',
  multi: 'Double trouble',
  long: 'What a shot',
};

/** The "REPLAY" lower third with letterbox bars; `show(null)` hides it. */
export function mountReplayTag(root: HTMLElement): { show: (reason: ReplayReason | null) => void } {
  const el = document.createElement('div');
  el.className = 'replay';
  el.hidden = true;
  el.innerHTML =
    '<i class="bar top"></i><i class="bar bottom"></i>' +
    '<div class="lower"><b><u></u>REPLAY</b><span></span><small>SPACE TO SKIP</small></div>';
  root.appendChild(el);
  const headline = el.querySelector('span') as HTMLElement;
  return {
    show: (reason) => {
      el.hidden = reason === null;
      // The scoreboard and banners make way for the letterboxed picture.
      root.classList.toggle('replaying', reason !== null);
      if (reason) headline.textContent = HEADLINES[reason];
    },
  };
}
