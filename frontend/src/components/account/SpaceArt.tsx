"use client";

import { useEffect, useRef } from "react";

const W = 1058;
const H = 590;
/** Where the streaks fan out from, in picture pixels (read off the painting). */
const FROM = { x: 470, y: 360 };
/** The planet's disc, so streaks are not drawn across it. */
const EARTH = { x: 205, y: 340, r: 270 };
const COUNT = 90;
/** The canvas holds twice the picture's pixels so streaks stay sharp on dense screens. */
const DENSITY = 2;

type Streak = { a: number; d: number; v: number; w: number };

const fresh = (spread: boolean): Streak => ({
  a: Math.random() * Math.PI * 2,
  d: spread ? Math.random() * 700 : 20 + Math.random() * 60,
  v: 0.12 + Math.random() * 0.2, // grows with distance, so far ones move faster
  w: 0.6 + Math.random() * 1.1,
});

/**
 * The Journal's picture: a planet with its night side to the viewer, over a field of stars. The
 * lit surface drifts slowly so the planet seems to turn, and streaks of light carry on outward
 * across the sky in the direction the painting shows. Decoration only, so it is hidden from
 * assistive technology; with reduced motion nothing moves.
 */
export function SpaceArt({ open }: { open: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fast = useRef(open);
  useEffect(() => {
    fast.current = open;
  }, [open]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.scale(DENSITY, DENSITY);
    const streaks = Array.from({ length: COUNT }, () => fresh(true));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (dt: number) => {
      ctx.clearRect(0, 0, W, H);
      for (const s of streaks) {
        s.d += (s.d * s.v + 6) * dt * (fast.current ? 4 : 0.35);
        const x = FROM.x + Math.cos(s.a) * s.d;
        const y = FROM.y + Math.sin(s.a) * s.d;
        if (x < -40 || x > W + 40 || y < -40 || y > H + 40) Object.assign(s, fresh(false));
        if (Math.hypot(x - EARTH.x, y - EARTH.y) < EARTH.r) continue;
        const tail = Math.min(46, 3 + s.d * 0.07);
        const alpha = Math.min(0.8, s.d / 160);
        ctx.strokeStyle = `rgba(235,228,255,${alpha.toFixed(2)})`;
        ctx.lineWidth = s.w;
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(s.a) * tail, y - Math.sin(s.a) * tail);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
    };
    draw(0);
    if (reduced) return;
    let frame = 0;
    let last = performance.now();
    const loop = (t: number) => {
      if (!document.hidden) draw(Math.min(0.1, (t - last) / 1000));
      last = t;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="ac-dwrap ac-space" aria-hidden="true">
      <div className={`ac-art${open ? " ac-open" : ""}`} data-testid="art">
        <div className="ac-aura" />
        <div className="ac-pic">
        {/* eslint-disable-next-line @next/next/no-img-element -- fixed decorative painting */}
        <img src="/account/space.webp" alt="" width={W} height={H} />
        <div className="ac-earth">
          {/* eslint-disable-next-line @next/next/no-img-element -- same painting, drifting inside the planet */}
          <img src="/account/space.webp" alt="" width={W} height={H} />
        </div>
        <canvas ref={canvas} width={W * DENSITY} height={H * DENSITY} />
        </div>
        <span className="ac-dcap">{open ? "Opening" : "Your sky, in your words"}</span>
      </div>
    </div>
  );
}
