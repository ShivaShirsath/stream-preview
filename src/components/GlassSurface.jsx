// First child of any element marked `data-glass`: GlassScene paints that element's liquid glass
// into this canvas, so the glass scrolls, clips and scales with the element itself.
export default function GlassSurface() {
  return <canvas className="glass-surface" aria-hidden />;
}
