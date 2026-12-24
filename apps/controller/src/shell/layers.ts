import { iconDataUrl } from '@snails/render';

/** Stacking order of the in-match UI layers (each layer is its own stacking context). */
export const Z = { view: 0, hud: 10, controls: 20, banners: 30, modal: 40 } as const;

/** Layer names, bottom to top (the `view` layer is the WebGL canvas container, not mounted here). */
export type LayerName = 'hud' | 'controls' | 'banners' | 'modal';

/** DOM id of the left column slot (minimap, team bars, own snail health). */
export const SLOT_LEFT = 'shell-left';
/** DOM id of the settings drawer (camera mode, sound, battery saver, accessibility, help). */
export const SLOT_RIGHT = 'shell-right';
/** DOM id of the always visible top-right button column (settings, research). */
export const SLOT_ACTIONS = 'shell-actions';
/** DOM id of the top bar slot (timer, turn plate, wind). */
export const SLOT_TOP = 'shell-top';
/** CSS class shared by all compact in-match buttons. */
export const BTN_CLASS = 'shell-btn';
/** CSS class of the round buttons in the actions column. */
export const ROUND_CLASS = 'shell-round';

/** Height reserved for the top bar before the side columns start. */
const TOP = 'calc(env(safe-area-inset-top) + 76px)';
const SIDE_L = 'calc(env(safe-area-inset-left) + 10px)';
const SIDE_R = 'calc(env(safe-area-inset-right) + 10px)';

const DRAWER = `#${SLOT_RIGHT}`;
/** Replaces the text of a button another module labels with an icon plus a fixed label. */
const row = (sel: string, icon: string, label: string): string =>
  `body:not(:has(.join)) ${DRAWER} ${sel}{font-size:0}
body:not(:has(.join)) ${DRAWER} ${sel}::before{content:"";width:26px;height:26px;flex:none;background:url("${iconDataUrl(icon)}") center/contain no-repeat}
body:not(:has(.join)) ${DRAWER} ${sel}::after{content:"${label}";font-size:var(--snl-text-s)}`;

/**
 * Layout stylesheet for the shell: a top bar, a left column below it, a right button column whose
 * gear opens the settings drawer. While the join/lobby screen is up, the drawer is a plain toolbar
 * row above its content. Short (landscape) viewports shrink the minimap and hide the extras.
 */
