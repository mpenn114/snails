import { hasIcon, iconSvg } from '@snails/render';
import type { WireEvent } from '@snails/protocol';
import type { ControllerClient } from '../net/client';

const TOAST_MS = 3000;
const CRATE_TOAST_CSS =
  '.crate-toast{position:fixed;left:50%;top:calc(84px + env(safe-area-inset-top));transform:translateX(-50%);z-index:60;' +
  'display:flex;align-items:center;gap:10px;width:max-content;max-width:90vw;box-sizing:border-box;padding:8px 18px 8px 12px;border-radius:999px;' +
  'background:linear-gradient(180deg,#ffe9a8,#ffc94d);color:var(--snl-ink);border:2.5px solid var(--snl-ink);' +
  'font:800 var(--snl-text-m) var(--snl-font);box-shadow:0 6px 18px rgba(0,0,0,.4);text-align:left}' +
  '.crate-toast svg{width:30px;height:30px;flex:none}';

/** Toast texts for crates collected by one of `myTeams` (pure). */
export function crateToasts(events: readonly WireEvent[], myTeams: readonly string[]): string[] {
  return events.flatMap((e) =>
    e.type === 'crateCollected' && myTeams.includes(e.teamId) ? [`Crate: ${e.text}`] : [],
  );
}

/** Icon of the first crate one of `myTeams` collected (the generic crate when unknown). */
export function crateIcon(events: readonly WireEvent[], myTeams: readonly string[]): string {
  const hit = events.find((e) => e.type === 'crateCollected' && myTeams.includes(e.teamId));
  const id = hit?.type === 'crateCollected' ? `item:${hit.defId.replace(/^.*:/, '')}` : '';
  return hasIcon(id) ? id : 'item:crate';
}

/** Shows a short toast on this phone when its team collects a crate. Returns a disposer. */
export function mountCrateToast(
  parent: HTMLElement,
  client: ControllerClient,
  getMyTeams: () => readonly string[],
): () => void {
  const toast = document.createElement('div');
  const style = document.createElement('style');
  style.textContent = CRATE_TOAST_CSS;
  parent.append(style);
  toast.className = 'crate-toast';
  toast.setAttribute('role', 'status');
  toast.style.display = 'none';
  parent.append(toast);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const off = client.on('eventBatch', (b) => {
    const texts = crateToasts(b.events, getMyTeams());
    if (texts.length === 0) return;
    const label = document.createElement('span');
    label.textContent = texts.join(' | ');
    toast.innerHTML = iconSvg(crateIcon(b.events, getMyTeams()));
    toast.append(label);
    toast.style.display = 'flex';
    clearTimeout(timer);
    timer = setTimeout(() => (toast.style.display = 'none'), TOAST_MS);
  });
  return () => {
    off();
    clearTimeout(timer);
    toast.remove();
    style.remove();
  };
}
