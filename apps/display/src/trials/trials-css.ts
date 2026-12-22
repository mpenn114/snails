/** Styles of the trial screens, on top of the solo play styles. */
export const TRIALS_CSS = `
.t-screen{height:94vh}
.t-screen header{display:flex;align-items:center;justify-content:space-between;gap:2vw}
.t-screen .t-daily{display:flex;align-items:center;gap:1vw;font-size:1.3vw;background:linear-gradient(180deg,rgba(255,209,102,.35),rgba(255,138,61,.3))}
.t-cols{display:grid;grid-template-columns:1fr 26vw;gap:2vw;min-height:0;flex:1}
.t-list{overflow:auto;display:flex;flex-direction:column;gap:1.2vh;padding:.4vw}
.t-list h3 small{text-transform:none;letter-spacing:0;opacity:.6;font-size:.95vw;margin-left:.6vw}
.t-row{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.6vw}
.t-card{display:flex;flex-direction:column;align-items:center;gap:.3vh;min-height:12vh;justify-content:space-between}
.t-card b{font-size:2vw;color:#ffd166}.t-card span:not(.t-stars){font-size:.9vw;line-height:1.1}
.t-screen aside{overflow:auto;padding:1.4vh 1.4vw;border-radius:1.4vw;background:rgba(0,0,0,.28);display:flex;flex-direction:column;gap:1vh}
.t-screen aside h3{font-size:2vw;text-transform:none;letter-spacing:0;color:#ffd166;margin:0}
.t-screen aside p{margin:0;font-size:1.15vw;font-weight:700}
.t-goal{display:flex;gap:.6vw;align-items:center}.t-goal svg{width:2.2vw;height:2.2vw;flex:none}
.t-par{list-style:none;margin:0;padding:0;font-size:1.05vw;font-weight:800;display:flex;flex-direction:column;gap:.5vh}
.t-hint{opacity:.75;font-style:italic}.t-kit{color:var(--snl-foam)}.t-best{opacity:.7}
.t-stars{display:inline-flex;gap:.1em;vertical-align:middle}
.t-stars svg{width:1.4vw;height:1.4vw;fill:rgba(255,246,228,.14);stroke:rgba(255,246,228,.4)}
.t-stars svg.lit{fill:#ffd166;stroke:#a5640f}
.t-track{position:fixed;left:1.2vw;bottom:1.4vh;z-index:9;width:22vw;display:flex;flex-direction:column;gap:.4vh;padding:1.2vh 1vw;border-radius:1.2vw;background:rgba(28,18,48,.9);border:.18vw solid #ffd166;font-family:var(--snl-font);color:var(--snl-paper);font-size:1.15vw;font-weight:800;pointer-events:none}
.t-track b{font-size:1.4vw;color:#ffd166}.t-goalline{font-size:1vw;opacity:.85}.t-target{font-size:.9vw;opacity:.8}
body.in-trial .lh-bar{width:68vw}
/* Nothing shows through behind the verdict. */
body.trial-over .lh,body.trial-over .bc,body.trial-over .t-track,body.trial-over .t-mark{visibility:hidden}
.t-over{position:fixed;inset:0;z-index:24;display:flex;align-items:center;justify-content:center;background:rgba(16,9,30,.45);font-family:var(--snl-font);color:var(--snl-paper)}
.t-result{min-width:34vw}.t-result h2{font-size:4vw}
.t-result.lost h2{color:var(--snl-foam)}
.t-result .t-stars{justify-content:center}.t-result .t-stars svg{width:7vw;height:7vw}
.t-result .t-stars svg.lit{animation:t-pop .5s cubic-bezier(.2,1.8,.4,1) both;animation-delay:calc(.2s + var(--i)*.25s)}
@keyframes t-pop{from{transform:scale(0) rotate(-60deg)}}
.t-result p{font-size:1.4vw;font-weight:800;margin:0;max-width:40vw;align-self:center}
.t-actions{display:flex;gap:1vw;justify-content:center;flex-wrap:wrap}
.t-mark{position:fixed;z-index:4;width:4vw;height:4vw;margin:-4vw 0 0 -2vw;pointer-events:none;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#ffd166;border:.3vw solid var(--snl-ink);animation:t-bob 1.2s ease-in-out infinite alternate}
@keyframes t-bob{to{translate:0 -1vh}}
@media (prefers-reduced-motion:reduce){.t-result .t-stars svg.lit,.t-mark{animation:none}}
`;

/** Injects the styles once. */
export function injectTrialStyles(doc: Document): void {
  if (doc.getElementById('snails-trials')) return;
  const style = doc.createElement('style');
  style.id = 'snails-trials';
  style.textContent = TRIALS_CSS;
  doc.head.append(style);
}
