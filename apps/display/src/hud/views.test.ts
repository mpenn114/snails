import { describe, expect, it } from 'vitest';
import type { TeamBar } from '../match/hud-model';
import { calloutHtml, turnBannerHtml, turnTitle } from './banners';
import { damageSize } from './combat-text';
import { seedConfetti, stepConfetti } from './confetti';
import { feedHtml } from './feed';
import { parsePrefs } from './preferences';
import { roundsWarning } from './presentation';
import { cardHtml } from './scoreboard';
import { stageAt, TITLE_MS, AWARDS_MS } from './victory';
import { awardsHtml, titleHtml } from './victory-html';
import { weaponName } from './weapons';
import { unwrapDegrees, windLevel, windScreenDegrees } from './wind';

const bar: TeamBar = {
  teamId: 'a',
  name: '<b>R</b>',
  colour: 'bad',
  health: 12,
  maxHealth: 20,
  fraction: 0.6,
  active: true,
  score: 12,
  target: 30,
  alive: 1,
  total: 2,
  techs: 0,
  researching: false,
};

describe('broadcast views', () => {
  it('escapes names and shows hill scores and pips', () => {
    const html = cardHtml(bar);
    expect(html).toContain('&lt;b&gt;R');
    expect(html).toContain('<b class="score">12/30</b>');
    expect(html.match(/class="dead"/g)).toHaveLength(1);
  });

  it('writes the turn banner and callout safely', () => {
    expect(turnTitle('Gary')).toBe("Gary's turn");
    expect(turnTitle('Angus')).toBe("Angus' turn");
    const html = turnBannerHtml({ snail: '<i>', team: 'T', colour: 'url(x)', round: 2 });
    expect(html).toContain('&lt;i&gt;');
    expect(html).toContain('--tc:#888888');
    expect(calloutHtml('base:dew-bomb', 'Gary', '#fff')).toContain('Dew Bomb');
    expect(weaponName('x:big-leaf')).toBe('Big Leaf');
  });

  it('labels kill feed rows', () => {
    const al = { name: 'Al', colour: '#e5283f' };
    const bo = { name: 'Bo', colour: '#1a46c8' };
    expect(feedHtml({ killer: al, victim: bo, weaponId: null, cause: 'drown' })).toContain(
      'drowned',
    );
    expect(feedHtml({ killer: al, victim: al, weaponId: null, cause: 'explosion' })).toContain(
      'self-own',
    );
  });

  it('titles winners, draws and hill wins', () => {
    const roll = [{ name: 'Al', alive: false }];
    const win = titleHtml({ name: 'Red', colour: '#f00', reason: 'hill' }, roll);
    expect(win).toContain('Victory for');
    expect(win).toContain('>Red</span>');
    expect(win).toContain('King of the hill');
    expect(win).toContain('fallen');
    expect(titleHtml({ name: null, colour: null }, [])).toContain('Draw!');
    expect(awardsHtml(null, [], () => '#f00')).toContain('Slime Awards');
  });

  it('sequences title, awards, then lobby', () => {
    expect(stageAt(0)).toBe('title');
    expect(stageAt(TITLE_MS)).toBe('awards');
    expect(stageAt(TITLE_MS + AWARDS_MS)).toBe('done');
  });

  it('keeps wind relative to the camera', () => {
    const north = { x: 0, z: -1 };
    expect(windScreenDegrees(Math.PI / 2, north)).toBeCloseTo(0);
    expect(windScreenDegrees(0, north)).toBeCloseTo(90);
    expect(windScreenDegrees(0, { x: 1, z: 0 })).toBeCloseTo(0);
    expect(unwrapDegrees(170, -170)).toBe(190);
    expect(windLevel(0).word).toBe('CALM');
    expect(windLevel(50).bars).toBe(4);
  });

  it('scales damage text, warns before sudden death, parses preferences', () => {
    expect(damageSize(80)).toBeGreaterThan(damageSize(10));
    expect(damageSize(1000)).toBe(6.4);
    expect(roundsWarning(3, 4)).toBe('Sudden death in 1 round');
    expect(roundsWarning(1, 9)).toBe('');
    expect(roundsWarning(5, null)).toBe('');
    expect(parsePrefs('{"tier":"high","reducedMotion":true}')).toEqual({
      tier: 'high',
      reducedMotion: true,
    });
    expect(parsePrefs('nonsense')).toEqual({ tier: null, reducedMotion: null });
  });

  it('keeps confetti on screen', () => {
    let x = 0.3;
    const scraps = seedConfetti(['#f00'], 20, () => (x = (x * 9.7) % 1));
    for (let i = 0; i < 600; i++) stepConfetti(scraps, 0.033);
    expect(scraps.every((s) => s.y <= 1.05)).toBe(true);
  });
});
