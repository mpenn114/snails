import type { Landing } from './landing';

/** The slice of the WebGL renderer the inset draws with. */
export interface InsetRenderer {
  setViewport(x: number, y: number, width: number, height: number): void;
  setScissor(x: number, y: number, width: number, height: number): void;
  setScissorTest(on: boolean): void;
  getPixelRatio(): number;
  render(scene: unknown, camera: unknown): void;
  shadowMap: { autoUpdate: boolean };
  domElement: HTMLCanvasElement;
}

/** The camera methods the inset needs (a clone of the game camera). */
export interface InsetCamera {
  aspect: number;
  position: {
    set(x: number, y: number, z: number): unknown;
    clone(): { set(x: number, y: number, z: number): { project(c: unknown): Point } };
  };
  lookAt(x: number, y: number, z: number): void;
  updateProjectionMatrix(): void;
  updateMatrixWorld(): void;
}

interface Point {
  x: number;
  y: number;
  z: number;
}

/** What to render into the inset this frame. */
export interface InsetScene {
  renderer: InsetRenderer;
  scene: unknown;
  camera: InsetCamera;
  /** Where the shooter stands: the camera looks at the impact from that side. */
  from: Point;
  /** Positions of the snails in `hits`, by id. */
  positions: ReadonlyMap<string, Point>;
}

/** Time between two live renders of the inset (ms). */
const RENDER_EVERY_MS = 140;

const CSS = `.ctl-land{position:absolute;z-index:5;top:calc(72px + env(safe-area-inset-top));right:calc(84px + env(safe-area-inset-right));width:168px;display:none;pointer-events:none;
  border-radius:14px;overflow:hidden;background:var(--snl-ink);border:2.5px solid var(--snl-paper);box-shadow:0 6px 18px rgba(0,0,0,.4);color:var(--snl-paper);font:800 var(--snl-text-xs) var(--snl-font)}
.ctl-land.on{display:block}
.ctl-land canvas{display:block;width:168px;height:112px}
.ctl-land.flat canvas{display:none}
.ctl-land ul{list-style:none;margin:0;padding:4px 8px}
.ctl-land li{display:flex;justify-content:space-between;gap:8px;white-space:nowrap}
.ctl-land li span{overflow:hidden;text-overflow:ellipsis}
.ctl-land li b{color:#ffd23e}.ctl-land li.friend b{color:#ff6a4a}
@media (orientation:portrait){.ctl-land{right:calc(84px + env(safe-area-inset-right));top:calc(140px + env(safe-area-inset-top))}}`;

/** Text of the read-out: who is in the blast and for how much, or a miss. */
export function landingLines(l: Landing): { text: string; value: string; friend: boolean }[] {
  const head = `${Math.round(l.range)} m`;
  if (l.hits.length === 0) return [{ text: head, value: 'miss', friend: false }];
  return l.hits.slice(0, 3).map((h) => ({ text: h.name, value: `-${h.damage}`, friend: h.friend }));
}

/** The landing cam: a small live view of the predicted impact with the damage read-out. */
export class LandingView {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly list: HTMLUListElement;
  private drawnAt = Number.NEGATIVE_INFINITY;
  private landing: Landing | null = null;
  private shown = '';

  constructor(parent: HTMLElement) {
    const doc = parent.ownerDocument;
    this.root = doc.createElement('div');
    this.root.className = 'ctl-land';
    this.root.setAttribute('aria-live', 'polite');
    const style = doc.createElement('style');
    style.textContent = CSS;
    this.canvas = doc.createElement('canvas');
    this.canvas.width = 336;
    this.canvas.height = 224;
    this.list = doc.createElement('ul');
    this.root.append(style, this.canvas, this.list);
    parent.append(this.root);
  }

  /** Shows a landing, or hides the panel. */
  set(landing: Landing | null): void {
    this.landing = landing;
    this.root.classList.toggle('on', landing !== null);
    if (!landing) return;
    const { x, y, z } = landing.impact;
    this.root.dataset.impact = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
    const lines = landingLines(landing);
    const key = JSON.stringify(lines);
    if (key === this.shown) return;
    this.shown = key;
    this.list.replaceChildren(
      ...lines.map((line) => {
        const li = this.root.ownerDocument.createElement('li');
        li.classList.toggle('friend', line.friend);
        const name = this.root.ownerDocument.createElement('span');
        name.textContent = line.text;
        const value = this.root.ownerDocument.createElement('b');
        value.textContent = line.value;
        li.append(name, value);
        return li;
      }),
    );
  }

  /** Without a picture (weak phones) only the read-out shows. */
  flat(on: boolean): void {
    this.root.classList.toggle('flat', on);
  }

  /**
   * Call once per frame before the main render: every so often draws the impact into a corner of
   * the game canvas and copies it out, to be painted over by the frame that follows.
   */
  render(now: number, s: InsetScene): void {
    const l = this.landing;
    const ctx = l && now - this.drawnAt >= RENDER_EVERY_MS ? this.canvas.getContext('2d') : null;
    if (!l || !ctx) return;
    this.drawnAt = now;
    const { renderer: gl, camera } = s;
    const { x, y, z } = l.impact;
    const d = Math.hypot(s.from.x - x, s.from.z - z) || 1;
    camera.aspect = this.canvas.width / this.canvas.height;
    camera.position.set(x + ((s.from.x - x) / d) * 6, y + 4.5, z + ((s.from.z - z) / d) * 6);
    camera.lookAt(x, y + 0.3, z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const ratio = gl.getPixelRatio();
    const source = gl.domElement;
    const full = { w: source.width / ratio, h: source.height / ratio };
    const w = Math.min(this.canvas.width / ratio, full.w);
    const h = (w * this.canvas.height) / this.canvas.width;
    const shadows = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    gl.setScissorTest(true);
    gl.setViewport(0, 0, w, h);
    gl.setScissor(0, 0, w, h);
    gl.render(s.scene, camera);
    const [sw, sh] = [w * ratio, h * ratio];
    ctx.drawImage(
      source,
      0,
      source.height - sh,
      sw,
      sh,
      0,
      0,
      this.canvas.width,
      this.canvas.height,
    );
    gl.setViewport(0, 0, full.w, full.h);
    gl.setScissor(0, 0, full.w, full.h);
    gl.setScissorTest(false);
    gl.shadowMap.autoUpdate = shadows;
    this.ringSnails(ctx, s, l);
  }

  /** Circles the snails in the blast on the picture. */
  private ringSnails(ctx: CanvasRenderingContext2D, s: InsetScene, l: Landing): void {
    for (const hit of l.hits) {
      const at = s.positions.get(hit.id);
      if (!at) continue;
      const p = s.camera.position.clone().set(at.x, at.y, at.z).project(s.camera);
      if (p.z > 1) continue;
      ctx.beginPath();
      ctx.arc(
        ((p.x + 1) / 2) * this.canvas.width,
        ((1 - p.y) / 2) * this.canvas.height,
        26,
        0,
        Math.PI * 2,
      );
      ctx.lineWidth = 5;
      ctx.strokeStyle = hit.friend ? '#ff6a4a' : '#ffd23e';
      ctx.stroke();
    }
  }

  dispose(): void {
    this.root.remove();
  }
}
