"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { HUSH_EVENT, HUSH_TOTAL_MS, hushPace } from "@/lib/warm";

/** When the last hush began (performance.now ms). Shared by both layers so they stop together. */
const hush = { at: -Infinity };
const paceNow = (now: number) => hushPace(now - hush.at);

/*
 * Two layers:
 * 1. A WebGL field of soft flakes behind the content, in three depth bands.
 *    Each flake's position is a pure function of time in the vertex shader,
 *    so the CPU does no per-frame work for it: one draw call, under 200 points.
 * 2. A 2D layer on top: a few near flakes that land on a drift along the
 *    bottom edge of the screen. The drift lies behind the page, so it never
 *    covers a button. The drift is a height map; landings raise it,
 *    steep steps slide sideways, and it stops growing at a cap.
 * Under reduced motion only a still drift is drawn.
 */

const VERT = `
attribute vec4 a; // x0 (0..1), y0 (0..1), speed px/s, size px
attribute vec2 b; // sway phase, depth (0 far .. 1 near)
uniform vec2 res;
uniform float t;
uniform float dpr;
varying float vDepth;
void main() {
  float h = res.y + 40.0;
  float y = mod(a.y * h + t * a.z, h) - 20.0;
  float x = a.x * (res.x + 40.0) + sin(t * (0.35 + 0.5 * b.y) + b.x) * (8.0 + 22.0 * b.y) + t * a.z * 0.12;
  x = mod(x, res.x + 40.0) - 20.0;
  gl_Position = vec4(x / res.x * 2.0 - 1.0, 1.0 - y / res.y * 2.0, 0.0, 1.0);
  gl_PointSize = a.w * dpr;
  vDepth = b.y;
}`;

const FRAG = `
precision mediump float;
varying float vDepth;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  if (r > 1.0) discard;
  // Soft round falloff, softer for near flakes (out of focus). On a white page
  // the flake is a pale ice-blue, darker at the core, so it reads as snow, not a ring.
  float soft = mix(0.45, 1.0, vDepth);
  float alpha = exp(-r * r / (0.18 * soft)) * mix(0.35, 0.6, vDepth);
  vec3 col = mix(vec3(0.62, 0.75, 0.84), vec3(0.78, 0.86, 0.92), r);
  gl_FragColor = vec4(col * alpha, alpha);
}`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
}

/** Starts the GPU flake field. Returns a stop function, or null when WebGL isn't available. */
function startField(canvas: HTMLCanvasElement): (() => void) | null {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false, alpha: true });
  if (!gl) return null;
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const buffer = gl.createBuffer();
  const aLoc = gl.getAttribLocation(prog, "a");
  const bLoc = gl.getAttribLocation(prog, "b");
  const res = gl.getUniformLocation(prog, "res");
  const time = gl.getUniformLocation(prog, "t");
  const dprLoc = gl.getUniformLocation(prog, "dpr");
  let count = 0;

  const build = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    gl.viewport(0, 0, canvas.width, canvas.height);
    count = Math.min(180, Math.round((w * h) / 7000));
    const data = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      // Many small far flakes, fewer big near ones.
      const band = Math.random();
      const depth = band < 0.55 ? Math.random() * 0.3 : band < 0.85 ? 0.3 + Math.random() * 0.4 : 0.7 + Math.random() * 0.3;
      data.set([Math.random(), Math.random(), 14 + depth * 46 + Math.random() * 8, 2 + depth * 7 + Math.random() * 1.5, Math.random() * 6.28, depth], i * 6);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(aLoc);
    gl.vertexAttribPointer(aLoc, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(bLoc);
    gl.vertexAttribPointer(bLoc, 2, gl.FLOAT, false, 24, 16);
    gl.uniform2f(res, w, h);
    gl.uniform1f(dprLoc, dpr);
  };

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let simTime = 0;
  let lastDraw = performance.now();
  let frame = 0;
  const draw = () => {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const now = performance.now();
    simTime += (Math.min(50, now - lastDraw) / 1000) * paceNow(now);
    lastDraw = now;
    gl.uniform1f(time, simTime);
    gl.drawArrays(gl.POINTS, 0, count);
    if (!document.hidden) frame = requestAnimationFrame(draw);
  };
  const onVisible = () => {
    cancelAnimationFrame(frame);
    if (!document.hidden) frame = requestAnimationFrame(draw);
  };
  build();
  frame = requestAnimationFrame(draw);
  window.addEventListener("resize", build);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", build);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

const COLUMN_PX = 4;
const SLOPE = 1.4; // largest height step between columns before snow slides
const capFor = (w: number) => (w < 640 ? 30 : 48);
const PLOUGH_RADIUS = 44;

/*
 * The drift is drawn by a shader from a height map (one byte per 4px column,
 * uploaded as a 1-pixel-tall texture each frame). Grain and glints come from
 * the same value noise the fragment shader computes, so no image is loaded.
 */
