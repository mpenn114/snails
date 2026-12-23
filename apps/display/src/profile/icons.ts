/** One glyph per achievement, drawn on a 24x24 grid. */
const GLYPHS: Record<string, string> = {
  'first-shot': 'M3 14l10-4v10L3 16zM13 8c5 0 6 14 0 14M19 6l3-2M20 12h3M19 18l3 2',
  'first-match': 'M4 17a8 8 0 0 1 16 0zM12 9V3M12 3l5 2-5 2',
  'first-win': 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 4 2 5 4 5M17 6h3c0 4-2 5-4 5M12 14v4M8 21h8',
  'five-wins': 'M3 8l4 4 5-8 5 8 4-4-2 11H5z',
  'twenty-wins': 'M4 9l4 3 4-7 4 7 4-3-2 8H6zM6 20h12M12 2v1',
  'ten-matches': 'M12 21C3 18 3 6 12 3c9 3 9 15 0 18zM12 21V8M12 12l-4-3M12 15l4-3',
  'damage-500': 'M13 2L5 14h6l-1 8 9-13h-6z',
  'damage-5000': 'M12 2l3 5 6-1-3 5 3 6-6 0-3 5-3-5-6 0 3-6-3-5 6 1zM9 10l2 2M15 10l-2 2M9 15h6',
  'big-hit': 'M12 3l2 6 6-2-4 5 5 4-7 0-2 6-2-6-7 0 5-4-4-5 6 2z',
  kill: 'M5 17a7 7 0 1 1 14 0zM12 10l-2 3 3 2-2 3',
  'kills-50': 'M3 20V10l6 4v-4l6 4V4h4l2 16zM7 17h2M13 17h2',
  triple: 'M2 18a4 4 0 0 1 8 0zM14 18a4 4 0 0 1 8 0zM8 9a4 4 0 0 1 8 0z',
  dunk: 'M2 16q3-3 5 0t5 0 5 0 5 0M2 21q3-3 5 0t5 0 5 0 5 0M12 3c4 5 4 8 0 8s-4-3 0-8z',
  'dunk-20':
    'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 6l4 4M18 6l-4 4M6 18l4-4M18 18l-4-4',
  glug: 'M2 19q3-3 5 0t5 0 5 0 5 0M8 15V7a3 3 0 0 1 6 0M16 4h.1M19 8h.1M17 12h.1',
  long: 'M3 6h18v12H3zM3 6l9 7 9-7',
  longer: 'M2 11l20-8-7 18-4-7zM11 14l11-11',
  'own-goal':
    'M12 3c3 5 7 6 7 11a7 7 0 0 1-14 0c0-3 2-4 3-7 1 2 2 2 2 2zM12 20c-4 0-3-4 0-6 3 2 4 6 0 6z',
  clean: 'M12 2l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM19 17v4M17 19h4',
  crates: 'M4 6h16v14H4zM4 6l16 14M20 6L4 20',
  marathon: 'M4 20h16M6 16a5 5 0 1 1 9 1h4V9M19 9V5M17 9l-1-4',
  arsenal: 'M14 4a5 5 0 0 0 0 8l-9 8-2-2 8-9a5 5 0 0 1 7-6l-3 3 2 3 4-1',
  'trial-1': 'M4 4h13l3 3v13H4zM8 13l3 3 5-7',
  'stars-30': 'M12 3l3 6 6 1-5 4 2 7-6-4-6 4 2-7-5-4 6-1z',
  'stars-60':
    'M9 14l-3 8 6-3 6 3-3-8M12 2a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM12 5l1 2.5 2.500 .5-2 2 .5 2.500-2-1.500-2 1.500.5-2.500-2-2 2.500-.5z',
};

/** The medal of an achievement. */
export function medalSvg(id: string): string {
  return `<svg class="medal" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${GLYPHS[id] ?? GLYPHS['stars-30']}"/></svg>`;
}
