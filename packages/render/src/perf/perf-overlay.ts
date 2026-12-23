/** What the frame-time overlay shows. */
export interface OverlayStats {
  gpu: string;
  quality: string;
  /** Render resolution relative to the tier's own (1 = full). */
  scale: number;
  width: number;
  height: number;
  fps: number;
  worstMs: number;
  /** Average main-thread time of a frame, ms: updates plus the render call. */
  jsMs: number;
  calls: number;
  triangles: number;
}

/** The overlay's text, a line per fact, short enough to read in a photo of the screen. */
export function overlayLines(s: OverlayStats): string[] {
  return [
    `FPS ${Math.round(s.fps)}   JS ${s.jsMs.toFixed(1)} ms   worst ${Math.round(s.worstMs)} ms (10 s)`,
    `quality ${s.quality}   scale ${Math.round(s.scale * 100)}%   ${s.width}x${s.height}`,
    `draws ${s.calls}   tris ${Math.round(s.triangles / 1000)}k`,
    s.gpu,
  ];
}

/** A large high-contrast panel in the bottom left corner, clear of the timer and team cards. */
export function createPerfOverlay(doc: Document): {
  show(lines: readonly string[]): void;
  remove(): void;
} {
  const el = doc.createElement('pre');
  el.style.cssText =
    'position:fixed;left:8px;bottom:8px;z-index:2000;margin:0;padding:8px 12px;pointer-events:none;' +
    'max-width:92vw;white-space:pre-wrap;color:#fff;background:#000;border:2px solid #fff;' +
    'font:700 clamp(12px,1.5vw,26px)/1.35 monospace';
  doc.body.appendChild(el);
  return {
    show: (lines) => void (el.textContent = lines.join('\n')),
    remove: () => el.remove(),
  };
}
