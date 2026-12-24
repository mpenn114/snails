/** Root, type, scoreboard, top bar (round, timer dial, wind). Everything is sized in vw. */
export const HUD_BASE_CSS = `
.bc{position:fixed;inset:0;pointer-events:none;font-family:var(--snl-font);color:var(--snl-paper);z-index:3;overflow:hidden;line-height:1.1}
.bc[hidden]{display:none}
.bc .display{font-family:"Nunito","Inter Display","Inter",system-ui,sans-serif;font-weight:900;letter-spacing:.01em;-webkit-text-stroke:.32vw var(--snl-ink);paint-order:stroke fill;text-shadow:0 .28vw 0 var(--snl-ink),0 .5vw .9vw rgba(0,0,0,.45)}
.plate{background:linear-gradient(180deg,rgba(62,52,82,.94),rgba(var(--snl-ink-rgb),.94));border:.16vw solid rgba(var(--snl-paper-rgb),.28);border-radius:1.1vw;box-shadow:0 .4vw 0 rgba(0,0,0,.35),0 .7vw 1.6vw rgba(0,0,0,.3)}
.round{position:absolute;left:3vw;top:3vh;padding:.5vw 1.4vw .6vw;text-align:center}
.round small{display:block;font-size:.9vw;font-weight:900;letter-spacing:.24em;opacity:.7}
.round b{display:block;font-size:2.8vw;font-weight:900;font-variant-numeric:tabular-nums}
.next{position:absolute;left:10.5vw;top:3vh;padding:.4vw 1.1vw .5vw;border-bottom:.3vw solid var(--tc,#888);max-width:15vw}
.next[hidden]{display:none}
.next small{display:block;font-size:.75vw;font-weight:900;letter-spacing:.22em;opacity:.7}
.next b{display:block;font-size:1.25vw;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dial{position:absolute;left:50%;top:2.2vh;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center}
.dial .ring{position:relative;width:7vw;height:7vw;border-radius:50%;background:radial-gradient(circle,#433858 0 55%,var(--snl-ink) 56%);box-shadow:0 .4vw 0 rgba(0,0,0,.4),0 .8vw 1.6vw rgba(0,0,0,.35);border:.22vw solid var(--snl-paper);box-sizing:border-box}
.dial svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
.dial circle{fill:none;stroke-width:9;pathLength:100}
.dial .track{stroke:rgba(var(--snl-paper-rgb),.14)}
.dial .left{stroke:var(--tc,var(--snl-accent));stroke-linecap:round;stroke-dasharray:100 100;transition:stroke-dashoffset .9s linear,stroke .2s}
.dial .sec{position:absolute;inset:0;display:grid;place-items:center;font-size:3.1vw;font-variant-numeric:tabular-nums}
.dial .who{margin-top:-.6vw;position:relative;display:flex;align-items:center;gap:.6vw;padding:.35vw 1.4vw;font-size:1.55vw;font-weight:900;white-space:nowrap;border-bottom:.35vw solid var(--tc,var(--snl-accent))}
.dial.urgent .ring{border-color:#ff4d4d;animation:hud-pulse 1s ease-in-out infinite}
.dial.urgent .left{stroke:#ff4d4d}
.dial.urgent .sec{color:#ff8b7d}
@keyframes hud-pulse{0%,100%{transform:scale(1)}18%{transform:scale(1.16)}}
.wind{position:absolute;right:3vw;top:3vh;display:flex;align-items:center;gap:1vw;padding:.6vw 1.2vw .6vw .7vw}
.wind .compass{width:4.6vw;height:4.6vw;border-radius:50%;background:radial-gradient(circle,rgba(var(--snl-paper-rgb),.14),rgba(0,0,0,.35));border:.14vw solid rgba(var(--snl-paper-rgb),.35);display:grid;place-items:center}
.wind .compass svg{width:82%;height:82%;transition:transform .5s cubic-bezier(.3,1.4,.5,1)}
.wind small{display:block;font-size:.85vw;font-weight:900;letter-spacing:.2em;opacity:.7}
.wind b{display:block;font-size:1.7vw;font-weight:900;min-width:6vw}
.wind .bars{display:flex;gap:.22vw;margin-top:.3vw}
.wind .bars i{width:1.2vw;height:.6vw;transform:skewX(-20deg);background:rgba(var(--snl-paper-rgb),.18)}
.wind .bars i.on{background:linear-gradient(180deg,#bff3ff,#4fc3e8)}
.board{position:absolute;left:3vw;right:3vw;bottom:2.8vh;display:flex;justify-content:center;gap:1.1vw;align-items:flex-end}
.card{--tc:#888;position:relative;flex:1 1 0;max-width:23vw;min-width:0;padding:.7vw .9vw .75vw;display:flex;gap:.8vw;align-items:center;transition:transform .35s cubic-bezier(.3,1.5,.5,1),opacity .3s,filter .3s;opacity:.88}
.card.active{transform:translateY(-1.1vw) scale(1.05);opacity:1;border-color:var(--tc);box-shadow:0 0 0 .2vw var(--tc),0 0 2.4vw var(--tc),0 .6vw 1.6vw rgba(0,0,0,.4)}
.card.out{opacity:.5;filter:grayscale(.85)}
.card .badge{flex:none;width:3.3vw;height:3.3vw;border-radius:.9vw;display:grid;place-items:center;font-size:1.8vw;background:var(--tc);color:var(--tg,var(--snl-ink));box-shadow:inset 0 -.35vw 0 rgba(0,0,0,.22);border:.18vw solid var(--snl-paper);transform:rotate(-5deg)}
.card .body{flex:1;min-width:0}
.card .row{display:flex;justify-content:space-between;align-items:baseline;gap:.5vw}
.card .name{font-size:1.45vw;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card .hp{font-size:1.9vw;font-weight:900;font-variant-numeric:tabular-nums}
/* Five or six teams: the badge moves to the corner so team names get the whole card. */
.board:has(.card:nth-child(5)) .badge{position:absolute;left:-.5vw;top:-1.1vw;width:2.5vw;height:2.5vw;font-size:1.4vw;z-index:1}
.board:has(.card:nth-child(5)) .row{flex-direction:column;align-items:stretch;gap:0}
.board:has(.card:nth-child(5)) .name{font-size:1.2vw;padding-left:1.4vw;line-height:1.5}
.board:has(.card:nth-child(5)) .hp{align-self:flex-end;line-height:1.1}
.hbar{position:relative;height:1.05vw;margin:.3vw 0 .4vw;border-radius:1vw;background:rgba(0,0,0,.45);overflow:hidden;box-shadow:inset 0 .1vw .3vw rgba(0,0,0,.6)}
.hbar i{position:absolute;inset:0 auto 0 0;border-radius:1vw}
.hbar .ghost{background:#fff6e4;transition:width 1.1s cubic-bezier(.6,0,.4,1) .55s}
.hbar .fill{background:var(--tc);box-shadow:inset 0 .35vw 0 rgba(255,255,255,.3),inset 0 -.25vw 0 rgba(0,0,0,.22);transition:width .35s ease-out}
.card.hurt{animation:hud-jolt .4s}
@keyframes hud-jolt{20%{margin-left:-.5vw}40%{margin-left:.45vw}60%{margin-left:-.3vw}80%{margin-left:.2vw}}
.pips{display:flex;align-items:center;gap:.3vw;font-size:.9vw;font-weight:800;min-height:1.1vw}
.pips i{width:1.15vw;height:1.15vw;border-radius:50%;background:radial-gradient(circle at 50% 50%,transparent 0 12%,var(--snl-ink) 13% 22%,transparent 23% 38%,var(--snl-ink) 39% 46%,transparent 47%),var(--tc);border:.12vw solid var(--snl-paper)}
.pips i.dead{background:rgba(0,0,0,.5);border-color:rgba(var(--snl-paper-rgb),.3)}
.pips .extra{margin-left:auto;white-space:nowrap;opacity:.9}
.card .research{display:flex;align-items:center;gap:.35vw;margin-top:.35vw;padding:.15vw .45vw;border-radius:.6vw;background:rgba(0,0,0,.34);font-size:.95vw;font-weight:800;white-space:nowrap}
.card .research:empty{display:none}
.card .research .snl-icon{flex:none;width:1.35vw;height:1.35vw}
.card .research .tech{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.card .research b{flex:none;color:#ffd666;font-variant-numeric:tabular-nums}
@keyframes hud-glow{50%{opacity:.35}}
`;
