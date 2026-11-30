// The soft blue and teal nebula behind the "Your reading and the Guide" heading: clouds with warm
// dust, drawn once onto a small canvas that the page stretches, then a scatter of stars.

import { rng } from "@/lib/galaxy";

function hash(a: number, b: number): number {
  const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return q - Math.floor(q);
}

/** Smooth value noise: the four corners of a cell blended. */
function valueNoise(a: number, b: number): number {
  const ai = Math.floor(a);
  const bi = Math.floor(b);
  const af = a - ai;
  const bf = b - bi;
  const u = af * af * (3 - 2 * af);
  const v = bf * bf * (3 - 2 * bf);
  return hash(ai, bi) * (1 - u) * (1 - v) + hash(ai + 1, bi) * u * (1 - v) + hash(ai, bi + 1) * (1 - u) * v + hash(ai + 1, bi + 1) * u * v;
}

/** Five layers of noise, each finer and fainter than the last. */
function fbm(a: number, b: number): number {
  let sum = 0;
  let amp = 0.5;
  for (let k = 0; k < 5; k++) {
    sum += amp * valueNoise(a, b);
    a = a * 2.03 + 5.2;
    b = b * 2.03 + 1.3;
    amp *= 0.5;
  }
  return sum;
}

export function drawNebula(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const image = ctx.createImageData(W, H);
  const d = image.data;
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const u = px / W;
      const v = py / H;
      const n = fbm(u * 3.4, v * 1.9);
      const m = fbm(u * 2.2 + 9, v * 1.3 + 3);
      const density = Math.pow(Math.max(0, Math.min(1, (n - 0.36) * 2.3)), 1.5);
      const weight =
        0.3 +
        0.95 * Math.exp(-(((u - 0.72) * (u - 0.72)) / 0.07 + ((v - 0.45) * (v - 0.45)) / 0.1)) +
        0.35 * Math.exp(-(((u - 0.08) * (u - 0.08)) / 0.05 + ((v - 0.7) * (v - 0.7)) / 0.08));
      const warm = Math.max(0, m - 0.58) * 2.4;
      const o = (py * W + px) * 4;
      d[o] = 22 + 60 * warm + 20 * m;
      d[o + 1] = 44 + 40 * warm + 50 * m;
      d[o + 2] = 104 + 10 * warm + 40 * m;
      d[o + 3] = Math.min(255, density * weight * 230);
    }
  }
  ctx.putImageData(image, 0, 0);
  const r = rng(4);
  for (let k = 0; k < 260; k++) {
    ctx.fillStyle = `rgba(255,${226 + Math.round(r() * 29)},${190 + Math.round(r() * 50)},${0.25 + r() * 0.7})`;
    const size = r() < 0.06 ? 1.8 : 1;
    ctx.fillRect(r() * W, r() * H, size, size);
  }
}
