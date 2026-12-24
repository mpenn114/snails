import { injectMenuStyles } from '@snails/render';

/** Phone menu styles (join and lobby screens); builds on the shared `m-*` classes from `@snails/render`. */
export const CONTROLLER_MENU_CSS = `
.join{pointer-events:auto;position:fixed;inset:0;display:flex;flex-direction:column;gap:14px;justify-content:center;box-sizing:border-box;
  padding:max(14px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(20px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));
  background:radial-gradient(120% 60% at 15% -8%,rgba(255,170,90,.35),transparent 60%),radial-gradient(90% 60% at 100% 110%,rgba(42,127,158,.55),transparent 60%),linear-gradient(165deg,#4a3a70 0%,#2b2245 45%,#173a37 100%);
  touch-action:manipulation;overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch}
.join>*{width:100%;max-width:460px;margin-left:auto;margin-right:auto;box-sizing:border-box;flex-shrink:0}
.join h1{margin:0}
.join button{font-family:inherit;font-weight:800;font-size:var(--snl-text-m);min-height:48px;padding:10px 20px;border:0;border-radius:999px;color:var(--snl-paper);cursor:pointer;
  background:linear-gradient(180deg,rgba(var(--snl-paper-rgb),.2),rgba(var(--snl-paper-rgb),.1));box-shadow:0 3px 0 rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.18);transition:transform .08s,filter .15s,box-shadow .08s}
.join button:hover{filter:brightness(1.12)}
.join button:active{transform:translateY(3px);box-shadow:0 0 0 rgba(0,0,0,.3)}
.join button:focus-visible,.join input:focus-visible,.join select:focus-visible,.join summary:focus-visible{outline:3px solid var(--snl-foam);outline-offset:2px}
.join button:disabled{opacity:.4;cursor:default;filter:none;transform:none}
.join button.primary{background:linear-gradient(180deg,#ffd27a,var(--snl-accent));color:var(--snl-ink);box-shadow:0 4px 0 #b4561a,0 8px 16px rgba(255,138,61,.3),inset 0 1px 0 rgba(255,255,255,.5)}
.join input:not([type=checkbox]),.join select{font-family:inherit;font-weight:700;font-size:var(--snl-text-m);min-height:48px;box-sizing:border-box;padding:0 14px;border-radius:14px;border:2px solid rgba(var(--snl-paper-rgb),.22);background:rgba(0,0,0,.24);color:var(--snl-paper);transition:border-color .15s,background .15s}
.join input:focus,.join select:focus{border-color:var(--snl-accent);background:rgba(0,0,0,.34)}
.join input::placeholder{color:rgba(var(--snl-paper-rgb),.4)}
.join select option{color:#000}
.join input[type=checkbox]{width:22px;height:22px;accent-color:var(--snl-accent);vertical-align:middle;margin-right:8px}
.join .status{text-align:center;min-height:1.2em;margin:0;font-weight:800;font-size:var(--snl-text-s);color:#ffd27a}
.join .m-logo{margin:0 auto}
.join .field{display:flex;flex-direction:column;gap:12px;animation:join-up .45s cubic-bezier(.2,1.4,.4,1) both}
.join .field button{min-height:58px;font-size:var(--snl-text-l)}
@keyframes join-up{from{opacity:0;transform:translateY(24px)}}
.join #room{text-transform:uppercase;letter-spacing:.5em;text-align:center;font-size:var(--snl-text-xl);font-weight:900;padding-left:.5em;min-height:60px}
.join #name{text-align:center;min-height:56px}
.join.lobby{justify-content:flex-start;padding-top:calc(env(safe-area-inset-top) + 64px);padding-bottom:0}
.lobby-top{display:flex;align-items:center;gap:12px;justify-content:space-between}
.lobby-top .brand{width:min(52%,210px)}
.roompill{display:flex;flex-direction:column;align-items:flex-end;font-weight:900}
.roompill .room{font-size:var(--snl-text-xl);letter-spacing:.25em;padding:2px 10px 2px 16px;border-radius:12px;background:rgba(0,0,0,.3);border:2px dashed rgba(var(--snl-paper-rgb),.35);color:#ffd166}
.roompill a{display:inline-flex;align-items:center;min-height:44px;font-size:var(--snl-text-s);color:var(--snl-foam);font-weight:700}
.lobby .m-h.sub{margin-top:14px}
.lobby .row{display:flex;gap:10px;flex-wrap:wrap}
.lobby .team-glyph{font-weight:900;opacity:.8}
.team-line{display:flex;align-items:center;gap:10px}
.team-line .m-dot{flex:none;width:52px;height:52px;font-size:1.2rem;animation:join-wiggle 3s ease-in-out infinite}
@keyframes join-wiggle{50%{transform:rotate(8deg) scale(1.06)}}
.team-line input{flex:1;min-width:0;font-size:var(--snl-text-l)}
.team-line .reroll-team{flex:none;width:52px;padding:0;font-size:1.5rem}
.lobby .colours{display:grid;grid-template-columns:repeat(4,1fr);justify-items:center;gap:10px}
.lobby .pick{min-width:48px;min-height:48px;padding:0 12px;border:3px solid rgba(255,255,255,.25);color:#000;font-size:1.3em;text-shadow:0 0 3px #fff}
.lobby .colours .pick{border-radius:50% 50% 50% 42%;padding:0;width:48px;box-shadow:inset 0 -5px 0 rgba(0,0,0,.2),0 3px 5px rgba(0,0,0,.35)}
.lobby .colours .pick.on{border-color:var(--snl-paper);transform:scale(1.15);box-shadow:0 0 0 3px var(--snl-accent)}
.lobby .hats{display:flex;gap:8px;overflow-x:auto;padding:4px 2px 8px;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch}
.lobby .hats .hat{flex:none;width:54px;height:54px;min-width:54px;padding:5px;border-radius:14px;border:2px solid transparent;background:rgba(var(--snl-paper-rgb),.14);scroll-snap-align:start;touch-action:manipulation}
.lobby .hats .hat svg{width:100%;height:100%;display:block}
.lobby .hats .hat.on{border-color:var(--snl-accent);background:rgba(255,209,102,.3)}
.lobby .teams .pick,.lobby .cpu-diff .pick{color:var(--snl-paper);text-shadow:none;font-size:var(--snl-text-s);min-height:44px;min-width:0;border-width:2px;border-radius:999px}
.lobby .teams .pick.on,.lobby .cpu-diff .pick.on{background:var(--snl-accent);color:var(--snl-ink)}
.lobby .pick:disabled{opacity:.2}
.snailnames{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.snailnames label{display:flex;align-items:center;gap:6px;font-weight:900}
.snailnames label span{opacity:.6;min-width:1.2em;text-align:right}
.snailnames input{flex:1;min-width:0;width:100%;min-height:44px}
.card-actions{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
.card-actions button{min-height:44px;padding:6px 16px;font-size:var(--snl-text-s)}
.lobby .roster{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:8px}
.lobby .roster li{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:14px;background:rgba(0,0,0,.25);animation:join-up .4s cubic-bezier(.2,1.6,.4,1) both}
.lobby .roster .who{display:flex;flex-direction:column;flex:1;min-width:0;line-height:1.15}
.lobby .roster .who b,.lobby .roster .who small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lobby .roster .who small{opacity:.65;font-weight:700}
.lobby .cpu-remove{min-height:40px;min-width:40px;padding:4px 12px}
.presets{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.join .preset{display:flex;flex-direction:column;align-items:flex-start;text-align:left;border-radius:16px;border:3px solid transparent;padding:8px 12px;line-height:1.2}
.preset small,.mapcard small{font-size:var(--snl-text-xs);opacity:.75;font-weight:700}
.join .preset.on,.join .mapcard.on{border-color:#ffd166;background:rgba(255,209,102,.24)}
.lobby .map-h{margin-top:14px}
.maps{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 2px 8px}
.join .mapcard{flex:0 0 132px;scroll-snap-align:start;display:flex;flex-direction:column;align-items:center;border-radius:16px;border:3px solid transparent;padding:6px;line-height:1.2}
.mapcard svg{width:100%;height:auto;border-radius:10px}
.lobby fieldset{border:1.5px solid rgba(var(--snl-paper-rgb),.16);margin-top:0;margin-bottom:0;min-width:0}
.lobby .cpu-panel legend{float:left;width:100%;margin-bottom:10px}
.lobby .cpu-panel .row{clear:both;margin-bottom:10px;gap:6px}
.lobby .cpu-pers{display:grid;grid-template-columns:repeat(3,1fr)}
.join .character{display:flex;flex-direction:column;align-items:center;border-radius:16px;padding:6px 4px;color:var(--snl-paper);text-shadow:none;font-size:var(--snl-text-s);line-height:1.15;border:3px solid transparent}
.join .character svg{width:56px;height:56px}
.join .character small{font-size:var(--snl-text-xs);opacity:.75}
.join .character.on{border-color:#ffd166;background:rgba(255,209,102,.24)}
.lobby .cpu-diff{display:grid;grid-template-columns:1fr 1fr}
.join .cpu-add{width:100%}
.lobby .settings summary{font-weight:900;cursor:pointer;min-height:32px;display:flex;align-items:center;justify-content:space-between}
.lobby .settings summary::after{content:"\\25BE";transition:transform .2s}
.lobby .settings[open] summary::after{transform:rotate(180deg)}
.lobby .settings label{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:8px 0;font-weight:700}
.lobby .settings input:not([type=checkbox]){width:6em;min-height:44px;text-align:center}
.lobby .settings select{max-width:60%}
.lobby .dock{position:sticky;bottom:0;z-index:3;margin-top:auto;padding:8px 8px max(12px,env(safe-area-inset-bottom));border-radius:18px 18px 0 0;background:#1b2b3a;box-shadow:0 -6px 14px rgba(0,0,0,.35)}
body:has(.join.lobby) .shell-battery{display:none!important}
@media (max-height:480px){.lobby .dock{padding-top:4px;padding-bottom:max(6px,env(safe-area-inset-bottom))}.lobby .dock button{min-height:48px;font-size:var(--snl-text-m)}}
.dock-row{display:flex;gap:10px}
.dock-row button{flex:1;min-height:58px;font-size:var(--snl-text-l)}
.join button.ready{background:linear-gradient(180deg,#b6e067,var(--snl-grass-edge));color:#14230a;box-shadow:0 4px 0 #3c5f1f,inset 0 1px 0 rgba(255,255,255,.4)}
.join button.ready.on{background:rgba(123,216,143,.22);color:#c9f5d3;box-shadow:inset 0 0 0 3px #7bd88f;font-size:var(--snl-text-m)}
.dock-row button[hidden]{display:none}
@media (orientation:landscape) and (max-height:560px){
  .join:not(.lobby){flex-direction:row;align-items:center;gap:24px}
  .join:not(.lobby)>.m-logo{width:40%;flex:none}
  .join:not(.lobby)>.field{flex:1 1 0;width:auto;min-width:0}
  .join:not(.lobby) .field input{width:100%;min-width:0}
  .join:not(.lobby) .m-logo .snl-logo{width:100%}
  .join:not(.lobby)>.status{position:absolute;bottom:4px;left:0;right:0;max-width:none}
  .join.lobby{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-flow:row dense;align-content:start;align-items:start;column-gap:12px}
  .join.lobby>*{max-width:none;min-width:0}
  .lobby-top,.lobby .dock{grid-column:1/-1}
  /* The tall team card fills the right side; only the flexible row takes up its spare height. */
  .join.lobby{grid-template-rows:auto auto auto auto 1fr}
  .join.lobby .mine{grid-column:2;grid-row:2/span 4}
  .join.lobby .cpu-panel,.join.lobby .quick,.join.lobby .settings{grid-column:1/-1}
  .join.lobby .presets{grid-template-columns:repeat(3,1fr)}
  /* One slim header beside the toolbar and one slim dock, so the settings get the height. */
  .join.lobby{padding-top:0;row-gap:8px}
  .lobby-top{position:sticky;top:0;z-index:3;height:calc(env(safe-area-inset-top) + 64px);box-sizing:border-box;margin:0 -14px;padding:env(safe-area-inset-top) 296px 0 14px;justify-content:flex-start;gap:10px;background:#2f2650;box-shadow:0 4px 10px rgba(0,0,0,.3)}
  .lobby-top .brand{width:78px;flex:none}
  .roompill{flex-direction:row;align-items:center;gap:8px;min-width:0}
  .roompill .room{font-size:var(--snl-text-l);padding:2px 4px 2px 10px}
  .roompill a{font-size:var(--snl-text-xs);line-height:1.1}
  .join.lobby .dock{display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:center;column-gap:10px;padding:6px 8px max(6px,env(safe-area-inset-bottom))}
  .join.lobby .dock .pace,.join.lobby .dock .status{grid-column:1;margin:0;min-height:0;text-align:left;font-size:var(--snl-text-xs);line-height:1.25}
  .join.lobby .dock-row{grid-column:2;grid-row:1/span 2;align-items:center}
  .join.lobby .dock-row button{flex:none;min-height:48px;padding:6px 18px;font-size:var(--snl-text-m);white-space:nowrap}
}
@media (orientation:landscape) and (max-width:720px){.join.lobby .snailnames input,.join.lobby .teamname{padding-left:8px;padding-right:6px}}
/* The keyboard is up: name, code and Join must all fit in what is left. */
@media (orientation:landscape) and (max-height:300px){
  .join:not(.lobby){justify-content:flex-start;padding:6px 14px}
  .join:not(.lobby)>.m-logo,.join:not(.lobby) .field h2{display:none}
  .join:not(.lobby) .field{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;padding:10px}
  .join:not(.lobby) .field button{grid-column:1/-1;min-height:48px}
  .join:not(.lobby) #name,.join:not(.lobby) #room{min-height:48px}
  body:has(.join:not(.lobby)) .a11y-btn{display:none!important}
}
@media (max-width:380px){.snailnames{grid-template-columns:1fr}.join{gap:10px}.lobby .colours .pick{width:40px;min-width:40px;min-height:40px}}
@media (prefers-reduced-motion:reduce){.join button{transition:none}.join .field,.team-line .m-dot,.lobby .roster li{animation:none}}
`;

/** Injects the shared and phone menu styles once. */
export function injectControllerMenuStyles(doc: Document): void {
  injectMenuStyles(doc);
  if (doc.getElementById('snails-controller-menu')) return;
  const style = doc.createElement('style');
  style.id = 'snails-controller-menu';
  style.textContent = CONTROLLER_MENU_CSS;
  doc.head.append(style);
}
