/** Stylesheet of the weapon picker bottom sheet. */
export const SHEET_CSS = `
.ctl-sheet{position:absolute;inset:0;display:none;flex-direction:column;justify-content:flex-end;pointer-events:auto;background:rgba(10,8,18,.55);z-index:5}
.ctl-sheet.open{display:flex}
body:has(.ctl-sheet.open) [data-layer=banners]{visibility:hidden}
.ctl-sheet,.ctl-sheet *{touch-action:pan-y}
.ctl-panel{display:flex;flex-direction:column;max-height:80%;border-radius:24px 24px 0 0;border-top:3px solid var(--snl-accent);
  background:linear-gradient(180deg,#3b3154,#241f34);color:var(--snl-paper);box-shadow:0 -10px 30px rgba(0,0,0,.45);
  padding:6px calc(10px + env(safe-area-inset-right)) env(safe-area-inset-bottom) calc(10px + env(safe-area-inset-left))}
.ctl-sheet.open .ctl-panel{animation:ctl-rise .22s cubic-bezier(.2,.9,.3,1.15)}
@keyframes ctl-rise{from{transform:translateY(40%);opacity:0}}
.ctl-sheet-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ctl-sheet-head h2{margin:0;flex:1;font:900 var(--snl-text-l) var(--snl-font)}
.ctl-close{width:48px;height:48px;padding:12px;border:0;border-radius:50%;background:rgba(var(--snl-paper-rgb),.14);color:var(--snl-paper)}
.ctl-close .snl-icon{width:100%;height:100%;pointer-events:none}
.ctl-tabs{order:2;display:flex;gap:6px;padding:4px 0 8px;width:100%}
.ctl-tabs button{flex:1;min-height:48px;border:0;border-radius:999px;background:rgba(var(--snl-paper-rgb),.1);color:var(--snl-paper);font:800 var(--snl-text-s) var(--snl-font)}
.ctl-tabs button[aria-selected=true]{background:var(--snl-accent);color:var(--snl-ink)}
.ctl-grid{display:grid;flex:1 1 auto;grid-auto-rows:max-content;align-content:start;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:10px;overflow-y:auto;overscroll-behavior:contain;padding:4px 0 14px;min-height:0}
.ctl-tile{position:relative;display:flex;flex-direction:column;gap:4px;align-items:stretch;text-align:left;padding:10px;border-radius:18px;cursor:pointer;color:var(--snl-paper);font-family:var(--snl-font);
  border:2.5px solid rgba(var(--snl-paper-rgb),.14);background:linear-gradient(180deg,rgba(var(--snl-paper-rgb),.13),rgba(var(--snl-paper-rgb),.05));box-shadow:0 4px 0 rgba(0,0,0,.3)}
.ctl-tile[hidden]{display:none}
.ctl-tile:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 rgba(0,0,0,.3)}
.ctl-tile.sel{border-color:var(--snl-accent);background:linear-gradient(180deg,rgba(var(--snl-accent-rgb),.34),rgba(var(--snl-accent-rgb),.12))}
.ctl-tile:disabled{cursor:default}
.ctl-tile:disabled .ctl-art,.ctl-tile:disabled .ctl-bars{opacity:.35;filter:grayscale(.8)}
.ctl-art{height:58px;pointer-events:none}
.ctl-name{font-weight:900;font-size:var(--snl-text-s);line-height:1.15}
.ctl-ammo{position:absolute;top:8px;right:8px;min-width:28px;height:28px;padding:0 6px;box-sizing:border-box;border-radius:14px;display:flex;align-items:center;justify-content:center;background:var(--snl-ink);font-weight:900;font-size:var(--snl-text-s)}
.ctl-blurb{font-size:var(--snl-text-xs);line-height:1.3;opacity:.8;font-weight:600;flex:1}
.ctl-bars{display:grid;grid-template-columns:auto 1fr auto;gap:2px 6px;align-items:center;font-size:var(--snl-text-xs);font-weight:800}
.ctl-bars i{display:block;height:7px;border-radius:4px;background:rgba(0,0,0,.35);overflow:hidden}
.ctl-bars b{display:block;height:100%;border-radius:4px}
.ctl-bars span{opacity:.75}
.ctl-bars em{font-style:normal;text-align:right;min-width:2.2em}
.ctl-unlock{display:flex;align-items:center;gap:6px;padding:4px 8px;border-radius:10px;background:rgba(0,0,0,.4);font-size:var(--snl-text-xs);font-weight:800;color:#ffd666}
.ctl-unlock .snl-icon{width:18px;height:18px;flex:none}
@media (max-height:480px){.ctl-panel{max-height:96%}.ctl-sheet-head{flex-wrap:nowrap}.ctl-tabs{order:0;flex:2;padding:0;width:auto}.ctl-art{height:44px}.ctl-blurb{display:none}.ctl-grid{padding-top:8px}}
@media (prefers-reduced-motion:reduce){.ctl-sheet.open .ctl-panel{animation:none}}
`;