export const SHELL_CSS = `
.shell-layer{position:fixed;inset:0;pointer-events:none;font-family:var(--snl-font);color:var(--snl-paper)}
#${SLOT_TOP}{position:absolute;top:calc(env(safe-area-inset-top) + 8px);left:${SIDE_L};right:${SIDE_R};
  display:flex;justify-content:center;align-items:center;gap:6px}
#${SLOT_TOP} .spec-banner{position:static;transform:none;margin:0}
#${SLOT_LEFT}{position:absolute;top:${TOP};left:${SIDE_L};width:112px;display:flex;flex-direction:column;gap:6px}
#${SLOT_LEFT} canvas{max-width:100%}
#${SLOT_ACTIONS}{position:absolute;top:${TOP};right:${SIDE_R};display:flex;flex-direction:column;gap:10px;align-items:flex-end}
#${SLOT_ACTIONS}>*,#${SLOT_RIGHT}>*,#${SLOT_LEFT}>*{pointer-events:auto}
body:has(.join) #${SLOT_ACTIONS}{display:none}
/* Back in the lobby after a match: the match screen stays mounted, but must not cover it. */
body:has(.join) .shell-layer:is([data-layer=hud],[data-layer=controls]),body:has(.join) #${SLOT_TOP},body:has(.join) ${DRAWER} .hud-mode{display:none!important}
.${ROUND_CLASS}{position:relative;width:52px;height:52px;padding:11px;border:2.5px solid rgba(var(--snl-paper-rgb),.28);border-radius:50%;cursor:pointer;touch-action:manipulation;
  background:linear-gradient(180deg,#4a3f62,#2b2438);color:var(--snl-paper);box-shadow:0 4px 0 rgba(0,0,0,.35),0 6px 14px rgba(0,0,0,.3)}
.${ROUND_CLASS} .snl-icon{width:100%;height:100%;pointer-events:none}
.${ROUND_CLASS}:active{transform:translateY(3px);box-shadow:0 1px 0 rgba(0,0,0,.35)}
.${ROUND_CLASS}[aria-expanded=true]{border-color:var(--snl-accent)}
.${BTN_CLASS}{min-height:48px;min-width:48px;padding:6px 12px;border:0;border-radius:var(--snl-radius);font-family:inherit;font-size:var(--snl-text-s);font-weight:700;
  background:rgba(var(--snl-ink-rgb),.85);color:var(--snl-paper);-webkit-touch-callout:none;touch-action:manipulation}
.${BTN_CLASS} .snl-icon{width:26px;height:26px;flex:none;pointer-events:none}
body:not(:has(.join)) ${DRAWER}{position:absolute;top:${TOP};right:calc(env(safe-area-inset-right) + 72px);display:none;flex-direction:column;gap:4px;width:220px;max-height:calc(100% - 90px);overflow-y:auto;
  padding:8px;border-radius:20px;background:rgba(var(--snl-ink-rgb),.96);border:2px solid rgba(var(--snl-paper-rgb),.2);box-shadow:0 12px 30px rgba(0,0,0,.45);pointer-events:auto;z-index:2}
body:not(:has(.join)) ${DRAWER}.open{display:flex}
body:not(:has(.join)) ${DRAWER} .a11y-tools{display:contents}
body:not(:has(.join)) ${DRAWER} .${BTN_CLASS},body:not(:has(.join)) ${DRAWER} .a11y-btn{display:flex;align-items:center;justify-content:flex-start;gap:12px;width:100%;min-height:48px;flex:none;padding:6px 12px;
  border-radius:12px;background:rgba(var(--snl-paper-rgb),.09);opacity:1;text-align:left}
${row('.a11y-btn:not(.a11y-help)', 'ui:text-size', 'Accessibility')}
${row('.a11y-help', 'ui:help', 'How to play')}
${row('button[aria-label=Mute]', 'ui:sound', 'Sound: on')}
${row('button[aria-label=Unmute]', 'ui:sound-off', 'Sound: off')}
/* The join and lobby screens leave room for one row only, so the developer toggle waits. */
body:has(.join) ${DRAWER} .frame-times{display:none}
body:has(.join) ${DRAWER}{position:absolute;top:calc(env(safe-area-inset-top) + 8px);left:${SIDE_L};right:${SIDE_R};display:flex;flex-direction:row;flex-wrap:wrap;gap:6px;justify-content:flex-end;align-items:center}
/* Short screens: team chips pair up as symbol and health, clear of the stick and the cards. */
@media (max-height:700px){.hud-bars{display:grid!important;grid-template-columns:1fr 1fr}.hud-name{display:none}.spec-hp{display:none!important}}
@media (max-height:300px){body:has(.join:not(.lobby)) ${DRAWER}{display:none!important}}
@media (max-height:480px){
  /* Top right, so it clears the Blocked notice, the team chips and the coaching. */
  .ctl-next{left:auto!important;bottom:auto!important;right:calc(env(safe-area-inset-right) + 88px);top:calc(env(safe-area-inset-top) + 70px)}
  #${SLOT_LEFT},#${SLOT_ACTIONS}{top:calc(env(safe-area-inset-top) + 10px)}
  #${SLOT_ACTIONS}{flex-direction:row-reverse}
  body:not(:has(.join)) ${DRAWER}{top:calc(env(safe-area-inset-top) + 68px);right:${SIDE_R};max-height:calc(100% - 80px)}
  #${SLOT_LEFT} canvas{width:84px!important;height:84px!important}
  #${SLOT_LEFT}{width:96px}
  .spec-hp{display:none!important}
}`;
