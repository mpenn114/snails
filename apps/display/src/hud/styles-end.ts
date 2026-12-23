/** Victory title card, confetti, awards screen, pause menu and reduced motion. */
export const HUD_END_CSS = `
.victory{position:fixed;inset:0;z-index:20;pointer-events:none;font-family:var(--snl-font);color:var(--snl-paper);--tc:#888}
.victory.over-lobby{background:rgba(24,22,44,.94)}
.victory canvas{position:absolute;inset:0;width:100%;height:100%}
.victory .display,.pause .display{font-family:"Nunito","Inter Display","Inter",system-ui,sans-serif;font-weight:900;-webkit-text-stroke:.32vw var(--snl-ink);paint-order:stroke fill;text-shadow:0 .28vw 0 var(--snl-ink),0 .5vw .9vw rgba(0,0,0,.45);line-height:1.1}
.awards *{box-sizing:border-box}
.victory .title{position:absolute;left:0;right:0;top:7vh;text-align:center}
.victory .kicker{display:inline-block;padding:.4vw 2.4vw;font-size:1.8vw;font-weight:900;letter-spacing:.4em;text-transform:uppercase;background:var(--snl-ink);border:.2vw solid var(--snl-paper);border-radius:3vw;animation:vic-drop .6s cubic-bezier(.2,1.6,.4,1) both}
.victory .winner{display:block;margin-top:.6vw;font-size:9.5vw;text-transform:uppercase;color:var(--tc);-webkit-text-stroke:.8vw var(--snl-ink);paint-order:stroke fill;text-shadow:0 .6vw 0 var(--snl-ink),0 0 4vw rgba(0,0,0,.5);white-space:nowrap;animation:vic-slam .7s cubic-bezier(.2,1.7,.4,1) .25s both}
.victory .sub{display:inline-block;margin-top:.4vw;font-size:2.4vw;animation:vic-drop .6s .8s both}
.victory .roll{position:absolute;left:0;right:0;bottom:6vh;display:flex;justify-content:center;gap:1vw}
.victory .roll span{padding:.55vw 1.5vw;font-size:1.7vw;font-weight:900;border-bottom:.45vw solid var(--tc);animation:vic-drop .5s both}
.victory .roll span.fallen{opacity:.55;text-decoration:line-through}
@keyframes vic-slam{from{scale:2.6;opacity:0;rotate:-6deg}}
@keyframes vic-drop{from{translate:0 -4vw;opacity:0}}
.awards{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.6vw;padding:3vh 4vw;background:radial-gradient(90% 80% at 50% 20%,rgba(84,68,116,.96),rgba(30,24,40,.98));animation:aw-fade .5s both}
.awards h2{margin:0;font-size:3.6vw;text-transform:uppercase}
.awards .mvp{display:flex;align-items:center;gap:2vw;padding:1vw 3vw 1.1vw;border-color:var(--tc);box-shadow:0 0 0 .25vw var(--tc),0 0 4vw var(--tc);animation:aw-in .6s cubic-bezier(.2,1.5,.4,1) .2s both}
.awards .mvp .crown{width:6vw;height:6vw;color:#ffd21f}
.awards .mvp small{display:block;font-size:1.2vw;font-weight:900;letter-spacing:.34em;color:#ffd21f}
.awards .mvp b{display:block;font-size:4.2vw}
.awards .mvp em{display:block;font-style:normal;font-size:1.5vw;font-weight:800;opacity:.85}
.awards .grid{display:flex;flex-wrap:wrap;justify-content:center;gap:1.2vw;width:92vw}
.awards .award{--tc:#888;width:21vw;padding:1vw 1.2vw;text-align:center;border-top:.5vw solid var(--tc);animation:aw-in .5s cubic-bezier(.2,1.4,.4,1) both}
.awards .award h3{margin:0;font-size:1.45vw;font-weight:900;text-transform:uppercase;color:#ffd27a}
.awards .award .val{display:block;font-size:2.9vw;margin:.2vw 0}
.awards .award .who{font-size:1.5vw;font-weight:900;display:flex;justify-content:center;gap:.5vw;align-items:center}
.awards .award .who i{width:1.6vw;height:1.6vw;border-radius:.4vw;background:var(--tc);display:grid;place-items:center;font-style:normal;font-size:1vw;color:var(--snl-ink)}
.awards .award p{margin:.35vw 0 0;font-size:1.05vw;font-weight:700;opacity:.7}
.awards .hint{font-size:1.1vw;font-weight:800;opacity:.6;letter-spacing:.14em}
@keyframes aw-fade{from{opacity:0}}
@keyframes aw-in{from{opacity:0;transform:translateY(3vw) scale(.8)}}
.pause{position:fixed;inset:0;z-index:30;display:grid;place-items:center;background:rgba(20,14,28,.62);backdrop-filter:blur(.4vw);font-family:var(--snl-font);color:var(--snl-paper)}
.pause[hidden]{display:none}
.pause .menu{width:36vw;padding:2vw 2.4vw;display:flex;flex-direction:column;gap:1.1vw;background:linear-gradient(180deg,#443859,#2b2438);border:.2vw solid rgba(var(--snl-paper-rgb),.3);border-radius:1.6vw;box-shadow:0 1vw 0 rgba(0,0,0,.35),0 2vw 5vw rgba(0,0,0,.5)}
.pause h2{margin:0;text-align:center;font-size:3vw;font-weight:900;text-transform:uppercase}
.pause .note{margin:-.6vw 0 0;text-align:center;font-size:1vw;font-weight:700;opacity:.65}
.pause label,.pause .opt{display:flex;align-items:center;justify-content:space-between;gap:1.4vw;font-size:1.5vw;font-weight:900}
.pause input[type=range]{flex:1;max-width:18vw;accent-color:var(--snl-accent);height:1.6vw}
.pause .seg{display:flex;gap:.3vw;background:rgba(0,0,0,.3);border-radius:2vw;padding:.3vw}
.pause button{font-family:inherit;font-weight:900;font-size:1.2vw;color:var(--snl-paper);background:transparent;border:0;border-radius:2vw;padding:.55vw 1.1vw;cursor:pointer}
.pause button[aria-pressed=true]{background:var(--snl-accent);color:var(--snl-ink)}
.pause button.wide{font-size:1.5vw;padding:.9vw;background:rgba(var(--snl-paper-rgb),.14)}
.pause button.primary{background:var(--snl-accent);color:var(--snl-ink)}
.pause button:focus-visible,.pause input:focus-visible{outline:.25vw solid #8fe4ff;outline-offset:.2vw}
.reduced-motion .bc *,.reduced-motion .victory *,.reduced-motion .research-banner{animation-duration:1ms!important;animation-delay:0s!important;transition:none!important}
.reduced-motion .turnbanner,.reduced-motion .callout,.reduced-motion .say span,.reduced-motion .sd-stamp{animation:none!important;translate:0}
.reduced-motion .dial.urgent .ring,.reduced-motion .sd-frame{animation:none!important}
`;
