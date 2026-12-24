import { injectMenuStyles } from '@snails/render';

/** TV lobby and help-panel styles; build on the shared `m-*` classes from `@snails/render`. */
export const DISPLAY_MENU_CSS = `
.lobby{position:fixed;inset:0;overflow:hidden;font-family:var(--snl-font);color:var(--snl-paper);
  display:grid;grid-template-columns:minmax(0,1fr) 34vw;grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:"logo players" "join players" "bar bar";column-gap:2vw;row-gap:2vh;box-sizing:border-box;padding:3.5vh 2.5vw}
.lobby[hidden]{display:none}
.lobby::before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,rgba(18,10,34,.62),rgba(18,10,34,0) 34%,rgba(18,10,34,0) 55%,rgba(18,10,34,.66)),linear-gradient(0deg,rgba(18,10,34,.72),rgba(18,10,34,0) 34%)}
.lobby>*{position:relative;min-width:0;min-height:0}
.title-logo{grid-area:logo;justify-self:start}
.lobby .title-logo .m-logo{align-items:flex-start}
.lobby .title-logo .snl-logo{width:40vw;max-height:30vh}
.lobby .title-logo .m-tag{font-size:1.5vw;padding-left:1.2vw}
.join-panel{grid-area:join;align-self:end;justify-self:start;display:flex;gap:1.6vw;align-items:center;padding:1.2vw 1.8vw 1.2vw 1.2vw;border-radius:2vw;background:rgba(28,18,48,.82);border:.18vw solid rgba(var(--snl-paper-rgb),.25);box-shadow:0 1.2vw 3vw rgba(0,0,0,.45)}
.howto{grid-area:join;align-self:end;justify-self:end;box-sizing:border-box;width:16.5vw;padding:1vw 1.2vw;border-radius:2vw;background:rgba(28,18,48,.82);border:.18vw solid rgba(var(--snl-paper-rgb),.25);box-shadow:0 1.2vw 3vw rgba(0,0,0,.45);font-size:1.15vw;font-weight:700}
.howto h2{margin:0 0 .5vw;font-size:1.45vw;font-weight:900;color:#ffd166}
.howto ol{margin:0;padding-left:1.5vw;line-height:1.65}
.howto li::marker{font-weight:900;color:#ffd166}
@media (max-aspect-ratio:8/5){.howto{display:none}}
.lobby .qr{background:#fff;border-radius:1.2vw;padding:.8vw;line-height:0}
.lobby .qr svg{width:13vw;height:13vw;max-height:30vh;max-width:30vh}
.join-text{display:flex;flex-direction:column;gap:.5vh}
.lobby .label{margin:0;font-size:1.9vw;font-weight:900}
.lobby .step{margin:0;font-size:1.05vw;font-weight:700;opacity:.75}
.lobby .code{font-size:6vw;font-weight:900;letter-spacing:.14em;line-height:1.05;color:#ffd166;text-shadow:0 .35vw 0 rgba(0,0,0,.45)}
.lobby .url{margin:0;font-size:1.3vw;font-weight:900;color:var(--snl-foam);word-break:break-all}
.lobby .players{grid-area:players;display:flex;flex-direction:column;gap:1.4vh}
.lobby .players h2{margin:0;font-size:2.4vw;font-weight:900;display:flex;align-items:center;gap:1vw;text-shadow:0 .2vw .6vw rgba(0,0,0,.6)}
.lobby .players h2 .count{font-size:1.2vw;padding:.3vw 1.1vw;border-radius:999px;background:#7bd88f;color:#10321a;text-shadow:none}
.lobby .teams{display:flex;flex-direction:column;gap:1.2vh;min-height:0}
.lobby .team{position:relative;display:flex;align-items:center;gap:1vw;padding:.8vw 1vw;border-radius:1.4vw;background:linear-gradient(90deg,color-mix(in srgb,var(--tc) 55%,#1c1230),rgba(28,18,48,.86) 62%);border:.18vw solid var(--tc);box-shadow:0 .6vw 1.6vw rgba(0,0,0,.4);flex:0 1 auto;min-height:0}
.lobby .team.fresh{animation:lobby-pop .7s cubic-bezier(.2,1.7,.4,1) both}
@keyframes lobby-pop{from{opacity:0;transform:translateX(8vw) scale(.8) rotate(4deg)}}
.lobby .avatar .hat{position:absolute;left:36%;top:-38%;width:66%;transform:rotate(12deg);filter:drop-shadow(0 .2vw .2vw rgba(0,0,0,.4))}
.lobby .avatar{position:relative;width:5vw;flex:none;animation:lobby-wiggle 3.2s ease-in-out infinite;animation-delay:calc(var(--n)*-.7s);transform-origin:50% 90%}
.lobby .avatar svg{display:block;width:100%;height:auto}
@keyframes lobby-wiggle{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg) translateY(-.3vw)}}
.lobby .team-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:.25vw}
.lobby .team-head{display:flex;align-items:center;gap:.5vw;font-size:1.75vw;font-weight:900;line-height:1.1}
.lobby .team-name{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;min-width:0}
.lobby .who{font-size:1.05vw;font-weight:700;opacity:.8;text-transform:capitalize}
.lobby .state{flex:none;font-size:.95vw;font-weight:900;letter-spacing:.06em;text-transform:uppercase;padding:.3vw .8vw;border-radius:999px;background:rgba(var(--snl-paper-rgb),.16)}
.lobby .state.ready{background:#7bd88f;color:#10321a;animation:lobby-stamp .5s cubic-bezier(.2,2,.4,1)}
@keyframes lobby-stamp{from{transform:scale(2) rotate(-12deg);opacity:0}}
.lobby .state.offline{opacity:.5}
.lobby .snails{display:flex;flex-wrap:wrap;gap:.35vw;margin:0;padding:0;list-style:none}
.lobby .snails li{font-size:.95vw;font-weight:800;padding:.05vw .7vw;border-radius:999px;background:rgba(0,0,0,.35)}
/* Six places in two columns: there is no room for the snail names on a card. */
.lobby .teams.crowded .snails{display:none}
.lobby .teams.crowded .avatar{width:3.6vw}
.lobby .teams.crowded{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.lobby .teams.crowded .team{gap:.6vw;padding:.8vw .6vw;min-width:0}
.lobby .teams.crowded .team-body{min-width:0;flex:1}
.lobby .teams.crowded .team-head{font-size:1.15vw;white-space:normal;line-height:1.1}
.lobby .teams.crowded .team-name{white-space:normal;overflow-wrap:anywhere}
.lobby .teams.crowded .who{font-size:.8vw}
.lobby .teams.crowded .team.ghost{min-height:6.5vw;text-align:center}
.lobby .teams.crowded .state{position:absolute;right:.35vw;bottom:.25vw;font-size:.62vw;padding:.1vw .45vw}
.lobby .hello{position:absolute;left:-1vw;top:-1.6vh;font-size:1.15vw;font-weight:900;padding:.3vw 1vw;border-radius:1vw;background:#fff6e4;color:#2b2438;box-shadow:0 .3vw .8vw rgba(0,0,0,.4);animation:lobby-hello 4s ease both}
@keyframes lobby-hello{0%{opacity:0;transform:scale(.3)}10%,75%{opacity:1;transform:scale(1) rotate(-4deg)}100%{opacity:0;transform:scale(.9)}}
.lobby .team.ghost{justify-content:center;min-height:6.5vw;border-style:dashed;border-color:rgba(var(--snl-paper-rgb),.3);background:rgba(28,18,48,.45);box-shadow:none;font-size:1.3vw;font-weight:800;opacity:.75}
.lobby .team.ghost span{animation:lobby-breathe 2.6s ease-in-out infinite}
@keyframes lobby-breathe{50%{opacity:.45}}
.title-bar{grid-area:bar;display:flex;align-items:center;gap:2vw;justify-content:space-between}
.lobby .solo-btn{display:flex;flex-direction:column;align-items:flex-start;font-family:inherit;cursor:pointer;border:0;border-radius:1.6vw;padding:1vw 2.4vw;color:var(--snl-ink);background:linear-gradient(180deg,#ffd27a,var(--snl-accent));box-shadow:0 .5vw 0 #9a3c12,0 1vw 2.4vw rgba(0,0,0,.45);transition:transform .1s,filter .15s}
.lobby .solo-btn:hover,.lobby .solo-btn:focus-visible{filter:brightness(1.1);transform:translateY(-.3vh);outline:.3vw solid var(--snl-paper);outline-offset:.3vw}
.lobby .solo-btn:active{transform:translateY(.4vw);box-shadow:none}
.lobby .trials-btn{display:flex;flex-direction:column;align-items:flex-start;font-family:inherit;cursor:pointer;border:0;border-radius:1.6vw;padding:1vw 1.8vw;color:var(--snl-ink);background:linear-gradient(180deg,#b8f0c4,#5cc97a);box-shadow:0 .5vw 0 #23703c,0 1vw 2.4vw rgba(0,0,0,.45);margin-right:auto;transition:transform .1s,filter .15s}
.lobby .trials-btn:hover,.lobby .trials-btn:focus-visible{filter:brightness(1.08);transform:translateY(-.3vh);outline:.3vw solid var(--snl-paper);outline-offset:.3vw}
.lobby .trials-btn:active{transform:translateY(.4vw);box-shadow:none}
.lobby .trials-btn .big{font-size:2.2vw;font-weight:900}
.lobby .trials-btn .small{font-size:1vw;font-weight:800;opacity:.75}
.lobby .solo-btn .big{font-size:2.2vw;font-weight:900}
.lobby .solo-btn .small{font-size:1vw;font-weight:800;opacity:.75}
.lobby .rules{display:flex;align-items:center;gap:1.2vw;margin-right:14vw;padding:.7vw 1.4vw .7vw .7vw;border-radius:1.4vw;background:rgba(28,18,48,.8);border:.15vw solid rgba(var(--snl-paper-rgb),.2)}
.lobby .rules .thumb{width:7vw;border-radius:.8vw;overflow:hidden;line-height:0}
.lobby .rules .thumb svg{width:100%;height:auto}
.lobby .rules b{display:block;font-size:1.5vw;font-weight:900}
.lobby .rules span{font-size:1.1vw;font-weight:700;opacity:.8}
.team-glyph{margin-right:.3em;font-weight:900}
.help-btn{position:fixed;right:1.2vw;bottom:2.6vh;z-index:20;font-family:var(--snl-font);font-weight:800;font-size:1.2vw;padding:.6vw 1.4vw;border:0;border-radius:999px;color:var(--snl-paper);cursor:pointer;background:rgba(0,0,0,.45);box-shadow:0 .2vw 0 rgba(0,0,0,.3);transition:filter .15s,transform .08s}
.help-btn:hover{filter:brightness(1.3)}
.help-btn:active{transform:translateY(2px)}
.help-btn[hidden],.help-panel[hidden]{display:none}
.help-panel{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:30;width:min(560px,90vw);max-height:90vh;overflow:auto;box-sizing:border-box;padding:22px 26px;border-radius:20px;
  background:linear-gradient(180deg,#3a2f52,#2b2438);color:var(--snl-paper);font-family:var(--snl-font);border:1.5px solid rgba(var(--snl-paper-rgb),.2);box-shadow:0 12px 50px rgba(0,0,0,.65)}
.help-panel h2{margin:0 0 10px;font-size:1.5rem;font-weight:900;color:var(--snl-accent)}
.help-panel p{margin:.5em 0;line-height:1.4}
.help-panel .url{font-weight:800;color:var(--snl-foam);word-break:break-all}
.help-panel .qr{background:#fff;border-radius:14px;padding:10px;width:fit-content;line-height:0;margin:10px 0}
.help-panel .qr svg{width:180px;height:180px}
.help-panel .help-close{font-family:inherit;font-weight:800;font-size:1rem;margin-top:10px;padding:10px 28px;border:0;border-radius:999px;cursor:pointer;color:var(--snl-ink);background:linear-gradient(180deg,#ffb066,var(--snl-accent));box-shadow:0 4px 0 #b4561a}
.help-panel .help-close:active{transform:translateY(3px);box-shadow:none}
@media (prefers-reduced-motion:reduce){.lobby .team.fresh,.lobby .avatar,.lobby .state.ready,.lobby .team.ghost span{animation:none}.lobby .hello{display:none}}
`;

/** Injects the shared and TV menu styles once. */
export function injectDisplayMenuStyles(doc: Document): void {
  injectMenuStyles(doc);
  if (doc.getElementById('snails-display-menu')) return;
  const style = doc.createElement('style');
  style.id = 'snails-display-menu';
  style.textContent = DISPLAY_MENU_CSS;
  doc.head.append(style);
}
