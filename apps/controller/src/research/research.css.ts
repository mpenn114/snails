import { ROW_PX } from './tree-layout';

/** Branch accent colours (also the lit state of nodes and connectors). */
export const BRANCH_COLOURS = {
  weaponry: '#ff7a59',
  shell: '#5cc4f0',
  mobility: '#8fd14f',
  utility: '#c49bff',
} as const;

/** Stylesheet of the research screen (injected once by `mountResearch`). */
export const RESEARCH_CSS = `
.rs{position:fixed;inset:0;display:none;flex-direction:column;pointer-events:auto;color:var(--snl-paper);font-family:var(--snl-font);
  background:radial-gradient(100% 70% at 50% 0%,#4a3d6b,#1c1829 75%);
  padding:calc(8px + env(safe-area-inset-top)) calc(10px + env(safe-area-inset-right)) env(safe-area-inset-bottom) calc(10px + env(safe-area-inset-left));touch-action:pan-y}
.rs.open{display:flex}
.rs button{font-family:var(--snl-font);-webkit-tap-highlight-color:transparent;touch-action:manipulation;cursor:pointer}
.rs-head{display:flex;align-items:center;gap:10px;min-height:52px}
.rs-calc{flex:1;display:flex;align-items:center;gap:8px;font-size:var(--snl-text-l);font-weight:900;order:1}
.rs-calc .snl-icon{width:30px;height:30px;color:#ffe9a8}
.rs-calc small{font-size:var(--snl-text-xs);font-weight:800;opacity:.7;line-height:1.2}
.rs-btn{min-height:48px;min-width:48px;padding:6px 14px;border:0;border-radius:var(--snl-radius);font-weight:800;font-size:var(--snl-text-m);background:rgba(var(--snl-paper-rgb),.14);color:var(--snl-paper)}
.rs-close{width:48px;padding:12px;border-radius:50%}
.rs-close .snl-icon{width:100%;height:100%;pointer-events:none}
.rs-queue{display:flex;gap:8px;margin:6px 0;overflow-x:auto;flex:none;font-size:var(--snl-text-xs);font-weight:800;min-height:52px;align-items:center}
.rs-empty{opacity:.7;margin:0 auto}
.rs-scout{flex:none;max-height:45%;overflow-y:auto;margin:0 0 6px;padding:0 10px;border-radius:12px;background:rgba(0,0,0,.3);font-size:var(--snl-text-s)}
.rs-scout summary{min-height:44px;line-height:44px;font-weight:900;cursor:pointer}
.rs-rival{margin-bottom:8px;padding-left:8px;border-left:4px solid var(--tc)}
.rs-rival b,.rs-rival small{display:block}
.rs-ammo{display:flex;flex-wrap:wrap;gap:6px;font-weight:800}
.rs-ammo span{display:inline-flex;align-items:center;gap:2px}
.rs-ammo .snl-icon{width:22px;height:22px}
.rs-slot{display:flex;align-items:center;gap:8px;flex:none;padding:2px 2px 2px 6px;border-radius:999px;background:rgba(var(--snl-paper-rgb),.1);border:2px solid rgba(var(--snl-paper-rgb),.16)}
.rs-slot.active{border-color:var(--snl-accent);background:rgba(var(--snl-accent-rgb),.2)}
.rs-slot>.snl-icon{width:34px;height:34px}
.rs-slot>span{display:flex;flex-direction:column;line-height:1.2;white-space:nowrap}
.rs-slot small{opacity:.75;font-size:var(--snl-text-xs)}
.rs-slot button{width:48px;height:48px;padding:15px;border:0;border-radius:50%;background:none;color:var(--snl-paper)}
.rs-slot button .snl-icon{width:100%;height:100%;pointer-events:none}
.rs-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;flex:none}
.rs-tab{min-height:48px;border:0;border-bottom:4px solid transparent;border-radius:14px 14px 0 0;background:rgba(var(--snl-paper-rgb),.07);color:var(--snl-paper);font-size:var(--snl-text-xs);font-weight:900}
.rs-tab[aria-selected=true]{background:rgba(var(--snl-paper-rgb),.17);border-bottom-color:var(--b)}
.rs-tree{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;gap:8px;padding:12px 0 20px}
.rs-branch{flex:1;min-width:0;display:none;--b:#fff}
.rs-branch.on{display:block}
.rs-branch h3{display:none;margin:0 0 8px;text-align:center;font-size:var(--snl-text-s);color:var(--b)}
.rs-graph{position:relative;max-width:420px;margin:0 auto}
.rs-graph>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.rs-graph>svg path{fill:none;stroke:rgba(var(--snl-paper-rgb),.2);stroke-width:5;stroke-linecap:round}
.rs-graph>svg path.lit{stroke:var(--b)}
.rs-card{position:absolute;width:96px;height:${ROW_PX - 4}px;margin-left:-48px;padding:0;border:0;background:none;color:var(--snl-paper);display:flex;flex-direction:column;align-items:center;gap:3px}
.rs-orb{position:relative;width:68px;height:68px;box-sizing:border-box;flex:none;padding:9px;border-radius:22px;background:#3a3152;border:3px solid rgba(var(--snl-paper-rgb),.22);box-shadow:0 5px 0 rgba(0,0,0,.35);transition:transform .08s}
.rs-orb>.snl-icon{width:100%;height:100%}
.rs-card:active .rs-orb{transform:translateY(3px);box-shadow:0 2px 0 rgba(0,0,0,.35)}
.rs-label{font-size:var(--snl-text-xs);font-weight:800;line-height:1.1;text-align:center;text-shadow:0 1px 3px #000;max-height:2.3em;overflow:hidden}
.rs-mark{position:absolute;right:-9px;bottom:-9px;min-width:24px;height:24px;box-sizing:border-box;padding:0 6px;border-radius:12px;display:flex;align-items:center;justify-content:center;gap:2px;
  background:var(--snl-ink);border:2px solid rgba(var(--snl-paper-rgb),.5);font-size:11px;font-weight:900;color:var(--snl-paper)}
.rs-mark .snl-icon{width:12px;height:12px}
.rs-card.available .rs-orb{border-color:var(--b);background:#463b66}
.rs-card.affordable .rs-orb{border-color:var(--b);box-shadow:0 5px 0 rgba(0,0,0,.35),0 0 16px var(--b);animation:rs-glow 1.8s ease-in-out infinite}
.rs-card.affordable .rs-mark{border-color:#ffe9a8;color:#ffe9a8}
.rs-card.researched .rs-orb{background:var(--b);border-color:#fff}
.rs-card.researched .rs-mark{background:#2f9e56;border-color:#fff}
.rs-card.queued .rs-orb{border-style:dashed;border-color:#ffd666}
.rs-card.active .rs-orb{border-color:transparent;background:linear-gradient(#463b66,#463b66) padding-box,conic-gradient(#ffd666 var(--p),rgba(var(--snl-paper-rgb),.2) 0) border-box;border-width:5px;padding:7px}
.rs-card.locked .rs-orb>.snl-icon{filter:grayscale(1) brightness(.6)}
.rs-card.locked .rs-label{opacity:.6}
.rs-card.capstone .rs-orb{border-radius:50%}
.rs-card:focus-visible .rs-orb{outline:3px solid var(--snl-foam);outline-offset:3px}
.rs-card.sel .rs-orb{outline:3px solid #fff;outline-offset:3px}
@keyframes rs-glow{50%{box-shadow:0 5px 0 rgba(0,0,0,.35),0 0 4px var(--b)}}
.rs-scrim{position:absolute;inset:0;background:rgba(8,6,16,.55);z-index:3;display:flex;flex-direction:column;justify-content:flex-end}
.rs-detail{position:relative;margin:0 calc(-1 * env(safe-area-inset-right)) 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom));border-radius:24px 24px 0 0;border-top:4px solid var(--b);
  background:linear-gradient(180deg,#40355c,#262036);box-shadow:0 -10px 30px rgba(0,0,0,.5);max-height:85%;overflow-y:auto;animation:rs-rise .2s ease-out}
@keyframes rs-rise{from{transform:translateY(30%);opacity:0}}
.rs-detail header{display:flex;gap:12px;align-items:center;padding-right:48px}
.rs-detail header>.snl-icon{width:72px;height:72px;flex:none}
.rs-detail h3{margin:0;font-size:var(--snl-text-l);line-height:1.15}
.rs-detail header small{font-size:var(--snl-text-xs);font-weight:800;color:var(--b)}
.rs-detail>p{margin:12px 0;font-weight:700;font-size:var(--snl-text-m);line-height:1.35}
.rs-chips{display:flex;gap:8px;flex-wrap:wrap}
.rs-chips span{display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:rgba(0,0,0,.3);font-weight:900;font-size:var(--snl-text-s)}
.rs-chips .snl-icon{width:20px;height:20px}
.rs-why{margin:10px 0 0;font-size:var(--snl-text-s);font-weight:800;color:#ffd666}
.rs-detail .rs-go{width:100%;min-height:58px;margin-top:14px;border:0;border-radius:999px;font-size:var(--snl-text-l);font-weight:900;color:var(--snl-ink);
  background:linear-gradient(180deg,#ffb066,var(--snl-accent));box-shadow:0 5px 0 #a1420f}
.rs-detail .rs-go.quiet{background:rgba(var(--snl-paper-rgb),.16);color:var(--snl-paper);box-shadow:none}
.rs-detail .rs-go:disabled{background:rgba(var(--snl-paper-rgb),.12);color:rgba(var(--snl-paper-rgb),.5);box-shadow:none}
.rs-detail .rs-go:active:not(:disabled){transform:translateY(3px)}
.rs-detail .rs-x{position:absolute;top:10px;right:10px}
.rs-hold{min-height:72px;margin:auto 0 16px;font-size:var(--snl-text-m);background:var(--snl-accent);color:var(--snl-ink);user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:none}
.rs-toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%);max-width:90vw;width:max-content;box-sizing:border-box;padding:10px 18px;border-radius:999px;
  background:var(--snl-ink);border:2px solid var(--snl-accent);color:var(--snl-paper);font:800 var(--snl-text-m) var(--snl-font);box-shadow:var(--snl-shadow);pointer-events:none;z-index:50}
@media (min-width:640px){.rs-tabs{display:none}.rs-branch{display:block}.rs-branch h3{display:block}.rs-card{width:80px;margin-left:-40px}}
@media (min-width:640px) and (max-height:480px){
  .rs-scrim{flex-direction:row;justify-content:flex-end}
  .rs-detail{width:340px;max-height:100%;box-sizing:border-box;border-radius:24px 0 0 24px;border-top:0;border-left:4px solid var(--b)}
  .rs-queue{min-height:48px;margin:2px 0}.rs-head{min-height:48px}
}
@keyframes rs-nag{50%{transform:scale(1.14);box-shadow:0 0 0 6px rgba(255,214,102,.35)}}
.rs-open.idle{position:relative;animation:rs-nag 1.3s ease-in-out infinite}
.rs-open.idle::after{content:'!';position:absolute;top:-3px;right:-3px;width:20px;height:20px;border-radius:50%;background:#ffd666;color:var(--snl-ink);font:900 14px/20px var(--snl-font)}
.rs-nudge{position:fixed;left:50%;top:calc(64px + env(safe-area-inset-top));transform:translateX(-50%);width:min(94vw,420px);box-sizing:border-box;z-index:40;pointer-events:auto;padding:8px;border-radius:18px;background:var(--snl-ink);border:2px solid #ffd666;color:var(--snl-paper);font-family:var(--snl-font);box-shadow:var(--snl-shadow);animation:rs-rise .25s ease-out}
.rs-nudge[hidden]{display:none}
.rs-nudge header{display:flex;align-items:center;gap:8px;font-size:var(--snl-text-s)}
.rs-nudge header .snl-icon{width:24px;height:24px;color:#ffd666}
.rs-nudge header b{flex:1}
.rs-nudge header button{width:44px;height:40px;border:0;background:none;color:var(--snl-paper);font-size:24px}
.rs-nudge>div{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.rs-nudge>div button{display:flex;flex-direction:column;align-items:center;gap:4px;min-height:76px;padding:6px 4px;border:0;border-radius:14px;background:rgba(var(--snl-paper-rgb),.14);color:var(--snl-paper);font:800 var(--snl-text-xs) var(--snl-font);line-height:1.15}
.rs-nudge>div .snl-icon{width:36px;height:36px}
@media (orientation:portrait){
  .rs-nudge{top:auto;bottom:calc(300px + env(safe-area-inset-bottom));padding:4px 6px 6px}
  .rs-nudge header button{height:28px}
  .rs-nudge>div button{flex-direction:row;min-height:48px}
  .rs-nudge>div .snl-icon{width:26px;height:26px;flex:none}
}
/* Never over the controls: it swallowed drags and the Fire tap. */
/* Sideways: bottom left, under the radar and chips and clear of the waiting panel on the right. */
@media (orientation:landscape) and (max-height:480px){.rs-nudge{left:calc(8px + env(safe-area-inset-left));right:auto;top:auto;bottom:calc(8px + env(safe-area-inset-bottom));transform:none;animation:none;width:min(320px,100vw - 340px);padding:2px 6px 6px}
  .rs-nudge header button{height:28px}.rs-nudge>div{gap:4px}.rs-nudge>div button{flex-direction:column;justify-content:center;min-height:68px;padding:4px 2px;gap:2px}.rs-nudge>div .snl-icon{width:26px;height:26px}}
body:has(.ctl.mine) .rs-nudge{display:none}
@media (prefers-reduced-motion:reduce){.rs-open.idle,.rs-nudge{animation:none}}
@media (prefers-reduced-motion:reduce){.rs-card.affordable .rs-orb{animation:none}.rs-detail{animation:none}}
`;
