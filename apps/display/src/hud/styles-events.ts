/** Turn banner, weapon callout, announcer line, kill feed, combat text, sudden death. */
export const HUD_EVENT_CSS = `
.turnbanner{position:absolute;left:-5vw;right:-5vw;top:15%;height:8.6vw;display:grid;place-items:center;transform:rotate(-3deg);animation:tb-life 2.6s both}
.turnbanner .band{position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,255,255,.28),transparent 38%,rgba(0,0,0,.22)),var(--tc);border-block:.5vw solid var(--snl-paper);box-shadow:0 0 0 .4vw var(--snl-ink),0 1vw 3vw rgba(0,0,0,.45);animation:tb-band .45s cubic-bezier(.2,1.1,.3,1) both}
.turnbanner .stripes{position:absolute;inset:0;opacity:.16;background:repeating-linear-gradient(115deg,#fff 0 2.2vw,transparent 2.2vw 4.8vw);animation:tb-stripes 2.6s linear both}
.turnbanner .words{scale:.7;position:relative;text-align:center;animation:tb-words .55s cubic-bezier(.2,1.5,.4,1) .12s both}
.turnbanner .big{font-size:6.2vw;text-transform:uppercase;white-space:nowrap}
.turnbanner .small{font-size:1.7vw;font-weight:900;letter-spacing:.34em;text-transform:uppercase;text-shadow:0 .15vw .3vw var(--snl-ink)}
@keyframes tb-life{0%,82%{opacity:1;translate:0}100%{opacity:0;translate:14vw}}
@keyframes tb-band{from{transform:scaleX(0);transform-origin:left}}
@keyframes tb-words{from{opacity:0;transform:translateX(-24vw) skewX(-14deg)}}
@keyframes tb-stripes{to{background-position:18vw 0}}
.callout{position:absolute;left:3vw;bottom:19vh;display:flex;align-items:center;gap:1vw;padding:.7vw 1.8vw .7vw .9vw;border-left:.6vw solid var(--tc);animation:co-in 2.8s both}
.callout .wicon{width:3.6vw;height:3.6vw;color:var(--snl-paper)}
.callout small{display:block;font-size:1vw;font-weight:900;letter-spacing:.2em;text-transform:uppercase;opacity:.75}
.callout b{display:block;font-size:2.4vw;font-weight:900;text-transform:uppercase}
@keyframes co-in{0%{opacity:0;transform:translateX(-12vw)}10%{opacity:1;transform:translateX(.6vw)}14%,85%{opacity:1;transform:none}100%{opacity:0;transform:translateX(-6vw)}}
.say{position:absolute;left:35vw;right:3vw;bottom:calc(var(--cards,17vh) + 1.6vh);text-align:center}
.say span{display:inline-block;max-width:58vw;font-size:2.4vw;animation:say-life 4.2s both}
@keyframes say-life{0%{opacity:0;transform:scale(.6) translateY(2vw)}8%{opacity:1;transform:scale(1.06)}12%,88%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-1vw)}}
.feed{position:absolute;right:3vw;top:16vh;display:flex;flex-direction:column;align-items:flex-end;gap:.55vw}
.feed .entry{display:flex;align-items:center;gap:.7vw;padding:.35vw .9vw;font-size:1.4vw;font-weight:900;animation:feed-in .35s cubic-bezier(.2,1.4,.4,1) both;transition:opacity .5s}
.feed .entry.gone{opacity:0}
.feed .wicon{width:1.8vw;height:1.8vw;opacity:.9}
.feed .tag{display:inline-flex;align-items:center;gap:.35vw;border-bottom:.22vw solid var(--tc)}
.feed .how{font-size:1vw;letter-spacing:.14em;text-transform:uppercase;opacity:.65}
@keyframes feed-in{from{opacity:0;transform:translateX(12vw)}}
.combat{position:absolute;inset:0}
.combat .ct{position:absolute;left:0;top:0;white-space:nowrap;text-align:center;will-change:transform}
.combat .ct>span{display:block;translate:-50% -50%;animation:ct-pop .4s cubic-bezier(.2,2,.4,1) both}
.ct.damage>span{color:#fff1a8}.ct.damage.critical>span{color:#ff7a3d}
.ct.heal>span{color:#8df09a}.ct.splash>span{color:#8fe4ff}.ct.miss>span{color:#e8e2f0}.ct.tag>span{color:#ffd21f}
.combat .ct small{display:block;font-size:.45em;letter-spacing:.14em;color:#fff}
@keyframes ct-pop{from{scale:.2;opacity:0}}
.sd-frame{position:absolute;inset:0;box-shadow:inset 0 0 9vw rgba(255,40,40,.55),inset 0 0 0 .45vw rgba(255,70,60,.9);animation:hud-glow 1.3s ease-in-out infinite}
.sd-warning{position:absolute;left:3vw;top:14vh;padding:.4vw 1vw;font-size:1.15vw;font-weight:900;color:#ffb3a8}
.bc.over .board,.bc.over .dial,.bc.over .wind,.bc.over .round,.bc.over .next,.bc.over .feed,.bc.over .say,.bc.over .sd-chip,.bc.over .sd-warning{display:none}
.sd-chip{position:absolute;left:3vw;top:14vh;padding:.45vw 1.2vw;font-size:1.3vw;font-weight:900;letter-spacing:.12em;text-transform:uppercase;background:repeating-linear-gradient(135deg,#d62a2a 0 1vw,#a81818 1vw 2vw);border:.2vw solid var(--snl-paper);border-radius:.8vw;max-width:19vw}
.sd-stamp{position:absolute;inset:0;display:grid;place-items:center;align-content:center;background:radial-gradient(circle,rgba(120,0,0,.35),rgba(20,0,0,.72));animation:sd-life 3.6s both;text-align:center}
.sd-stamp .big{font-size:10vw;color:#ff5447;animation:sd-slam .5s cubic-bezier(.2,1.6,.4,1) both;text-transform:uppercase;white-space:nowrap}
.sd-stamp .small{font-size:2.4vw;font-weight:900;margin-top:1vw}
@keyframes sd-slam{from{scale:3.2;opacity:0}}
@keyframes sd-life{80%{opacity:1}100%{opacity:0;visibility:hidden}}
.research-banner-slot{position:fixed;top:66vh;right:1.2vw;pointer-events:none;z-index:4}
.research-banner{padding:.35vw 1vw;font-size:1.15vw;font-weight:900;font-family:var(--snl-font);color:var(--snl-paper);background:rgba(var(--snl-ink-rgb),.9);border-bottom:.4vw solid;border-radius:var(--snl-radius);white-space:nowrap;animation:banner-in .35s ease-out}
@keyframes banner-in{from{opacity:0;transform:translateY(-2vh) scale(.94)}}
`;