const DRIFT_FRAG = `
precision mediump float;
uniform sampler2D hmap;
uniform vec2 res;      // css px of this canvas
uniform float dpr;
uniform float t;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float heightAt(float x) { return texture2D(hmap, vec2(clamp(x / res.x, 0.0, 1.0), 0.5)).r * 255.0; }
void main() {
  vec2 p = gl_FragCoord.xy / dpr;               // css px, y up from the bottom edge
  float h = heightAt(p.x);
  if (h < 0.5) discard;
  // Lumpy surface: noise scaled by depth so thin snow stays thin.
  float lump = (vnoise(vec2(p.x * 0.06, 1.7)) - 0.5) * min(h, 10.0) * 0.5;
  float surf = h + lump;
  float d = surf - p.y;                          // depth below the surface, px
  float shadow = (1.0 - smoothstep(0.0, 7.0, -d)) * 0.10 * step(d, 0.0);
  if (d < 0.0) { gl_FragColor = vec4(vec3(0.12, 0.37, 0.55) * shadow, shadow); return; }
  // Slope for light from the upper left.
  float slope = (heightAt(p.x + 3.0) - heightAt(p.x - 3.0)) / 6.0;
  float lit = clamp(0.5 - slope * 0.9, 0.0, 1.0);
  vec3 deep = vec3(0.80, 0.88, 0.94);            // packed snow, faintly blue
  vec3 top = vec3(1.0);
  float depthMix = smoothstep(0.0, max(surf, 6.0), d);
  vec3 col = mix(top, deep, depthMix * 0.85);
  col -= (1.0 - lit) * 0.05 * vec3(1.0, 0.7, 0.4);   // shade faces turned away, toward blue
  col -= (vnoise(p * 0.45) - 0.5) * 0.05;        // grain
  float lip = 1.0 - smoothstep(0.0, 2.2, d);     // crisp outline where snow meets air
  col = mix(col, vec3(0.62, 0.76, 0.86), lip * 0.55);
  // Glints near the surface: a few cells twinkle.
  vec2 cell = floor(p / 3.0);
  float g = hash(cell);
  float glint = step(0.986, g) * smoothstep(6.0, 1.0, d) * pow(max(0.0, sin(t * (1.0 + g * 3.0) + g * 40.0)), 8.0);
  col += glint * 0.6;
  float a = smoothstep(0.0, 1.0, d);
  gl_FragColor = vec4(col * a, a);
}`;

const DRIFT_VERT = `
attribute vec2 pos;
void main() { gl_Position = vec4(pos, 0.0, 1.0); }`;

interface Near { x: number; y: number; r: number; vy: number; phase: number }

/**
 * The drift along the bottom of the screen and the near flakes that feed it.
 * Moving the pointer through the drift ploughs the snow aside; falling snow
 * fills the gap back in.
 */
