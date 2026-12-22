/** A CPU play style dressed up as a character (the underlying ids are the protocol's). */
export interface CpuCharacter {
  /** Protocol personality id. */
  id: 'aggressive' | 'cautious' | 'opportunist';
  name: string;
  title: string;
  /** One line of personality. */
  blurb: string;
  /** Inline SVG portrait. */
  art: string;
}

function portrait(shell: string, brows: string, mouth: string, extra = ''): string {
  return (
    '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
    `<circle cx="24" cy="34" r="20" fill="${shell}" stroke="#1b1230" stroke-width="3"/>` +
    '<path d="M24 34a4 4 0 1 1 4 4a8 8 0 1 1-8-8a12 12 0 1 1 12 12" fill="none" stroke="#1b1230" stroke-width="2.5" opacity=".55"/>' +
    '<path d="M4 58c2-10 10-8 26-8 6 0 8-10 9-18 1-9 6-13 13-13s10 5 10 12c0 14-6 27-20 27z" fill="#b6e067" stroke="#1b1230" stroke-width="3"/>' +
    '<circle cx="45" cy="14" r="7" fill="#fff" stroke="#1b1230" stroke-width="2.5"/><circle cx="58" cy="17" r="6" fill="#fff" stroke="#1b1230" stroke-width="2.5"/>' +
    '<circle cx="46" cy="15" r="3" fill="#1b1230"/><circle cx="58" cy="18" r="2.6" fill="#1b1230"/>' +
    `<path d="${brows}" stroke="#1b1230" stroke-width="3" stroke-linecap="round" fill="none"/>` +
    `<path d="${mouth}" stroke="#1b1230" stroke-width="2.6" stroke-linecap="round" fill="none"/>${extra}</svg>`
  );
}

/** The three CPU characters, in menu order. */
export const CPU_CHARACTERS: readonly CpuCharacter[] = [
  {
    id: 'aggressive',
    name: 'Blaze',
    title: 'The Hothead',
    blurb: 'Shoots first. Shoots again. Never retreats.',
    art: portrait('#e8553a', 'M38 6l13 5M64 9l-9 4', 'M46 40q6-5 12 0'),
  },
  {
    id: 'cautious',
    name: 'Mabel',
    title: 'The Careful One',
    blurb: 'Stays out of trouble and waits for your mistake.',
    art: portrait(
      '#5aa9e6',
      'M39 5q6-3 12 1M54 8q5-3 10 1',
      'M47 40h9',
      '<circle cx="45" cy="14" r="9" fill="none" stroke="#1b1230" stroke-width="2"/><circle cx="58" cy="17" r="8" fill="none" stroke="#1b1230" stroke-width="2"/>',
    ),
  },
  {
    id: 'opportunist',
    name: 'Slick',
    title: 'The Schemer',
    blurb: 'Picks on whoever is weakest. Loves a crate.',
    art: portrait(
      '#b57be0',
      'M39 7l12-1M53 7l11 4',
      'M46 39q7 6 13-2',
      '<path d="M36 3h26l-3-3H40z" fill="#1b1230"/>',
    ),
  },
];

/**
 * The character for a personality id (the schemer when unknown).
 * @param id protocol personality
 */
export function cpuCharacter(id: string): CpuCharacter {
  return CPU_CHARACTERS.find((c) => c.id === id) ?? (CPU_CHARACTERS[2] as CpuCharacter);
}
