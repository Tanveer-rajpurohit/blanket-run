"use client";
import { useEffect, useRef } from "react";
import { isSettled } from "./figures";
import { createScene } from "./scene";
import { SCREENS, frameAt, stillAt } from "./story";

/** The city behind the landing page. Scrolling the page is what moves the scooter. */
export default function RunStage({ onDigits, onDawn }: { onDigits: (count: number) => void; onDawn: (isDawn: boolean) => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const report = useRef({ onDigits, onDawn });
  useEffect(() => {
    report.current = { onDigits, onDawn };
  }, [onDigits, onDawn]);

  useEffect(() => {
    const el = stage.current!, scene = createScene(canvas.current!, () => { wake(); reveal(); });
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0, h = 0, at = -1, last = 0, frame = 0, speed = 0, isSeen = true, isOver = false, digits = -1, isDawn: boolean | null = null;

    const target = () => Math.max(0, Math.min(SCREENS - 1, -el.parentElement!.getBoundingClientRect().top / (h || 1)));
    const paint = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const goal = calm.matches ? stillAt(target()) : target();
      const before = at < 0 ? goal : at;
      // Follows the scroll with a little weight, so a wheel notch becomes a glide.
      at = calm.matches || at < 0 || Math.abs(goal - at) < 0.0004 ? goal : at + (goal - at) * (1 - Math.exp(-dt * 9));
      const f = frameAt(at, w >= 900);
      const travelled = f.ours - frameAt(before, w >= 900).ours;
      speed += (travelled / dt - speed) * Math.min(1, dt * 6);
      scene.draw(f, calm.matches ? 4 : now / 1000, speed, calm.matches);
      const shared = { left: f.left, right: f.right, foot: f.foot, dawn: f.mist, "dawn-text": f.dawnText };
      for (const [name, value] of Object.entries(shared)) el.parentElement!.style.setProperty(`--${name}`, value.toFixed(3));
      // Words fade as they come and go, so they never slide across the scooter.
      for (const words of el.parentElement!.querySelectorAll<HTMLElement>(".run-words")) {
        const top = words.getBoundingClientRect().top / h;
        words.style.opacity = Math.max(0, Math.min(1, top < 0 ? 1 + top / 0.3 : 1 - top / 0.5)).toFixed(3);
      }
      if (f.digits !== digits) report.current.onDigits((digits = f.digits));
      if (f.mist > 0.4 !== isDawn) report.current.onDawn((isDawn = f.mist > 0.4));
    };
    // The city fades in once the figures in view are modelled, or after a moment on a slow phone.
    const reveal = (isLate = false) => {
      if (isLate || (at >= 0 && isSettled())) canvas.current?.style.setProperty("opacity", "1");
    };
    const late = window.setTimeout(reveal, 2500, true);
    const loop = (now: number) => {
      const isFirst = at < 0;
      paint(now);
      if (isFirst) reveal();
      frame = isSeen && !calm.matches ? requestAnimationFrame(loop) : 0;
    };
    const wake = () => {
      if (!frame && !isOver && h) frame = requestAnimationFrame(loop);
    };
    const size = () => {
      w = el.clientWidth;
      h = el.clientHeight;
      scene.resize(w, h);
      wake();
    };
    const watcher = new IntersectionObserver(([e]) => {
      isSeen = e!.isIntersecting;
      if (isSeen) wake();
    });
    const sizer = new ResizeObserver(size);
    sizer.observe(el);
    watcher.observe(el);
    window.addEventListener("scroll", wake, { passive: true });
    calm.addEventListener("change", wake);
    // The road paint and roof signs need the page's font.
    void document.fonts.ready.then(wake);
    return () => {
      isOver = true;
      window.clearTimeout(late);
      scene.stop();
      cancelAnimationFrame(frame);
      sizer.disconnect();
      watcher.disconnect();
      window.removeEventListener("scroll", wake);
      calm.removeEventListener("change", wake);
    };
  }, []);

  return (
    <div ref={stage} aria-hidden="true" className="run-stage">
      <canvas ref={canvas} className="font-display absolute inset-0 size-full opacity-0 transition-opacity duration-700" />
      <div className="run-scrim run-scrim-left" />
      <div className="run-scrim run-scrim-right" />
      <div className="run-scrim run-scrim-foot" />
      <div className="run-scrim run-scrim-dawn" />
      <div className="run-scrim run-scrim-top" />
    </div>
  );
}
