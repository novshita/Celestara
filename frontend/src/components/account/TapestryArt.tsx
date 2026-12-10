"use client";

import { useEffect, useRef } from "react";

/** The stars' places on the 1030px canvas: the tapestry sits at offset 147; the rest carry on past its edge. */
const OFFSET = 147;
const CENTRE = 515;
const CANVAS = 1030;
const ON_PICTURE: [number, number, number][] = [
  [192, 148, 14], [223, 136, 13], [199, 201, 12], [211, 278, 13], [197, 290, 12], [176, 383, 14], [515, 196, 14],
  [433, 238, 14], [528, 246, 13], [516, 260, 13], [502, 362, 14], [545, 482, 14], [50, 8, 12], [210, 16, 14],
  [180, 40, 11], [105, 88, 12], [68, 130, 14], [12, 78, 10], [460, 14, 14], [545, 6, 10], [587, 40, 14],
  [662, 40, 13], [700, 82, 14], [725, 105, 12], [730, 258, 10], [15, 298, 10], [5, 345, 9], [716, 520, 11],
  [690, 610, 10], [700, 655, 11], [60, 656, 10], [435, 700, 10], [330, 60, 9], [280, 100, 8], [620, 190, 8],
  [80, 430, 9], [690, 380, 8],
];

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stars with a place and a twinkle phase and speed; fixed seed so the sky is the same every visit. */
function makeStars() {
  const rand = seeded(5);
  const stars = ON_PICTURE.map(([x, y, r]) => [x + OFFSET, y + OFFSET, r]);
  while (stars.length < ON_PICTURE.length + 80) {
    const x = rand() * CANVAS;
    const y = rand() * CANVAS;
    if (Math.hypot(x - CENTRE, y - CENTRE) > 372) stars.push([x, y, 6 + rand() * 7]);
  }
  return stars.map((s) => ({ x: s[0], y: s[1], r: s[2], phase: rand() * 6.28, speed: 0.5 + rand() * 1.1 }));
}

/**
 * The Profile's picture: a tapestry of a figure holding a globe, feathered into the sky, with stars
 * that twinkle over it and carry on past its edge, light travelling round the ring, and a slight
 * parallax with the pointer. Decoration only, so it is hidden from assistive technology; with
 * reduced motion the stars are drawn once and nothing moves.
 */
export function TapestryArt({ open }: { open: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const par = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const stars = makeStars();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (t: number) => {
      ctx.clearRect(0, 0, CANVAS, CANVAS);
      for (const s of stars) {
        const dist = Math.hypot(s.x - CENTRE, s.y - CENTRE);
        const a = (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 0.001 * s.speed + s.phase))) * (dist > 372 ? Math.max(0, 1 - (dist - 372) / 190) : 1);
        if (a < 0.02) continue;
        const R = s.r * 0.4;
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, R * 1.7);
        g.addColorStop(0, `rgba(255,240,190,${(0.9 * a).toFixed(2)})`);
        g.addColorStop(0.35, `rgba(255,214,130,${(0.35 * a).toFixed(2)})`);
        g.addColorStop(1, "rgba(255,200,110,0)");
        ctx.fillStyle = g;
        ctx.fillRect(s.x - R * 1.7, s.y - R * 1.7, R * 3.4, R * 3.4);
        ctx.strokeStyle = `rgba(255,240,200,${(0.85 * a).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(s.x - R * 1.4, s.y);
        ctx.lineTo(s.x + R * 1.4, s.y);
        ctx.moveTo(s.x, s.y - R * 1.4);
        ctx.lineTo(s.x, s.y + R * 1.4);
        ctx.stroke();
      }
    };
    draw(0);
    if (reduced) return;

    let frame = 0;
    let last = 0;
    const loop = (t: number) => {
      if (t - last > 33 && !document.hidden) {
        last = t;
        draw(t);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    let pending = false;
    const onMove = (e: PointerEvent) => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        const nx = e.clientX / innerWidth - 0.5;
        const ny = e.clientY / innerHeight - 0.5;
        if (par.current) par.current.style.translate = `${(-nx * 12).toFixed(1)}px ${(-ny * 9).toFixed(1)}px`;
      });
    };
    document.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div className="ac-dwrap ac-tap" aria-hidden="true">
      <div className={`ac-orr${open ? " ac-open" : ""}`} data-testid="door">
        <div className="ac-halo" />
        <div className="ac-par" ref={par}>
          <div className="ac-pc2">
            <div className="ac-pimg" />
            <i className="ac-ringlt" />
            <i className="ac-sph" />
          </div>
          <canvas ref={canvas} width={CANVAS} height={CANVAS} />
        </div>
        <span className="ac-dcap">{open ? "Welcome" : "Your saved sky"}</span>
      </div>
    </div>
  );
}
