import { useEffect, useRef } from 'react';
import Lazy from './Lazy';
import { svgToDataUri } from '../lib/layers';
import { preload } from '../lib/use-lazy';
import { loadChat, loadWidgets, loadersFor } from '../lib/widget-loaders';

// Loaded on demand: a page showing one image or text layer never downloads the chat or widget code
// (each web view in Camo/OBS stays small). See lib/layer-view.js for single-layer pages.

function LayerContent({ layer, editor, stream }) {
  const radius = layer.radius || 0;
  switch (layer.type) {
    case 'image':
      return layer.src ? (
        <img className="layer-media" src={layer.src} alt="" draggable={false} style={{ objectFit: layer.fit || 'contain', borderRadius: radius }} />
      ) : editor ? (
        <div className="layer-empty">🖼️ Add an image URL or upload</div>
      ) : null;
    case 'svg':
      // Rendered through <img> so CSS/SMIL animations play but scripts never run.
      return layer.svg ? (
        <img className="layer-media" src={svgToDataUri(layer.svg)} alt="" draggable={false} style={{ objectFit: 'contain', borderRadius: radius }} />
      ) : editor ? (
        <div className="layer-empty">✨ Paste SVG code</div>
      ) : null;
    case 'text':
      return (
        <div
          className={`layer-text ${layer.shadow ? 'shadow' : ''}`}
          style={{
            fontSize: layer.fontSize,
            color: layer.color,
            fontWeight: layer.weight,
            fontFamily: `'${layer.font}', system-ui, sans-serif`,
            textAlign: layer.align,
            justifyContent: { left: 'flex-start', center: 'center', right: 'flex-end' }[layer.align] || 'flex-start',
            background: layer.bg || 'transparent',
            borderRadius: radius,
            padding: layer.bg ? '0.25em 0.6em' : 0,
          }}
        >
          {layer.text}
        </div>
      );
    case 'chat':
      return <Lazy load={loadChat} layer={layer} editor={editor} stream={stream} />;
    default:
      // Widgets (clock, alerts, goals, polls…) render from components/Widgets.jsx
      return <Lazy load={loadWidgets} layer={layer} editor={editor} stream={stream} />;
  }
}

function LayerBox({ layer, editor, selected, onPointerDown, stream }) {
  const a = layer.anim || {};
  return (
    <div
      className={`layer ${editor ? 'editable' : ''} ${selected ? 'selected' : ''} ${!layer.visible ? 'hidden-layer' : ''}`}
      style={{
        left: layer.x,
        top: layer.y,
        width: layer.w,
        height: layer.h,
        opacity: layer.visible ? layer.opacity : 0.25,
        transform: layer.rotation ? `rotate(${layer.rotation}deg)` : undefined,
      }}
      onPointerDown={editor ? (e) => onPointerDown(e, layer, 'move') : undefined}
    >
      <div className={`fill anim-loop-${a.loop || 'none'}`} style={{ animationDuration: `${a.loopDuration || 3}s` }}>
        <div
          // Remount on animation change so the entrance replays while editing.
          key={`${a.enter}-${a.duration}-${a.delay}`}
          className={`fill anim-enter-${a.enter || 'none'}`}
          style={{ animationDuration: `${a.duration ?? 0.8}s`, animationDelay: `${a.delay || 0}s` }}
        >
          <LayerContent layer={layer} editor={editor} stream={stream} />
        </div>
      </div>
      {editor && selected && (
        <>
          <span className="layer-label">{layer.name}</span>
          {['nw', 'ne', 'sw', 'se'].map((h) => (
            <span key={h} className={`handle handle-${h}`} onPointerDown={(e) => onPointerDown(e, layer, h)} />
          ))}
        </>
      )}
    </div>
  );
}

export default function OverlayStage({ config, editor = false, scale = 1, selectedId, onSelect, onLayerChange }) {
  const drag = useRef(null);
  const { width, height } = config.canvas;

  const onPointerDown = (e, layer, mode) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    onSelect?.(layer.id);
    drag.current = { id: layer.id, mode, startX: e.clientX, startY: e.clientY, orig: { x: layer.x, y: layer.y, w: layer.w, h: layer.h }, keepRatio: e.shiftKey };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  };

  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / scale;
    const dy = (e.clientY - d.startY) / scale;
    const o = d.orig;
    let next;
    if (d.mode === 'move') {
      next = { x: Math.round(o.x + dx), y: Math.round(o.y + dy) };
    } else {
      let { x, y, w, h } = o;
      if (d.mode.includes('e')) w = o.w + dx;
      if (d.mode.includes('s')) h = o.h + dy;
      if (d.mode.includes('w')) w = o.w - dx;
      if (d.mode.includes('n')) h = o.h - dy;
      if (e.shiftKey) h = (w * o.h) / o.w; // Shift keeps aspect ratio
      w = Math.max(20, w);
      h = Math.max(20, h);
      if (d.mode.includes('w')) x = o.x + (o.w - w);
      if (d.mode.includes('n')) y = o.y + (o.h - h);
      next = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
    }
    onLayerChange?.(d.id, next);
  };

  const onUp = () => {
    drag.current = null;
    window.removeEventListener('pointermove', onMove);
  };

  const layers = editor ? config.layers : config.layers.filter((l) => l.visible);
  // Download the code these layers need in parallel (chat, widgets, second widget pack).
  const types = [...new Set(layers.map((l) => l.type))].sort().join();
  useEffect(() => loadersFor(types.split(',')).forEach(preload), [types]);

  return (
    <div
      className={`stage ${editor ? 'stage-editor' : ''}`}
      // scale is a number (uniform) or { x, y } for the preview's stretch mode
      style={{ width, height, transform: typeof scale === 'number' ? `scale(${scale})` : `scale(${scale.x}, ${scale.y})` }}
      onPointerDown={editor ? () => onSelect?.(null) : undefined}
    >
      {layers.map((layer) => (
        <LayerBox key={layer.id} layer={layer} editor={editor} selected={selectedId === layer.id} onPointerDown={onPointerDown} stream={config.stream} />
      ))}
    </div>
  );
}
