/** Stylesheet of the spectating banner, waiting card, own-snail list, flash and end screen. */
export const SPECTATE_CSS = `
.spec{position:fixed;inset:0;pointer-events:none;font-family:var(--snl-font);color:var(--snl-paper)}
.spec-banner{position:absolute;top:calc(8px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);box-sizing:border-box;flex:0 1 auto;min-width:0;min-height:52px;display:flex;align-items:center;gap:8px;order:1;
  padding:4px 14px 4px 6px;border-radius:999px;pointer-events:none;color:var(--snl-paper);font-family:var(--snl-font);background:rgba(var(--snl-ink-rgb),.95);border:2.5px solid var(--c,#888);box-shadow:0 4px 0 rgba(0,0,0,.3),0 6px 14px rgba(0,0,0,.3)}
.spec-glyph{width:36px;height:36px;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--c,#888);color:var(--on,#fff);font-size:18px;box-shadow:inset 0 -3px 0 rgba(0,0,0,.25)}
.spec-text{min-width:0;display:flex;flex-direction:column;line-height:1.15}
.spec-title{font-weight:900;font-size:var(--snl-text-s);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.spec-hint{font-size:var(--snl-text-xs);font-weight:700;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.spec-hint:empty{display:none}
.spec-wait{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(14px + env(safe-area-inset-bottom));width:min(420px,calc(100% - 24px));box-sizing:border-box;padding:12px 14px 14px;border-radius:24px;
  background:linear-gradient(180deg,rgba(63,52,88,.96),rgba(36,31,52,.96));border:2px solid rgba(var(--snl-paper-rgb),.18);box-shadow:0 10px 28px rgba(0,0,0,.45);text-align:center}
.spec-wait h2{margin:0;font:900 var(--snl-text-l) var(--snl-font)}
.spec-wait p{margin:2px 0 10px;font-size:var(--snl-text-xs);font-weight:700;opacity:.75}
.spec-order{display:grid;grid-template-columns:1fr 1fr;gap:5px 10px;list-style:none;margin:0;padding:0;text-align:left}
.spec-order li{min-width:0;display:flex;align-items:center;gap:7px;font-size:var(--snl-text-xs);font-weight:800;line-height:1.15;opacity:.75}
.spec-order li.active,.spec-order li.mine{opacity:1}
.spec-order i{width:28px;height:28px;flex:none;box-sizing:border-box;border-radius:50%;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:14px;color:var(--on,#fff);background:var(--c);box-shadow:inset 0 -3px 0 rgba(0,0,0,.2);border:2.5px solid rgba(255,255,255,.45)}
.spec-order li.active i{border-color:#fff;animation:spec-pulse 1.6s ease-in-out infinite}
.spec-order li.active{font-size:var(--snl-text-s)}
.spec-order span{min-width:0;overflow-wrap:anywhere}
.spec-tips{margin:0 0 10px;padding:8px 10px;list-style:none;border-radius:12px;background:var(--snl-paper);color:var(--snl-ink);font-size:var(--snl-text-s);font-weight:800;line-height:1.3}
.spec-tips[hidden]{display:none}
.spec-wait.tips>p{display:none}
@keyframes spec-pulse{50%{box-shadow:0 0 0 6px rgba(255,255,255,.18),inset 0 -3px 0 rgba(0,0,0,.25)}}
.spec-hp{list-style:none;margin:0;padding:6px 8px;border-radius:14px;background:rgba(var(--snl-ink-rgb),.8);font-size:var(--snl-text-xs);font-weight:800;color:var(--snl-paper);font-family:var(--snl-font);order:10}
.spec-hp li{display:grid;grid-template-columns:1fr auto;column-gap:4px;margin-bottom:3px}
.spec-hp i{grid-column:1/-1;height:5px;border-radius:3px;background:rgba(0,0,0,.45);overflow:hidden}
.spec-hp b{display:block;height:100%;background:#7bd88f}
.spec-hp li.low b{background:var(--snl-accent)}
.spec-hp li.dead{opacity:.4;text-decoration:line-through}
.spec-flash{position:absolute;inset:0;display:none;align-items:center;justify-content:center;font-size:var(--snl-text-xxl);
  font-weight:900;background:radial-gradient(rgba(var(--snl-accent-rgb),.55),rgba(var(--snl-accent-rgb),0) 70%);text-shadow:0 3px 0 rgba(var(--snl-ink-rgb),.9),0 2px 16px rgba(var(--snl-ink-rgb),.9)}
.spec-flash.on{display:flex;animation:spec-fade 1.2s ease-out forwards}
@keyframes spec-fade{0%{opacity:0;transform:scale(.8)}20%{opacity:1;transform:scale(1.1)}100%{opacity:0;transform:scale(1)}}
.rx{pointer-events:auto;margin-top:10px;display:flex;flex-direction:column;gap:8px}
.rx button{min-height:48px;padding:0;border-radius:14px;border:2.5px solid var(--snl-ink);color:var(--snl-paper);font:900 var(--snl-text-s) var(--snl-font);cursor:pointer;background:linear-gradient(180deg,#54486f,#2f2842);box-shadow:0 4px 0 #171322}
.rx button:active{transform:translateY(3px);box-shadow:0 1px 0 #171322}
.rx button:focus-visible{outline:3px solid var(--snl-foam);outline-offset:2px}
.rx button:disabled{opacity:.45;cursor:default}
.rx button[aria-pressed=true]{opacity:1;background:linear-gradient(180deg,#ffd666,#f2a93b);color:var(--snl-ink)}
.rx-predict{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.rx-score{margin:0!important}
.rx-emotes{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.rx-emotes .snl-icon{width:34px;height:34px;pointer-events:none}
@media (max-height:480px){.spec-wait{left:auto;right:calc(12px + env(safe-area-inset-right));transform:none;width:300px;padding:8px 10px 10px}.spec-wait>p,.spec-wait .spec-order{display:none}.rx{margin-top:6px;gap:6px}}
@media (max-width:420px){.spec-title{white-space:normal;line-height:1.05}}
@media (max-height:700px) and (min-height:481px){.spec-wait{padding:8px 12px 10px}.spec-wait h2{font-size:var(--snl-text-m)}.spec-wait>p{display:none}.spec-order{gap:3px 8px}.spec-order i{width:22px;height:22px;font-size:11px}.spec-order li.active i{width:26px;height:26px}.spec-tips{margin:4px 0 6px;padding:5px 8px;font-size:var(--snl-text-xs)}.rx{margin-top:6px;gap:5px}}
@media (max-height:480px){.spec-tips{margin:4px 0 0;padding:5px 8px;font-size:var(--snl-text-xs)}.spec-wait.tips .rx-emotes,.rx-score{display:none}}
@media (prefers-reduced-motion:reduce){.spec-flash.on{animation:none;opacity:1}.spec-order li.active i{animation:none}}
.spec-end{position:absolute;inset:0;display:none;flex-direction:column;gap:12px;align-items:center;justify-content:center;
  background:radial-gradient(circle at 50% 35%,rgba(90,70,130,.97),rgba(var(--snl-ink-rgb),.98));pointer-events:auto;font-size:var(--snl-text-xl);padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;font-weight:800;text-align:center}
.spec-end.on{display:flex}
.spec-end svg{width:120px;height:120px;color:#ffcf4d}
.spec-end small{font-size:var(--snl-text-m);font-weight:400;opacity:.8}
/* Short screens: the host's rematch buttons take the bottom, so the title moves up beside the cup. */
@media (max-height:480px){.spec-end{flex-direction:row;flex-wrap:wrap;align-content:center;padding-bottom:140px}.spec-end svg{width:64px;height:64px}.spec-end small{display:none}}`;
