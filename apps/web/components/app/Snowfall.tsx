"use client";
import { useEffect, useRef } from "react";

/** Flakes per 100,000 px² of viewport: about 50 on a laptop, 18 on a phone. */
const DENSITY = 4.8;
const MAX_FLAKES = 70;

interface Flake { x: number; y: number; r: number; speed: number; drift: number; phase: number; alpha: number }

/**
 * Light snowfall behind the page. Pale ice-blue on white, slow, and never on
 * top of content. Stops when the tab is hidden; absent under reduced motion.
 */
export default function Snowfall() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let flakes: Flake[] = [];
    let frame = 0;
    let last = performance.now();
    const spawn = (w: number, h: number, top = false): Flake => ({
      x: Math.random() * w,
      y: top ? -8 : Math.random() * h,
      r: 1 + Math.random() * 2.4,
      speed: 12 + Math.random() * 22,
      drift: 6 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.4,
    });
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = window.innerWidth;
      const h = window.innerHeight;
      el.width = w * dpr;
      el.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(MAX_FLAKES, Math.round((w * h * DENSITY) / 100_000));
      flakes = Array.from({ length: count }, () => spawn(w, h));
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i]!;
        f.y += f.speed * dt;
        f.phase += dt * 0.8;
        const x = f.x + Math.sin(f.phase) * f.drift;
        if (f.y > h + 8) flakes[i] = spawn(w, h, true);
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(122, 172, 204, ${f.alpha})`;
        ctx.fill();
      }
      frame = requestAnimationFrame(tick);
    };
    const visibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    resize();
    frame = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 h-full w-full" />;
}
