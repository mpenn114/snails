/** Styles of the solo setup screen and the on-screen controls. */
export const LOCAL_CSS = `
.s-screen{position:fixed;inset:0;z-index:25;display:flex;align-items:center;justify-content:center;background:rgba(16,9,30,.55);backdrop-filter:blur(4px);font-family:var(--snl-font);color:var(--snl-paper)}
.s-screen[hidden]{display:none}
.s-card{width:94vw;max-height:94vh;display:flex;flex-direction:column;gap:2vh;padding:2vh 2vw;box-sizing:border-box;border-radius:2vw;background:linear-gradient(180deg,#43355f,#241b38);border:.2vw solid rgba(var(--snl-paper-rgb),.25);box-shadow:0 2vw 6vw rgba(0,0,0,.6);animation:s-in .35s cubic-bezier(.2,1.4,.4,1)}
@keyframes s-in{from{opacity:0;transform:translateY(3vh) scale(.97)}}
.s-card h2{margin:0;font-size:2.8vw;font-weight:900;color:#ffd166}
.s-card h3{margin:0 0 .4vh;font-size:1.15vw;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:var(--snl-foam)}
.s-cols{display:grid;grid-template-columns:1fr 1.15fr 1.35fr;gap:2vw;min-height:0;overflow:auto}
.s-col{display:flex;flex-direction:column;gap:1.1vh;min-width:0}
.s-btn{font-family:inherit;font-weight:800;font-size:1.1vw;color:var(--snl-paper);cursor:pointer;border:.18vw solid transparent;border-radius:1vw;padding:.7vh .9vw;background:rgba(var(--snl-paper-rgb),.12);box-shadow:0 .25vw 0 rgba(0,0,0,.3);transition:transform .08s,filter .15s,border-color .15s}
.s-btn:hover{filter:brightness(1.2)}
.s-btn:active{transform:translateY(.2vw)}
.s-btn:focus-visible{outline:.25vw solid var(--snl-foam);outline-offset:.15vw}
.s-btn.on{border-color:#ffd166;background:rgba(255,209,102,.22)}
.s-btn:disabled{opacity:.4;cursor:default}
.s-quiet{background:transparent;box-shadow:none;border-color:rgba(var(--snl-paper-rgb),.2)}
.s-row{display:flex;gap:.6vw;align-items:center}
.s-num{width:2.4vw;height:2.4vw;flex:none;display:grid;place-items:center;border-radius:50%;background:var(--snl-accent);color:var(--snl-ink);font-weight:900;font-size:1.2vw}
.s-name{flex:1;min-width:0;font-family:inherit;font-weight:900;font-size:1.35vw;padding:.8vh .8vw;border-radius:1vw;border:.18vw solid rgba(var(--snl-paper-rgb),.25);background:rgba(0,0,0,.3);color:var(--snl-paper)}
.s-name:focus{outline:none;border-color:var(--snl-accent)}
.s-hat{width:3.6vw;flex:none;padding:.2vw;display:flex;flex-direction:column;align-items:center;font-size:.75vw;text-transform:uppercase;letter-spacing:.08em}.s-hat svg{width:2.4vw;height:2.4vw}
.lh:has(.lh-end){z-index:22}
.s-tip{margin:0;font-size:1vw;font-weight:700;opacity:.7}
.s-cpu{display:flex;align-items:center;gap:.8vw;text-align:left}
.s-art{width:3.6vw;flex:none;line-height:0}.s-art svg{width:100%;height:auto}
.s-text{flex:1;display:flex;flex-direction:column}
.s-text b{font-size:1.25vw}.s-text i{font-style:normal;opacity:.7;font-size:.9vw;margin-left:.4vw}
.s-text small{font-size:.9vw;opacity:.8;font-weight:700}
.s-plus{font-size:2vw;color:#7bd88f}
.s-segs{display:grid;grid-template-columns:repeat(4,1fr);gap:.4vw}
.s-seg{text-transform:capitalize;font-size:.95vw}
.s-chosen{display:flex;flex-wrap:wrap;gap:.5vw;min-height:5vh}
.s-chip{display:flex;align-items:center;gap:.4vw;border-radius:999px;padding:.3vh .8vw}
.s-chip .s-art{width:2.2vw}
.s-presets{display:grid;grid-template-columns:repeat(3,1fr);gap:.5vw}
.s-preset{display:flex;flex-direction:column;text-align:left}
.s-preset b{font-size:1.2vw}.s-preset small{font-size:.8vw;opacity:.75;font-weight:700}
.s-maps{display:grid;grid-template-columns:repeat(3,1fr);gap:.6vw}
.s-map{display:flex;flex-direction:column;gap:.3vh;padding:.4vw}
.s-map svg{width:100%;height:auto;max-height:10vh;border-radius:.6vw}
.s-card footer{display:flex;align-items:center;gap:2vw}
.s-status{flex:1;text-align:center;margin:0;font-size:1.2vw;font-weight:800;color:#ffd27a}
.s-start{font-size:2vw;padding:1.2vh 3vw;color:var(--snl-ink);background:linear-gradient(180deg,#ffd27a,var(--snl-accent));box-shadow:0 .45vw 0 #9a3c12}
.lh{position:fixed;inset:0;z-index:8;pointer-events:none;font-family:var(--snl-font);color:var(--snl-paper)}
.lh[hidden],.lh [hidden]{display:none}
.lh-bar{position:absolute;right:1vw;bottom:1.2vh;width:70vw;display:flex;flex-direction:column;align-items:center;gap:.8vh}
.lh-status{font-size:1.5vw;font-weight:900;padding:.4vh 1.4vw;border-radius:999px;background:rgba(28,18,48,.85);border:.18vw solid var(--tc,#888);white-space:nowrap}
.lh-status b{color:#ffd166;margin-left:.8vw;font-variant-numeric:tabular-nums}
.lh-row{display:flex;align-items:stretch;gap:.8vw;width:100%}
.lh-angle{width:7vw;flex:none;border-radius:1.2vw;background:rgba(28,18,48,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;font-size:1.3vw}
.lh-angle svg{width:4.6vw;height:4.6vw}
.lh-mid{flex:1;min-width:0;display:flex;flex-direction:column;gap:.6vh}
.lh-power{position:relative;height:2.6vh;border-radius:999px;background:rgba(28,18,48,.85);overflow:hidden;border:.15vw solid rgba(var(--snl-paper-rgb),.3)}
.lh-power i{display:block;height:100%;width:0;background:linear-gradient(90deg,#7bd88f,#ffd166 55%,#ff5a3c)}
.lh-power span{position:absolute;inset:0;display:grid;place-items:center;font-size:1vw;font-weight:900;text-shadow:0 0 .4vw #000}
.lh-weapons{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:.4vw;pointer-events:auto}
.lh-w{position:relative;font-family:inherit;color:var(--snl-paper);cursor:pointer;min-height:8vh;padding:.3vh .2vw;border:.18vw solid rgba(var(--snl-paper-rgb),.18);border-radius:.9vw;background:rgba(28,18,48,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.2vh;font-weight:800;font-size:.82vw;line-height:1.05;overflow:hidden}
.lh-w.on{border-color:#ffd166;background:rgba(122,80,30,.95);transform:translateY(-.8vh)}
.lh-w kbd{position:absolute;left:.3vw;top:.2vh;font-family:inherit;font-size:.75vw;opacity:.7}
.lh-w em{position:absolute;right:.3vw;top:.2vh;font-style:normal;font-size:.75vw;color:#ffd166}
.lh-w svg{width:2.9vw;height:2.9vw;flex:none}
.lh-keys{font-size:.95vw;font-weight:800;display:flex;gap:1.1vw;padding:.3vh 1vw;border-radius:999px;background:rgba(16,9,30,.75);white-space:nowrap}
.lh-keys kbd{font-family:inherit;background:var(--snl-paper);color:var(--snl-ink);border-radius:.4vw;padding:0 .4vw;margin-right:.35vw}
.lh-tip{position:absolute;right:1.2vw;top:17vh;max-width:24vw;text-align:center;display:flex;flex-direction:column;align-items:center;gap:.5vh;padding:1.2vh 1.8vw;border-radius:1.4vw;background:rgba(28,18,48,.93);border:.2vw solid #ffd166;box-shadow:0 .6vw 1.6vw rgba(0,0,0,.4);animation:lh-tip .4s cubic-bezier(.2,1.5,.4,1)}
.lh-tip b{font-size:1.6vw;color:#ffd166;font-weight:900}.lh-tip span{font-size:1.15vw;font-weight:800}
.lh-tip kbd{font-family:inherit;background:var(--snl-paper);color:var(--snl-ink);border-radius:.4vw;padding:0 .4vw;margin:0 .15vw}
@keyframes lh-tip{from{opacity:0;translate:0 -1.5vh}}
@media (prefers-reduced-motion:reduce){.lh-tip{animation:none}}
.lh-unarmed{margin:0;padding:.9vh 1.4vw;border-radius:1vw;background:rgba(28,18,48,.9);font-size:1.2vw;font-weight:800}
.lh-nudge{pointer-events:auto;display:flex;gap:.6vw;align-items:center;padding:.6vh 1vw;border-radius:1vw;background:rgba(28,18,48,.94);border:.18vw solid #ffd666;font-size:1vw}
.lh-nudge button{font-family:inherit;font-weight:800;font-size:1vw;color:inherit;background:#4a3a6b;border:0;border-radius:.7vw;padding:.6vh .9vw;cursor:pointer}
.lh-nudge small{opacity:.7}
.lh-power .lh-last{position:absolute;top:-.3vh;bottom:-.3vh;width:.25vw;margin-left:-.12vw;background:var(--snl-paper);box-shadow:0 0 .4vw #000}
.lh-cross{position:fixed;left:50%;top:var(--lh-cross-y,50%);width:4.4vh;height:4.4vh;transform:translate(-50%,-50%);border:.35vh solid var(--snl-paper);border-radius:50%;box-shadow:0 0 0 .2vh #0009,inset 0 0 0 .2vh #0009;pointer-events:none}
.lh-cross::after{content:'';position:absolute;left:50%;top:50%;width:.7vh;height:.7vh;transform:translate(-50%,-50%);border-radius:50%;background:var(--snl-paper);box-shadow:0 0 0 .2vh #000}
.lh-cross.blocked{border-color:#ff4a3d}
.lh-cross.blocked::after{background:#ff4a3d}
.lh-blocked{position:fixed;left:50%;top:calc(var(--lh-cross-y,50%) + 4.5vh);transform:translateX(-50%);margin:0;width:max-content;padding:1vh 1.4vw;border-radius:999px;background:rgba(150,24,20,.94);border:.25vh solid var(--snl-paper);font-size:1.6vw;font-weight:800;pointer-events:none}
.lh-blocked.refused{animation:lh-refused .45s}
@keyframes lh-refused{25%{transform:translateX(-54%) scale(1.15)}75%{transform:translateX(-46%) scale(1.15)}}
@media (prefers-reduced-motion:reduce){.lh-blocked.refused{animation:none;outline:.5vh solid var(--snl-paper)}}
.lh-pass{position:absolute;left:50%;top:30%;transform:translateX(-50%);padding:2vh 3vw;border-radius:2vw;text-align:center;background:rgba(28,18,48,.94);border:.3vw solid var(--tc,#888);font-size:3vw;font-weight:900;animation:s-in .4s}
.lh-pass small{display:block;font-size:1.3vw;opacity:.8}
.lh-modal{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:auto;background:rgba(16,9,30,.45)}
.lh-box{min-width:30vw;max-width:88vw;max-height:86vh;overflow:auto;padding:3vh 3vw;border-radius:2vw;background:linear-gradient(180deg,#43355f,#241b38);display:flex;flex-direction:column;gap:1.4vh;align-items:stretch;text-align:center;border:.2vw solid rgba(var(--snl-paper-rgb),.25);animation:s-in .3s}
.lh-box h2{margin:0;font-size:2.6vw;font-weight:900;color:#ffd166}
.lh-end{position:absolute;left:50%;bottom:3vh;transform:translateX(-50%);display:flex;gap:1.2vw;pointer-events:auto}
.lh-end .s-btn,.lh-box .s-btn{font-size:1.6vw;padding:1.2vh 2vw;background:#4a3a6b}
.lh-end .primary,.lh-box .primary{color:var(--snl-ink);background:linear-gradient(180deg,#ffd27a,var(--snl-accent))}
.lh-research{display:grid;grid-template-columns:repeat(4,1fr);gap:1vw;text-align:left}
.lh-research h4{margin:0;font-size:1.2vw;color:var(--snl-foam);text-transform:uppercase;letter-spacing:.14em}
.lh-box .lh-tech{font-size:1vw;padding:.7vh .7vw;display:flex;flex-direction:column;gap:.1vh;width:100%;margin-top:.7vh;text-align:left;background:rgba(var(--snl-paper-rgb),.12)}
.lh-tech small{opacity:.75;font-weight:700}
.lh-tech.researched{background:#2f6b45;opacity:.85}.lh-tech.active,.lh-tech.queued{border-color:#ffd166}.lh-tech.locked{opacity:.45}
/* The control bar owns the bottom of the screen: team cards move to a column on the left. */
body.local-play .bc .board{left:1.8vw;right:auto;top:calc(20vh / .68);bottom:auto;flex-direction:column;align-items:flex-start;gap:.5vw;zoom:.68}
body.local-play .victory .roll{bottom:14vh}
body.local-play .bc .callout,body.local-play .bc .say{bottom:27vh}
@media (prefers-reduced-motion:reduce){.s-card,.lh-pass,.lh-box{animation:none}.lh-w.on{transform:none}}
`;

/** Injects the styles once. */
export function injectLocalStyles(doc: Document): void {
  if (doc.getElementById('snails-local')) return;
  const style = doc.createElement('style');
  style.id = 'snails-local';
  style.textContent = LOCAL_CSS;
  doc.head.append(style);
}