/** Instant replay letterbox and lower third. */
export const HUD_REPLAY_CSS = `
.replay{position:fixed;inset:0;z-index:12;pointer-events:none;font-family:var(--snl-font);color:var(--snl-paper)}
.replay[hidden]{display:none}
.replay .bar{position:absolute;left:0;right:0;height:5vh;background:#140e1c;animation:rp-bar .35s ease-out both}
.replay .bar.top{top:0}.replay .bar.bottom{bottom:0}
.replay .lower{position:absolute;left:4vw;bottom:8vh;display:flex;align-items:center;gap:1.2vw;padding:.6vw 1.6vw .6vw .8vw;background:var(--snl-ink);border:.2vw solid var(--snl-paper);border-radius:3vw;box-shadow:0 .5vw 0 rgba(0,0,0,.4);animation:rp-in .45s cubic-bezier(.2,1.5,.4,1) both}
.replay b{display:flex;align-items:center;gap:.6vw;padding:.3vw 1.1vw;border-radius:2vw;background:#ff5247;font-size:1.8vw;font-weight:900;letter-spacing:.2em}
.replay u{width:.9vw;height:.9vw;border-radius:50%;background:var(--snl-paper);animation:rp-blink 1s steps(2) infinite}
.replay span{font-size:2.2vw;font-weight:900;text-transform:uppercase}
.replay small{font-size:.95vw;font-weight:800;opacity:.6;letter-spacing:.14em}
@keyframes rp-bar{from{transform:scaleY(0)}}
@keyframes rp-in{from{opacity:0;translate:-6vw 0}}
@keyframes rp-blink{to{opacity:.15}}
.replaying .bc .board,.replaying .bc .turnbanner,.replaying .bc .callout,.replaying .bc .say,.replaying .bc .next{visibility:hidden}
.reduced-motion .replay *{animation:none!important}
`;
