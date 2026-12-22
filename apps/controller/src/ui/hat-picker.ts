import { HAT_CHOICES, hatArtSvg } from '@snails/render';

/** The hat row of the phone lobby: "surprise me" first, then every hat. */
export function hatPickerHtml(selected: string | null): string {
  return HAT_CHOICES.map(
    (c) =>
      `<button type="button" class="hat${c.id === selected ? ' on' : ''}" data-hat="${c.id ?? ''}" aria-pressed="${c.id === selected}" aria-label="${c.name}" title="${c.name}">${hatArtSvg(c.id)}</button>`,
  ).join('');
}

/** Repaints the picker without losing the strip's scroll position. */
export function paintHats(box: HTMLElement, selected: string | null): void {
  if (box.dataset['sel'] === (selected ?? '') && box.childElementCount) return;
  box.dataset['sel'] = selected ?? '';
  const left = box.scrollLeft;
  box.innerHTML = hatPickerHtml(selected);
  box.scrollLeft = left;
}
