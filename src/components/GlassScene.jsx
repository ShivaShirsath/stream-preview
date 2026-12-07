import { useEffect, useRef, useState } from 'react';
import BgBlobs from './BgBlobs';

/*
 * Liquid-glass rendering with WebGL (modelled on Apple's Liquid Glass material).
 *
 * <GlassScene /> owns ONE WebGL context on a fixed full-screen canvas that paints the colourful
 * animated backdrop. Every element marked `data-glass` contains a <GlassSurface /> canvas; each
 * frame the same context renders that element's piece of glass and copies it into the element's
 * own canvas. Because the glass lives inside the element, it scrolls, clips (overflow) and scales
 * (hover/press transforms) together with it on the compositor: it can never drift out of place
 * while scrolling.
 *
 * The glass itself:
 *   - lensing: a rounded bevel bends light at the rim (capsules bend across most of their
 *     height, big panels only near the edge), with slight chromatic dispersion
 *   - vibrancy: what shows through is a little more saturated and bright
 *   - specular: a thin rim highlight on the lit edge and a fainter one on the opposite edge;
 *     the light direction follows the pointer
 *   - optional tint via data-glass-tint="#rrggbb" (+ data-glass-tint-amount) for tinted buttons
 *   - no drop shadows; the DOM element itself stays 100% transparent
 * Without WebGL it falls back to the CSS BgBlobs plus CSS frosted glass (see admin.css).
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;

uniform int uMode;        // 0 = backdrop (full screen), 1 = one glass surface
uniform vec2 uRes;        // viewport size in CSS px
uniform float uTime;      // seconds
uniform float uScale;     // buffer pixels per CSS px for this pass
uniform float uRegionH;   // height in buffer pixels of the region being drawn
uniform vec2 uSize;       // glass: element layout size (CSS px, untransformed)
uniform vec4 uRect;       // glass: element on screen (x, y, w, h in CSS px, transforms applied)
uniform float uRadius;    // glass: corner radius (CSS px)
uniform vec4 uTint;       // glass: rgb + amount (0 = clear)
uniform vec2 uMouse;      // pointer (CSS px, smoothed); far away when unknown

// Soft coloured blob: Gaussian falloff reads like a heavily blurred shape.
vec3 blob(vec3 col, vec2 p, vec2 c, float r, vec3 tint) {
  vec2 d = (p - c) / r;
  return mix(col, tint, exp(-dot(d, d) * 1.7) * 0.92);
}

vec3 background(vec2 p) {
  vec2 R = uRes;
  float m = max(min(R.x, R.y), 520.0);
  float t = uTime * 0.07;
  vec3 col = vec3(0.937, 0.918, 0.992); // #efeafd
  col = blob(col, p, R * vec2(0.20 + 0.10 * sin(t * 1.3), 0.10 + 0.12 * cos(t * 1.1)), m * 0.50, vec3(0.62, 0.48, 0.99)); // violet
  col = blob(col, p, R * vec2(0.86 + 0.08 * cos(t * 0.9), 0.92 + 0.08 * sin(t * 1.4)), m * 0.48, vec3(1.00, 0.45, 0.70)); // pink
  col = blob(col, p, R * vec2(0.04 + 0.08 * sin(t * 1.2 + 2.0), 0.58 + 0.14 * cos(t * 0.8)), m * 0.42, vec3(0.30, 0.90, 0.78)); // teal
  col = blob(col, p, R * vec2(0.96 + 0.05 * sin(t * 1.5 + 1.0), 0.06 + 0.10 * sin(t * 1.0)), m * 0.40, vec3(1.00, 0.76, 0.36)); // amber
  col = blob(col, p, R * vec2(0.42 + 0.14 * cos(t * 0.7 + 1.0), 0.96 + 0.06 * cos(t * 1.3)), m * 0.42, vec3(0.43, 0.72, 1.00)); // blue
  col = blob(col, p, R * vec2(0.66 + 0.12 * sin(t * 1.1 + 3.0), 0.36 + 0.14 * sin(t * 0.9 + 1.0)), m * 0.30, vec3(0.90, 0.55, 0.98)); // magenta
  return col;
}

// Signed distance to a rounded rectangle (negative inside).
float sdRoundRect(vec2 p, vec2 c, vec2 b, float r) {
  vec2 q = abs(p - c) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  // Top-left-origin coordinates in CSS px within the region being drawn.
  vec2 local = vec2(gl_FragCoord.x, uRegionH - gl_FragCoord.y) / uScale;

  if (uMode == 0) {
    gl_FragColor = vec4(background(local), 1.0);
    return;
  }

  vec2 b = uSize * 0.5;
  float rad = min(uRadius, min(b.x, b.y));
  float d = sdRoundRect(local, b, b, rad);
  if (d > 0.5) {
    gl_FragColor = vec4(0.0); // outside the rounded shape: transparent
    return;
  }

  // Map element-local px to screen px (handles hover/press scale transforms).
  vec2 k = uRect.zw / max(uSize, vec2(1.0));
  vec2 p = uRect.xy + local * k;

  // Outward surface normal from the SDF gradient.
  vec2 e = vec2(1.0, 0.0);
  vec2 n = normalize(vec2(
    sdRoundRect(local + e.xy, b, b, rad) - sdRoundRect(local - e.xy, b, b, rad),
    sdRoundRect(local + e.yx, b, b, rad) - sdRoundRect(local - e.yx, b, b, rad)) + 1e-5);

  // Lensing: circular bevel profile; width scales with the shape.
  float bevel = clamp(min(b.x, b.y) * 0.9, 8.0, 34.0);
  float x = clamp(-d / bevel, 0.0, 1.0);          // 0 at the rim, 1 where the glass is flat
  float lens = 1.0 - sqrt(1.0 - (1.0 - x) * (1.0 - x));
  vec2 off = -n * lens * bevel * 1.3 * k;         // inward displacement = edge magnification

  // Chromatic dispersion: each channel bends by a slightly different amount.
  vec3 g = vec3(
    background(p + off * 1.12).r,
    background(p + off).g,
    background(p + off * 0.88).b);

  // Vibrancy: lift saturation and brightness a touch.
  float lum = dot(g, vec3(0.299, 0.587, 0.114));
  g = mix(vec3(lum), g, 1.2) * 1.03 + 0.012;

  // Tinted glass: blend toward the tint, a little stronger toward the centre.
  g = mix(g, uTint.rgb, uTint.a * (0.75 + 0.25 * x));

  // Specular: light comes from the pointer side (top-left by default).
  vec2 toMouse = uMouse - (uRect.xy + uRect.zw * 0.5);
  vec2 L = normalize(mix(vec2(-0.6, -0.8), length(toMouse) > 1.0 ? normalize(toMouse) : vec2(-0.6, -0.8), 0.65));
  float facing = dot(n, L);
  float rim = exp(min(d, 0.0) / 1.4);             // thin line hugging the edge
  float glint = pow(abs(facing), 5.0);
  g += rim * (0.16 + 0.8 * glint * (facing > 0.0 ? 1.0 : 0.5)); // lit edge + fainter opposite edge
  g += lens * max(facing, 0.0) * 0.2;             // light pooling inside the lit bevel

  float a = clamp(0.5 - d, 0.0, 1.0);             // anti-aliased edge
  gl_FragColor = vec4(min(g, vec3(1.0)) * a, a);  // premultiplied alpha
}
`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn('GlassScene shader error:', gl.getShaderInfoLog(s));
    return null;
  }
  return s;
}

// data-glass-tint="#7c5cff" (optional data-glass-tint-amount="0.6") → [r, g, b, amount]
function parseTint(el) {
  const hex = /^#?([\da-f]{6})$/i.exec(el.dataset.glassTint || '');
  if (!hex) return [0, 0, 0, 0];
  const n = parseInt(hex[1], 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, Number(el.dataset.glassTintAmount) || 0.6];
}

export default function GlassScene() {
  const canvasRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) {
      setFailed(true);
      return undefined;
    }
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    if (vs && fs) {
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
    }
    if (!vs || !fs || !gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setFailed(true);
      return undefined;
    }
    gl.useProgram(prog);

    // Full-screen triangle (covers whatever viewport is set).
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const u = Object.fromEntries(
      ['uMode', 'uRes', 'uTime', 'uScale', 'uRegionH', 'uSize', 'uRect', 'uRadius', 'uTint', 'uMouse'].map((n) => [
        n,
        gl.getUniformLocation(prog, n),
      ]),
    );
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let meta = new WeakMap(); // element -> { radius, ctx, tint }

    let dpr = 1;
    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      // Cap resolution: at most 1.5x and ~2.4 megapixels, so big/retina screens stay smooth.
      dpr = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(2_400_000 / (w * h)));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      meta = new WeakMap(); // radii can change at breakpoints
    };
    resize();
    window.addEventListener('resize', resize);

    const mouse = { x: -1e4, y: -1e4, tx: -1e4, ty: -1e4 };
    const onPointer = (e) => {
      if (mouse.x < -1e3) Object.assign(mouse, { x: e.clientX, y: e.clientY });
      mouse.tx = e.clientX;
      mouse.ty = e.clientY;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    const onLost = (e) => {
      e.preventDefault();
      setFailed(true);
    };
    canvas.addEventListener('webglcontextlost', onLost);
    document.documentElement.classList.add('has-webgl-glass');

    let raf = 0;
    const start = performance.now();
    const frame = (now) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const bufW = canvas.width;
      const bufH = canvas.height;
      // Ease the light toward the pointer so highlights glide rather than jump.
      mouse.x += (mouse.tx - mouse.x) * 0.12;
      mouse.y += (mouse.ty - mouse.y) * 0.12;

      gl.uniform2f(u.uRes, vw, vh);
      gl.uniform1f(u.uTime, reduceMotion.matches ? 0 : (now - start) / 1000);
      gl.uniform2f(u.uMouse, mouse.x, mouse.y);

      // 1) Each glass surface: render into the bottom-left corner of the buffer, copy into its canvas.
      gl.uniform1i(u.uMode, 1);
      for (const surface of document.querySelectorAll('[data-glass] > canvas.glass-surface')) {
        const el = surface.parentElement;
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        if (!w || !h) continue;
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue; // off screen: keep last image
        let m = meta.get(el);
        if (!m) {
          m = { radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, ctx: surface.getContext('2d') };
          meta.set(el, m);
        }
        m.tint = parseTint(el); // read every frame: tint can follow state (e.g. open accordion)
        // Element resolution: screen dpr, shrunk only if the element is bigger than the buffer.
        const s = Math.min(dpr, bufW / w, bufH / h);
        const cw = Math.max(1, Math.round(w * s));
        const ch = Math.max(1, Math.round(h * s));
        if (surface.width !== cw || surface.height !== ch) {
          surface.width = cw;
          surface.height = ch;
        }
        gl.viewport(0, 0, cw, ch);
        gl.uniform1f(u.uScale, s);
        gl.uniform1f(u.uRegionH, ch);
        gl.uniform2f(u.uSize, w, h);
        gl.uniform4f(u.uRect, r.left, r.top, r.width, r.height);
        gl.uniform1f(u.uRadius, m.radius);
        gl.uniform4fv(u.uTint, m.tint);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        // Copy the region (bottom-left in GL = top-left at y = bufH - ch in image space).
        m.ctx.clearRect(0, 0, cw, ch);
        m.ctx.drawImage(canvas, 0, bufH - ch, cw, ch, 0, 0, cw, ch);
      }

      // 2) Backdrop last: this is what the fixed canvas presents.
      gl.uniform1i(u.uMode, 0);
      gl.viewport(0, 0, bufW, bufH);
      gl.uniform1f(u.uScale, dpr);
      gl.uniform1f(u.uRegionH, bufH);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      // Don't lose the context here: React StrictMode remounts with the same canvas.
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      canvas.removeEventListener('webglcontextlost', onLost);
      document.documentElement.classList.remove('has-webgl-glass');
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return failed ? <BgBlobs /> : <canvas ref={canvasRef} className="glass-canvas" aria-hidden />;
}
