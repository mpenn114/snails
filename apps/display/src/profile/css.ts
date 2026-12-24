const CSS = `
.medal{width:3vw;height:3vw;flex:none;padding:.55vw;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffe9a8,#e9a63a);color:#3a2408;box-shadow:0 .2vw 0 rgba(0,0,0,.35)}
.pf-stats{display:grid;grid-template-columns:repeat(7,1fr);gap:.8vw;text-align:center}
.pf-stats div{background:rgba(var(--snl-paper-rgb),.1);border-radius:.9vw;padding:.8vh .4vw}
.pf-stats b{display:block;font-size:1.7vw}.pf-stats span{font-size:.85vw;opacity:.75;text-transform:uppercase;letter-spacing:.06em}
.pf-list{display:grid;grid-template-columns:repeat(5,1fr);gap:.6vw}
.pf-a{display:flex;gap:.6vw;align-items:center;background:rgba(var(--snl-paper-rgb),.13);border-radius:.9vw;padding:.55vh .6vw;font-size:.82vw;line-height:1.2}
.pf-a b{display:block;font-size:.98vw}.pf-a.locked{background:rgba(0,0,0,.22)}.pf-a.locked .medal{background:#53476e;color:#a89cc4}
.pf-hats{display:grid;grid-template-columns:repeat(8,1fr);gap:.6vw}
.pf-hat{display:flex;gap:.5vw;align-items:center;background:rgba(var(--snl-paper-rgb),.13);border-radius:.9vw;padding:.3vh .5vw;font-size:.75vw;line-height:1.15}
.pf-hat svg{width:2.6vw;height:2.6vw;flex:none}.pf-hat.earned{box-shadow:inset 0 0 0 .18vw #ffd76a}.pf-hat.locked svg{filter:grayscale(1) brightness(.55)}
.pf-h{margin:0;font-size:1.1vw}
.pf-about{columns:2;column-gap:3vw;font-size:1.05vw;line-height:1.45}.pf-about section{break-inside:avoid}.pf-about h3{margin:0 0 .5vh;color:var(--snl-sun,#ffd76a)}.pf-about p{margin:0 0 1.5vh}.pf-about ul{margin:0 0 1.5vh;padding-left:1.2vw}
.pf-toasts{position:fixed;right:1.5vw;top:22vh;z-index:40;display:flex;flex-direction:column;gap:1vh;pointer-events:none;font-family:var(--snl-font);color:var(--snl-paper)}
.pf-toast{display:flex;gap:1vw;align-items:center;min-width:18vw;background:rgba(36,27,56,.96);border:.18vw solid #ffd76a;border-radius:1.2vw;padding:1vh 1.2vw;font-size:1vw;animation:pf-in .45s cubic-bezier(.2,1.4,.4,1)}
.pf-toast b{display:block;font-size:1.35vw}.pf-toast .medal{width:3.6vw;height:3.6vw}
@keyframes pf-in{from{transform:translateX(120%)}}
@media (prefers-reduced-motion:reduce){.pf-toast{animation:none}}
body:has(.victory:not([hidden]) .title) .pf-toasts{top:auto;bottom:2vh}
.lobby .team .hat.gold{filter:drop-shadow(0 0 .35vw #ffd76a) drop-shadow(0 0 .15vw #ffd76a)}
.title-links{position:absolute;right:1.2vw;top:1.2vh;display:flex;gap:.6vw;z-index:2}
.title-links button{font-family:var(--snl-font);font-weight:800;font-size:1vw;color:var(--snl-paper);background:rgba(36,27,56,.85);border:.15vw solid rgba(var(--snl-paper-rgb),.25);border-radius:2vw;padding:.6vh 1.1vw;cursor:pointer}
.title-links button:focus-visible{outline:.25vw solid #ffd76a}
`;

/** Adds the profile styles once. */
export function injectProfileStyles(doc: Document): void {
  if (doc.getElementById('snl-profile-css')) return;
  const style = doc.createElement('style');
  style.id = 'snl-profile-css';
  style.textContent = CSS;
  doc.head.appendChild(style);
}
