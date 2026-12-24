/** Stylesheet for the in-match controls (injected once by `mountControls`). */
export const CONTROLS_CSS = `
.ctl{position:fixed;inset:0;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;font-family:var(--snl-font)}
.ctl *{touch-action:none;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
.ctl-own{position:absolute;inset:0;display:none;
  --safe-r:env(safe-area-inset-right);--safe-b:env(safe-area-inset-bottom);
  --fire:100px;--arc:118px;--side:66px;--wpn:76px;
  --cx:calc(16px + var(--fire) / 2 + var(--safe-r));--cy:calc(18px + var(--fire) / 2 + var(--safe-b));--stick:148px}
.ctl.mine .ctl-own{display:block}
.ctl-own>*{pointer-events:auto}
.ctl-stick{position:absolute;left:calc(16px + env(safe-area-inset-left));bottom:calc(18px + var(--safe-b));width:var(--stick);height:var(--stick);border-radius:50%;
  background:radial-gradient(circle,rgba(var(--snl-ink-rgb),.28) 0 45%,rgba(var(--snl-ink-rgb),.55) 100%);border:2.5px solid rgba(var(--snl-paper-rgb),.45);
  box-shadow:0 4px 14px rgba(0,0,0,.28),inset 0 0 0 6px rgba(var(--snl-paper-rgb),.06)}
.ctl-stick>.snl-icon{position:absolute;inset:8%;width:84%;height:84%;color:rgba(var(--snl-paper-rgb),.3);pointer-events:none}
.ctl-knob{position:absolute;left:50%;top:50%;width:44%;height:44%;margin:-22% 0 0 -22%;border-radius:50%;pointer-events:none;
  background:radial-gradient(circle at 36% 30%,#fffdf6,#e9dcb8 60%,#c9b68a);border:2.5px solid var(--snl-ink);box-shadow:0 5px 0 rgba(0,0,0,.28),0 6px 14px rgba(0,0,0,.35)}
.ctl-aim{position:absolute;right:0;top:20%;bottom:0;width:50%}
.ctl.aiming .ctl-aim{inset:0;width:auto}
.ctl.aiming .ctl-stick,.ctl.aiming .ctl-jump,.ctl.aiming .ctl-flip,.ctl.aiming .ctl-pills{display:none}
.ctl.aiming .ctl-wbtn{--dx:var(--arc);--dy:0px}
.ctl-power,.ctl-nudge,.ctl-next{display:none}
.ctl.aiming .ctl-power{display:flex}
.ctl-power{--p:50%;position:absolute;right:calc(10px + var(--safe-r));bottom:calc(var(--cy) + var(--fire) / 2 + 14px);width:64px;height:min(250px,calc(100% - var(--cy) - var(--fire) / 2 - 84px));
  flex-direction:column;align-items:center;gap:6px;cursor:ns-resize}
.ctl-power-track{position:relative;flex:1;width:30px;border-radius:16px;background:rgba(var(--snl-ink-rgb),.8);border:2.5px solid var(--snl-paper);box-shadow:0 4px 12px rgba(0,0,0,.35);pointer-events:none}
.ctl-power-fill{position:absolute;left:3px;right:3px;bottom:3px;height:calc(var(--p) - 6px);border-radius:12px;background:linear-gradient(0deg,#9ae4ee,#ffd23e 60%,#ff5a36);background-attachment:fixed}
.ctl-power-knob{position:absolute;left:50%;bottom:var(--p);width:56px;height:26px;margin:0 0 -13px -28px;border-radius:13px;background:linear-gradient(180deg,#fffdf6,#e2d0a2);border:2.5px solid var(--snl-ink);box-shadow:0 3px 0 rgba(0,0,0,.35)}
.ctl-power-pct{padding:1px 8px;border-radius:999px;background:var(--snl-ink);color:var(--snl-paper);font:900 var(--snl-text-s) var(--snl-font);font-variant-numeric:tabular-nums}
.ctl-power:focus-visible{outline:3px solid var(--snl-foam);border-radius:12px}
.ctl.aiming .ctl-nudge{display:grid}
.ctl-power-last{position:absolute;left:-6px;right:-6px;height:3px;margin-bottom:-1px;background:var(--snl-paper);box-shadow:0 0 0 1px var(--snl-ink);pointer-events:none}
.ctl-power-last[hidden]{display:none}
.ctl-cross{display:none;position:fixed;left:50%;top:28%;width:34px;height:34px;margin:-17px 0 0 -17px;pointer-events:none;border-radius:50%;border:2px solid var(--snl-paper);box-shadow:0 0 0 2px rgba(0,0,0,.5),inset 0 0 0 2px rgba(0,0,0,.5)}
.ctl-cross::before,.ctl-cross::after{content:'';position:absolute;background:var(--snl-paper);box-shadow:0 0 0 1px rgba(0,0,0,.6)}
.ctl-cross::before{left:50%;top:-9px;bottom:-9px;width:2px;margin-left:-1px}
.ctl-cross::after{top:50%;left:-9px;right:-9px;height:2px;margin-top:-1px}
.ctl.aiming .ctl-cross{display:block}
.ctl.blocked .ctl-cross{border-color:#ff3b30}
.ctl.blocked .ctl-cross::before,.ctl.blocked .ctl-cross::after{background:#ff3b30}
.ctl-blocked{display:none;position:fixed;left:50%;top:calc(28% + 38px);transform:translateX(-50%);width:max-content;max-width:80vw;pointer-events:none;
  flex-wrap:wrap;align-items:center;justify-content:center;column-gap:6px;padding:5px 14px;border-radius:14px;background:#c4231b;color:#fff;border:2px solid #fff;font:700 var(--snl-text-s) var(--snl-font);text-align:center}
.ctl-blocked svg{width:20px;height:20px}.ctl-blocked b{font-size:var(--snl-text-m)}.ctl-blocked span{flex-basis:100%}
.ctl.blocked .ctl-blocked{display:flex}
.ctl.blocked .ctl-fire{filter:saturate(.35)}
.ctl-fire.refused{animation:ctl-shake .35s}
@keyframes ctl-shake{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}
@media (orientation:portrait){.ctl-cross{top:30%}.ctl-blocked{top:calc(30% + 38px)}}
@media (orientation:portrait){.ctl.aiming .ctl-aimbtn{--dx:78px;--dy:84px}.ctl.aiming .ctl-wbtn{--dx:100px;--dy:172px}.ctl.aiming .ctl-eyes{left:54%;width:118px}}
@media (orientation:portrait){body:has(.ctl.aiming) .spec-hp{display:none}}
.ctl-nudge svg{width:20px;height:20px;pointer-events:none}
.ctl-nudge{position:absolute;left:calc(4px + env(safe-area-inset-left));bottom:calc(4px + var(--safe-b));grid-template-areas:'. u .' 'l d r';grid-template-columns:48px 48px 48px;gap:2px}
.ctl-nudge button{width:48px;height:48px;border-radius:12px;opacity:.75;border:2px solid rgba(var(--snl-paper-rgb),.5);background:rgba(var(--snl-ink-rgb),.7);color:var(--snl-paper);font:700 18px var(--snl-font);cursor:pointer}
.ctl-nudge button:active{background:var(--snl-accent);color:var(--snl-ink)}
.ctl-nudge [data-n=up]{grid-area:u}.ctl-nudge [data-n=down]{grid-area:d}.ctl-nudge [data-n=left]{grid-area:l}.ctl-nudge [data-n=right]{grid-area:r}
.ctl.aiming .ctl-next{display:flex}
.ctl-next{position:absolute;left:calc(12px + env(safe-area-inset-left));bottom:calc(172px + var(--safe-b));min-height:48px;padding:0 14px;align-items:center;gap:8px;border-radius:999px;
  border:2px solid rgba(var(--snl-paper-rgb),.5);background:rgba(var(--snl-ink-rgb),.82);color:var(--snl-paper);font:800 var(--snl-text-s) var(--snl-font);cursor:pointer}
.ctl-next .snl-icon{width:22px;height:22px;pointer-events:none}
.ctl-btn{--s:var(--side);--dx:0px;--dy:0px;--lip:#171322;position:absolute;width:var(--s);height:var(--s);padding:0;
  right:calc(var(--cx) + var(--dx) - var(--s) / 2);bottom:calc(var(--cy) + var(--dy) - var(--s) / 2);
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;border-radius:50%;border:2.5px solid var(--snl-ink);
  color:var(--snl-paper);font:800 var(--snl-text-xs) / 1.1 var(--snl-font);cursor:pointer;
  background:linear-gradient(180deg,#54486f,#2f2842);box-shadow:0 5px 0 var(--lip),0 8px 16px rgba(0,0,0,.35),inset 0 2px 0 rgba(255,255,255,.22);transition:transform .07s,box-shadow .07s}
.ctl-btn .snl-icon{width:52%;height:52%;pointer-events:none}
.ctl-btn:active,.ctl-fire.charging{transform:translateY(4px);box-shadow:0 1px 0 var(--lip),0 2px 6px rgba(0,0,0,.35),inset 0 2px 0 rgba(255,255,255,.18)}
.ctl-btn:focus-visible{outline:3px solid var(--snl-foam);outline-offset:3px}
.ctl-btn:disabled{opacity:.45}
.ctl-fire{--s:var(--fire);--lip:#a1420f;color:#fff;font-size:var(--snl-text-m);text-shadow:0 1px 2px rgba(0,0,0,.4);
  background:radial-gradient(circle at 40% 28%,#ffb56b,var(--snl-accent) 55%,#e8641f);z-index:1}
.ctl-fire .snl-icon{width:48%;height:48%;color:#fff}
.ctl-jump{--dx:var(--arc);--lip:#14536e;background:linear-gradient(180deg,#4fb3de,#2a7f9e)}
.ctl-aimbtn{--dx:calc(var(--arc) * .72);--dy:calc(var(--arc) * .72)}
.ctl-aimbtn.on{background:linear-gradient(180deg,#ffd666,#f2a93b);--lip:#9b6512;color:var(--snl-ink)}
.ctl-aimbtn.hint{animation:ctl-pulse 1.6s ease-out infinite}
@keyframes ctl-pulse{0%{outline:3px solid rgba(var(--snl-paper-rgb),.9);outline-offset:0}100%{outline:3px solid rgba(var(--snl-paper-rgb),0);outline-offset:12px}}
.ctl-wbtn{--s:var(--wpn);--dy:var(--arc);background:linear-gradient(180deg,#fff6dd,#e8d5a4);--lip:#8d7644;color:var(--snl-ink)}
.ctl-wbtn .snl-icon{width:74%;height:74%}
.ctl-badge{position:absolute;top:-6px;right:-6px;min-width:24px;height:24px;box-sizing:border-box;padding:0 5px;border-radius:12px;display:flex;align-items:center;justify-content:center;
  background:var(--snl-accent);color:var(--snl-ink);border:2.5px solid var(--snl-ink);font:900 var(--snl-text-xs) var(--snl-font);pointer-events:none}
.ctl-pills{position:absolute;right:calc(14px + var(--safe-r));bottom:calc(var(--cy) + var(--arc) + var(--wpn) / 2 + 18px);display:flex;gap:8px}
.ctl-end,.ctl-hide{min-height:48px;padding:0 14px;display:flex;align-items:center;gap:8px;
  border-radius:999px;border:2px solid rgba(var(--snl-paper-rgb),.35);background:rgba(var(--snl-ink-rgb),.82);color:var(--snl-paper);font:800 var(--snl-text-s) var(--snl-font);cursor:pointer;box-shadow:0 4px 0 rgba(0,0,0,.35)}
.ctl-end .snl-icon,.ctl-hide .snl-icon{width:20px;height:20px;pointer-events:none}
.ctl-end:active,.ctl-hide:active{transform:translateY(3px);box-shadow:0 1px 0 rgba(0,0,0,.35)}
.ctl-end.arm,.ctl-hide.arm{background:var(--snl-accent);color:var(--snl-ink);border-color:var(--snl-ink)}
.ctl-jump small{position:absolute;bottom:-9px;display:flex;align-items:center;gap:2px;padding:0 6px;border-radius:999px;background:var(--snl-ink);color:var(--snl-paper);font:800 10px / 15px var(--snl-font);pointer-events:none}
.ctl-jump small .snl-icon{width:11px;height:11px}
.ctl-jump.holding{animation:ctl-hold .35s ease-in forwards}
@keyframes ctl-hold{from{outline:4px solid rgba(var(--snl-paper-rgb),.1);outline-offset:8px}to{outline:4px solid var(--snl-paper);outline-offset:0}}
.ctl-flip{--s:48px;--dx:calc(var(--arc) + 22px);--dy:calc(var(--side) + 6px);--lip:#14536e;background:linear-gradient(180deg,#4fb3de,#2a7f9e)}
.ctl-btn.ctl-flip .snl-icon{width:62%;height:62%}
.ctl-btn.ctl-shell{--s:calc(var(--fire) + 16px);--lip:#3d2a78;display:none;z-index:3;font-size:var(--snl-text-s);text-align:center;background:radial-gradient(circle at 40% 28%,#c9b0ff,#8b64d8 55%,#5d3fa8);animation:ctl-pulse 1s ease-out infinite}
.ctl-shell .snl-icon{width:46%;height:46%}
.ctl-shell-time{position:absolute;top:-8px;right:-4px;min-width:32px;height:32px;border-radius:16px;display:flex;align-items:center;justify-content:center;background:var(--snl-paper);color:var(--snl-ink);border:2.5px solid var(--snl-ink);font:900 var(--snl-text-m) var(--snl-font)}
.ctl-shell-time:empty{display:none}
.ctl.retreat .ctl-btn.ctl-shell{display:flex}
/* A phone whose browser bar takes the height: the pills sit between the stick and Jump instead. */
@media (orientation:landscape) and (max-height:330px){.ctl-pills{right:auto;left:calc(50% - 26px);transform:translateX(-50%);bottom:calc(8px + var(--safe-b))}.ctl-blocked{max-width:min(80vw,270px);padding:3px 8px}}
.ctl.retreat .ctl-fire,.ctl.retreat .ctl-pills,.ctl.retreat .ctl-aim,.ctl.retreat .ctl-power,.ctl.retreat .ctl-nudge,.ctl.retreat .ctl-next{display:none}
.ctl.retreat .ctl-aimbtn,.ctl.retreat .ctl-wbtn{opacity:.3;pointer-events:none}
.ctl-gauge{position:absolute;width:134px;height:134px;right:calc(var(--cx) - 67px);bottom:calc(var(--cy) - 67px);pointer-events:none;display:none}
.ctl-gauge.on,.ctl-gauge.hint{display:block}
.ctl-gauge-fill{--p:0%;position:absolute;inset:0;border-radius:50%;
  background:conic-gradient(from 225deg,#9ae4ee,#ffd23e calc(var(--p) * .55),#ff5a36 var(--p),rgba(var(--snl-ink-rgb),.75) var(--p));
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 13px),#000 calc(100% - 12px));mask:radial-gradient(farthest-side,transparent calc(100% - 13px),#000 calc(100% - 12px))}
.ctl-gauge.hint:not(.on) .ctl-gauge-fill,.ctl-gauge.hint:not(.on) .ctl-gauge-pct{display:none}
.ctl-gauge-pct{position:absolute;z-index:2;left:50%;bottom:21px;transform:translateX(-50%);min-width:3.4em;box-sizing:border-box;text-align:center;padding:1px 8px;border-radius:999px;background:var(--snl-ink);color:var(--snl-paper);
  border:2px solid var(--snl-paper);font:900 var(--snl-text-m) var(--snl-font);font-variant-numeric:tabular-nums}
.ctl-gauge-hint{position:absolute;right:8px;bottom:124px;display:none;width:max-content;max-width:230px;padding:8px 14px;border-radius:14px;background:var(--snl-ink);
  border:2px solid var(--snl-accent);color:var(--snl-paper);font:700 var(--snl-text-s) var(--snl-font);text-align:center}
.ctl-gauge.hint:not(.on) .ctl-gauge-hint{display:block}
.ctl-hud{position:relative;width:56px;height:56px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:50%;
  background:var(--snl-ink);box-shadow:0 4px 0 rgba(0,0,0,.3),0 6px 14px rgba(0,0,0,.3);color:var(--snl-paper);order:0}
.ctl-hud svg{position:absolute;inset:3px;transform:rotate(-90deg)}
.ctl-hud circle{fill:none;stroke-width:5}
.ctl-ring-bg{stroke:rgba(var(--snl-paper-rgb),.18)}
.ctl-ring{stroke:var(--snl-foam);stroke-linecap:round;stroke-dasharray:100;transition:stroke-dashoffset .25s linear}
.ctl-time{position:relative;font:900 var(--snl-text-l) var(--snl-font);font-variant-numeric:tabular-nums}
.ctl-time.long{font-size:var(--snl-text-s)}
.ctl-time.warn{color:var(--snl-accent)}
.ctl-hud.warn .ctl-ring{stroke:var(--snl-accent)}
.ctl-hud.warn{animation:ctl-beat 1s ease-in-out infinite}
@keyframes ctl-beat{50%{transform:scale(1.09)}}
@media (max-width:380px){.ctl-own{--fire:92px;--arc:104px;--side:56px;--wpn:64px;--stick:132px}.ctl-stick{left:calc(12px + env(safe-area-inset-left))}}
@media (max-height:480px){.ctl-own{--fire:92px;--arc:108px;--side:60px;--wpn:64px;--stick:132px}}
@media (prefers-reduced-motion:reduce){.ctl-aimbtn.hint,.ctl-hud.warn,.ctl-btn.ctl-shell{animation:none}.ctl-aimbtn.hint{outline:3px solid var(--snl-paper)}.ctl-btn,.ctl-ring{transition:none}}
`;
