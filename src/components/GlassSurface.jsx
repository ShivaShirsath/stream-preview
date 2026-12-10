// First child of any element marked `data-glass`: the liquid-glass engine (Liquid morph only)
// paints that element's glass into this canvas, so it scrolls, clips and scales with the element.
export default function GlassSurface() {
  return <canvas className="mk-glass-surface" aria-hidden />;
}