function startDrift(flakes: HTMLCanvasElement, drift: HTMLCanvasElement, animate: boolean) {
  const ctx = flakes.getContext("2d");
  const gl = drift.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!ctx || !gl) return () => {};
  const vs = compile(gl, gl.VERTEX_SHADER, DRIFT_VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, DRIFT_FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return () => {};
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return () => {};
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const posLoc = gl.getAttribLocation(prog, "pos");
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const uRes = gl.getUniformLocation(prog, "res");
  const uDpr = gl.getUniformLocation(prog, "dpr");
  const uT = gl.getUniformLocation(prog, "t");

  let w = 0;
  let h = 0;
  let heights = new Float32Array(0);
  let bytes = new Uint8Array(0);
  let near: Near[] = [];
  const spawn = (top: boolean): Near => ({ x: Math.random() * w, y: top ? -10 : Math.random() * h, r: 2 + Math.random() * 2.4, vy: 34 + Math.random() * 26, phase: Math.random() * 6.28 });

  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 32;
  const sctx = sprite.getContext("2d");
  if (sctx) {
    const g = sctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(176,204,222,0.95)");
    g.addColorStop(0.5, "rgba(200,222,236,0.6)");
    g.addColorStop(1, "rgba(200,222,236,0)");
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 32, 32);
  }

  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const old = heights;
    w = window.innerWidth;
    h = window.innerHeight;
    const cap = capFor(w);
    flakes.width = w * dpr;
    flakes.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drift.width = w * dpr;
    drift.height = (cap + 16) * dpr;
    drift.style.height = `${cap + 16}px`;
    gl.viewport(0, 0, drift.width, drift.height);
    gl.uniform2f(uRes, w, cap + 16);
    gl.uniform1f(uDpr, dpr);
    heights = new Float32Array(Math.ceil(w / COLUMN_PX) + 1);
    bytes = new Uint8Array(heights.length);
    // Keep what has fallen; otherwise start with an uneven layer so the drift shows at once.
    for (let i = 0; i < heights.length; i++) heights[i] = old[i] ?? 9 + Math.sin(i * 0.09) * 3 + Math.sin(i * 0.31) * 1.5 + Math.random();
    near = Array.from({ length: Math.min(30, Math.round(w / 44)) }, () => spawn(false));
  };

  const settle = () => {
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < heights.length - 1; i++) {
        const d = heights[i]! - heights[i + 1]!;
        if (Math.abs(d) > SLOPE) {
          const move = (d - Math.sign(d) * SLOPE) / 2;
          heights[i] = heights[i]! - move;
          heights[i + 1] = heights[i + 1]! + move;
        }
      }
  };

  /** Push snow out of a circle around the pointer, onto ridges either side. Some of it is lost, like real ploughing. */
  const plough = (px: number, py: number) => {
    const above = h - py;
    const cap = capFor(w);
    if (above > cap + PLOUGH_RADIUS) return;
    const centre = Math.round(px / COLUMN_PX);
    const span = Math.ceil(PLOUGH_RADIUS / COLUMN_PX);
    let removed = 0;
    for (let k = -span; k <= span; k++) {
      const c = centre + k;
      if (c < 0 || c >= heights.length) continue;
      const dx = k * COLUMN_PX;
      const reach = Math.sqrt(Math.max(0, PLOUGH_RADIUS * PLOUGH_RADIUS - dx * dx));
      const floor = Math.max(0, above - reach);
      if (heights[c]! > floor) {
        removed += heights[c]! - floor;
        heights[c] = floor;
      }
    }
    const share = (removed * 0.5) / 4;
    for (const side of [-1, 1])
      for (let k = 1; k <= 2; k++) {
        const c = centre + side * (span + k);
        if (c >= 0 && c < heights.length) heights[c] = Math.min(cap * 1.15, heights[c]! + share);
      }
  };
  const onPointer = (e: PointerEvent) => plough(e.clientX, e.clientY);

  const drawDrift = (now: number) => {
    for (let i = 0; i < heights.length; i++) bytes[i] = Math.min(255, Math.max(0, Math.round(heights[i]!)));
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, bytes.length, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes);
    gl.uniform1f(uT, now / 1000);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  let last = performance.now();
  let frame = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000) * paceNow(now);
    last = now;
    const cap = capFor(w);
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < near.length; i++) {
      const f = near[i]!;
      f.y += f.vy * dt;
      f.phase += dt * 0.9;
      const x = f.x + Math.sin(f.phase) * 14;
      const col = Math.max(0, Math.min(heights.length - 1, Math.round(x / COLUMN_PX)));
      if (f.y >= h - heights[col]!) {
        // Spread each landing over a few columns so the drift grows smoothly.
        for (let k = -3; k <= 3; k++) {
          const c = col + k;
          if (c >= 0 && c < heights.length && heights[c]! < cap) heights[c] = heights[c]! + (0.5 - Math.abs(k) * 0.12) * f.r * 0.3;
        }
        near[i] = spawn(true);
        continue;
      }
      ctx.drawImage(sprite, x - f.r * 2, f.y - f.r * 2, f.r * 4, f.r * 4);
    }
    settle();
    drawDrift(now);
    if (!document.hidden) frame = requestAnimationFrame(tick);
  };
  const onVisible = () => {
    cancelAnimationFrame(frame);
    if (!document.hidden && animate) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };
  const onResize = () => {
    resize();
    if (!animate) drawDrift(0);
  };

  resize();
  if (animate) {
    frame = requestAnimationFrame(tick);
    window.addEventListener("pointermove", onPointer, { passive: true });
  } else drawDrift(0);
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", onPointer);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** Snow on every page except the full-screen map and sign-in. Lives in the root layout so the drift survives navigation. */
export default function Snowfall() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    let timer = 0;
    const onHush = (e: Event) => {
      hush.at = performance.now();
      setMessage((e as CustomEvent<string>).detail);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMessage(""), HUSH_TOTAL_MS - 1200);
    };
    window.addEventListener(HUSH_EVENT, onHush);
    return () => {
      window.removeEventListener(HUSH_EVENT, onHush);
      window.clearTimeout(timer);
    };
  }, []);
  const path = usePathname();
  const field = useRef<HTMLCanvasElement>(null);
  const flakes = useRef<HTMLCanvasElement>(null);
  const drift = useRef<HTMLCanvasElement>(null);
  const hidden = path === "/" || path.startsWith("/map") || path.startsWith("/login") || path.startsWith("/register");

  useEffect(() => {
    if (hidden || !field.current || !flakes.current || !drift.current) return;
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stopField = animate ? startField(field.current) : null;
    const stopDrift = startDrift(flakes.current, drift.current, animate);
    return () => {
      stopField?.();
      stopDrift();
    };
  }, [hidden]);

  if (hidden) return null;
  return (
    <>
      <canvas ref={field} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 h-full w-full" />
      <canvas ref={flakes} aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 h-full w-full" />
      <canvas ref={drift} aria-hidden="true" className="pointer-events-none fixed inset-x-0 bottom-0 z-0 w-full" />
      <p role="status" aria-live="polite"
        className={`pointer-events-none fixed inset-x-0 top-28 z-30 mx-auto w-fit max-w-[90vw] rounded-xl bg-white px-5 py-3 text-center text-ink shadow-sheet transition-[opacity,transform] duration-500 ease-out ${message ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"}`}>
        {message && <><span className="block font-medium">The snow stopped for a moment.</span><span className="block text-sm text-ink-muted">{message}</span></>}
      </p>
    </>
  );
}
