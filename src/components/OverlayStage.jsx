import { Component, useEffect, useRef } from 'react';
import Lazy from './Lazy';
import { svgSize, svgToDataUri } from '../lib/layers';
import { boxStyle, fitsHeight, fitsWidth, layerCss, placeStyle } from '../lib/layer-style';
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
    case 'svg': {
      // Rendered through <img> so CSS/SMIL animations play but scripts never run. The SVG's own size
      // (width/height or viewBox) gives "fit content" a size: as the aspect ratio when one axis is
      // fixed, and as the box itself when both axes fit.
      const size = svgSize(layer.svg);
      const both = size && fitsWidth(layer) && fitsHeight(layer);
      return layer.svg ? (
        <img
          className="layer-media"
          src={svgToDataUri(layer.svg)}
          {...size}
          alt=""
          draggable={false}
          style={{ objectFit: 'contain', borderRadius: radius, ...(both ? { width: size.width, height: size.height } : {}) }}
        />
      ) : editor ? (
        <div className="layer-empty">✨ Paste SVG code</div>
      ) : null;
    }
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

// One layer that throws (a widget bug, odd data from YouTube) hides only itself instead of blanking
// the whole overlay on stream. It tries again when the layer's settings change.
class LayerGuard extends Component {
  state = { failed: false, key: this.props.resetKey };
  static getDerivedStateFromProps(props, state) {
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null;
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err) {
    console.error('Layer failed to draw:', err);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return this.props.editor ? <div className="layer-empty">⚠️ This layer hit an error. Change a setting to retry.</div> : null;
  }
}

// Dashed lines from a selected layer to the screen edges it is pinned to (fill = both edges).
function PinGuides({ layer, canvas }) {
  const ax = layer.ax || 'left';
  const ay = layer.ay || 'top';
  const right = canvas.width - layer.x - layer.w;
  const bottom = canvas.height - layer.y - layer.h;
  const g = [];
  if ((ax === 'left' || ax === 'fill') && layer.x > 0) g.push(['left', { right: '100%', width: layer.x }]);
  if ((ax === 'right' || ax === 'fill') && right > 0) g.push(['right', { left: '100%', width: right }]);
  if ((ay === 'top' || ay === 'fill') && layer.y > 0) g.push(['top', { bottom: '100%', height: layer.y }]);
  if ((ay === 'bottom' || ay === 'fill') && bottom > 0) g.push(['bottom', { top: '100%', height: bottom }]);
  return g.map(([side, style]) => <span key={side} className={`pin-guide pin-${side}`} style={style} />);
}

// .layer (place, size, rotation, flip, opacity, blend) > animation wrappers > .layer-box (background,
// border, padding, shadow, corner radius and "clip content") > the content. The box sits inside the
// animations so it moves with the content, and the handles sit outside it so clipping never hides them.
function LayerBox({ layer, editor, selected, onPointerDown, stream, canvas }) {
  const a = layer.anim || {};
  const css = layerCss(layer);
  const transform = [
    layer.rotation ? `rotate(${layer.rotation}deg)` : '',
    layer.flipX || layer.flipY ? `scale(${layer.flipX ? -1 : 1}, ${layer.flipY ? -1 : 1})` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div
      data-lid={layer.id}
      className={`layer ${editor ? 'editable' : ''} ${editor && layer.locked ? 'locked' : ''} ${selected ? 'selected' : ''} ${!layer.visible ? 'hidden-layer' : ''} ${fitsWidth(layer) ? 'fit-w' : ''} ${fitsHeight(layer) ? 'fit-h' : ''}`}
      style={{
        ...placeStyle(layer, canvas),
        opacity: layer.visible ? layer.opacity : 0.25,
        transform: transform || undefined,
        mixBlendMode: layer.blend && layer.blend !== 'normal' ? layer.blend : undefined,
      }}
      onPointerDown={editor ? (e) => onPointerDown(e, layer, 'move') : undefined}
    >
      {css && <style>{css}</style>}
      <div className={`fill anim-loop-${a.loop || 'none'}`} style={{ animationDuration: `${a.loopDuration || 3}s` }}>
        <div
          // Remount on animation change so the entrance replays while editing.
          key={`${a.enter}-${a.duration}-${a.delay}`}
          className={`fill anim-enter-${a.enter || 'none'}`}
          style={{ animationDuration: `${a.duration ?? 0.8}s`, animationDelay: `${a.delay || 0}s` }}
        >
          <div className="fill layer-box" style={boxStyle(layer)}>
            <LayerGuard resetKey={layer} editor={editor}>
              <LayerContent layer={layer} editor={editor} stream={stream} />
            </LayerGuard>
          </div>
        </div>
      </div>
      {editor && selected && (
        <>
          <PinGuides layer={layer} canvas={canvas} />
          <span className="layer-label">
            {layer.locked ? '🔒 ' : ''}
            {layer.name}
          </span>
          {!layer.locked &&
            ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((h) => (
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
    if (layer.locked) return; // locked layers can be picked but not dragged
    // Resizing starts from the box as drawn (a "fit content" axis has no stored size) and makes the
    // resized axes fixed. Moving keeps the stored box, so pinned edges move with it.
    const el = e.currentTarget.closest('.layer');
    const drawn = el ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : null;
    const orig = mode !== 'move' && drawn ? drawn : { x: layer.x, y: layer.y, w: layer.w, h: layer.h };
    const fixed = {};
    if (mode !== 'move') {
      if (fitsWidth(layer) && /[ew]/.test(mode)) fixed.sw = 'fixed';
      if (fitsHeight(layer) && /[ns]/.test(mode)) fixed.sh = 'fixed';
    }
    drag.current = { id: layer.id, mode, startX: e.clientX, startY: e.clientY, orig, fixed, keepRatio: e.shiftKey };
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
      if (e.shiftKey) {
        // Shift keeps the aspect ratio (top/bottom edge handles drive the width instead)
        if (d.mode === 'n' || d.mode === 's') w = (h * o.w) / o.h;
        else h = (w * o.h) / o.w;
      }
      w = Math.max(20, w);
      h = Math.max(20, h);
      if (d.mode.includes('w')) x = o.x + (o.w - w);
      if (d.mode.includes('n')) y = o.y + (o.h - h);
      next = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), ...d.fixed };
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
        <LayerBox key={layer.id} layer={layer} editor={editor} selected={selectedId === layer.id} onPointerDown={onPointerDown} stream={config.stream} canvas={config.canvas} />
      ))}
    </div>
  );
}
