import { useEffect, useRef } from 'react';
import { createLiquidGlass, fromTokens } from '@shivashirsath/morphkit/liquid-glass';

/*
 * WebGL liquid glass for the Liquid morph (engine: morphkit/liquid-glass).
 * Render it inside the themed .mk-app root only while that morph is active. It paints the animated
 * backdrop and the refractive glass of every [data-glass] element; its colours come from the
 * morph's --mk-gl-* tokens, so they follow light / dark. Without WebGL nothing is drawn and the
 * morph's CSS fallback (blur + rim light) shows instead.
 */
export default function GlassScene({ scheme }) {
  const canvasRef = useRef(null);
  const engine = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const e = createLiquidGlass(canvas, { palette: fromTokens(canvas.parentElement) });
    engine.current = e;
    return () => {
      e?.destroy();
      engine.current = null;
    };
  }, []);

  // New scheme (or the OS flipping light/dark while on "auto"): re-read the palette.
  useEffect(() => {
    const repaint = () => engine.current?.setPalette(fromTokens(canvasRef.current.parentElement));
    repaint();
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', repaint);
    return () => mq.removeEventListener('change', repaint);
  }, [scheme]);

  return <canvas ref={canvasRef} className="mk-glass-canvas" aria-hidden />;
}
