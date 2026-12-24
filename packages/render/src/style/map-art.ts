/** Illustrated thumbnails of the map styles (and the random pick), as small inline SVGs. */

/** A selectable map style card. */
export interface MapCard {
  id: string;
  name: string;
  blurb: string;
}

/** The map style choices in menu order (ids match the protocol's `mapStyle`). */
export const MAP_CARDS: readonly MapCard[] = [
  { id: 'random', name: 'Surprise', blurb: 'A new map each match' },
  { id: 'island', name: 'Island', blurb: 'One big landmass' },
  { id: 'archipelago', name: 'Archipelago', blurb: 'Scattered islets' },
  { id: 'highlands', name: 'Highlands', blurb: 'Peaks and tunnels' },
  { id: 'caverns', name: 'Caverns', blurb: 'Ravines and crystals' },
  { id: 'canyon', name: 'Canyon', blurb: 'A deep gorge' },
];

const land = (d: string): string =>
  `<path d="${d}" fill="#c98f55" stroke="#1b1230" stroke-width="1.5" stroke-linejoin="round"/>` +
  `<path d="${d}" fill="none" stroke="#8fd05a" stroke-width="4" stroke-linejoin="round" clip-path="url(#top)"/>`;

const SHAPES: Readonly<Record<string, string>> = {
  island: land('M10 46C20 36 26 18 40 20S56 34 70 46Z'),
  archipelago: land('M6 46q10-16 22 0Z') + land('M30 46q9-24 22 0Z') + land('M56 46q9-12 18 0Z'),
  highlands: land('M4 46L20 12l10 18l12-24l14 30l8-12l12 22Z'),
  caverns:
    land('M4 46V4h72v42Z') +
    '<path d="M14 36q4-18 16-12t14-10q18-4 18 14t-18 12H20z" fill="#3b2450" stroke="#1b1230" stroke-width="1.5"/>',
  canyon: land('M0 46V12h22l6 14l6 3v17Z') + land('M46 46V27l6-4l6-13h22v36Z'),
  random:
    '<text x="40" y="38" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="34" fill="#fff" stroke="#1b1230" stroke-width="5" paint-order="stroke">?</text>',
};

/**
 * Thumbnail for a map style: sky, the terrain silhouette and water.
 * @param id map style id
 */
export function mapArtSvg(id: string): string {
  const sky = id === 'random' ? ['#7b5cd6', '#f2a65a'] : ['#5fb4ee', '#cfeeff'];
  const water =
    id === 'caverns' || id === 'random'
      ? ''
      : '<path d="M0 42q10-4 20 0t20 0t20 0t20 0v8H0z" fill="#2a8fb8"/><path d="M0 42q10-4 20 0t20 0t20 0t20 0" fill="none" stroke="#dff7ff" stroke-width="1.5"/>';
  return (
    `<svg viewBox="0 0 80 50" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">` +
    `<defs><linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>` +
    `<rect width="80" height="50" fill="url(#sky-${id})"/><circle cx="66" cy="9" r="5" fill="#fff3b0"/>` +
    `${SHAPES[id] ?? ''}${water}</svg>`
  );
}
