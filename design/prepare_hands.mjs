// Splits the painting of two hands holding a galaxy (design/hands-source.jpg) into the layers the
// Journal sign-in page needs, into frontend/public/account/:
//   hands.webp       the painting with the galaxy cut out, so the hands and stars stay still
//   galaxy.webp      the galaxy alone, to be turned: the hands are painted out of it (the gaps filled with
//                    the galaxy's own colours) so no finger turns with it
//   galaxy-mask.png  where the galaxy is: a soft ellipse minus the fingers and palm in front of it
// Dark sky is made see-through and the edges fade out, so the picture melts into the page.
//
//   node design/prepare_hands.mjs        (needs the frontend's dependencies installed)

import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const sharp = createRequire(new URL("../frontend/package.json", import.meta.url))("sharp");
const here = (p) => fileURLToPath(new URL(p, import.meta.url));

const W = 735, H = 588, SCALE = 2; // the painting is small: doubled with a light sharpen
// The galaxy, measured on the painting: centre, tilt and the ellipse it fills (a long, b short).
export const GALAXY = { cx: 283, cy: 337, tilt: 32, a: 320, b: 150 };
// What is in front of the galaxy, traced on the painting
const UPPER_HAND = "150,148 560,148 560,328 500,308 450,297 400,282 380,252 350,225 300,215 270,240 245,235 235,215 210,222 172,222";
const LOWER_HAND = "0,313 75,313 95,350 125,385 165,415 200,440 235,465 280,488 325,500 365,507 380,588 0,588";

const { cx, cy, tilt, a, b } = GALAXY;
const w = W * SCALE, h = H * SCALE;
const maskSvg = `<svg width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="g"><stop offset=".62" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
    <filter id="s" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.2"/></filter>
  </defs>
  <rect width="${W}" height="${H}" fill="#000"/>
  <g transform="translate(${cx} ${cy}) rotate(${tilt}) scale(1 ${b / a})"><circle r="${a}" fill="url(#g)"/></g>
  <g fill="#000" filter="url(#s)"><polygon points="${UPPER_HAND}"/><polygon points="${LOWER_HAND}"/></g>
</svg>`;

// For the turning layer: the galaxy's ellipse (a little wider) without the hands, hands grown by 13px
const texSvg = `<svg width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${W}" height="${H}" fill="#000"/>
  <g transform="translate(${cx} ${cy}) rotate(${tilt}) scale(1 ${b / a})"><circle r="${a * 1.04}" fill="#fff"/></g>
  <g fill="#000" stroke="#000" stroke-width="26" stroke-linejoin="round"><polygon points="${UPPER_HAND}"/><polygon points="${LOWER_HAND}"/></g>
</svg>`;

const grey = await sharp(Buffer.from(maskSvg)).greyscale().raw().toBuffer(); // 1 channel, W*S x H*S
const size = { width: w, height: h, channels: 4 };
const pixels = await sharp(here("hands-source.jpg"))
  .resize(W * SCALE, H * SCALE, { kernel: "lanczos3" }).sharpen({ sigma: 1 }).removeAlpha().ensureAlpha()
  .raw().toBuffer();

const valid = Float32Array.from(await sharp(Buffer.from(texSvg)).greyscale().raw().toBuffer(), (v) => v / 255);

// Gaussian-ish blur (three box passes) of one float plane
function blur(plane, sigma) {
  const r = Math.max(1, Math.round(sigma * 0.9)), n = 2 * r + 1;
  let src = plane, dst = new Float32Array(plane.length);
  const pass = (horizontal) => {
    const len = horizontal ? w : h, lines = horizontal ? h : w, step = horizontal ? 1 : w, jump = horizontal ? w : 1;
    for (let l = 0; l < lines; l++) {
      const base = l * jump;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += src[base + Math.min(len - 1, Math.max(0, k)) * step];
      for (let k = 0; k < len; k++) {
        dst[base + k * step] = sum / n;
        sum += src[base + Math.min(len - 1, k + r + 1) * step] - src[base + Math.max(0, k - r) * step];
      }
    }
    [src, dst] = [dst, src];
  };
  for (let i = 0; i < 3; i++) { pass(true); pass(false); }
  return src;
}

const soft = blur(valid, 14); // so the faint patch where a hand was fades in rather than starting at an edge
const smooth = (lo, hi, v) => { const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo))); return t * t * (3 - 2 * t); };
const top = Buffer.from(pixels), bottom = Buffer.from(pixels), mask = Buffer.alloc(pixels.length, 255);

// Paint the hands out of the turning layer: where `valid` is low, use the average of the
// galaxy colours around it, trying a small area first and a wide one for the big gaps.
const filled = [0, 1, 2].map((c) => {
  const have = new Float32Array(w * h), plane = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { have[i] = valid[i]; plane[i] = pixels[i * 4 + c] * valid[i]; }
  const out = Float32Array.from(plane, (v, i) => (valid[i] > 0.98 ? v : 0));
  const weight = Float32Array.from(valid, (v) => (v > 0.98 ? 1 : v));
  for (const sigma of [12, 40, 120]) {
    const num = blur(plane, sigma), den = blur(have, sigma);
    for (let i = 0; i < w * h; i++) {
      if (weight[i] >= 1 || den[i] < 0.02) continue;
      const take = (1 - weight[i]) * Math.min(1, den[i] * 4);
      out[i] += (num[i] / den[i]) * 0.8 * take; weight[i] += take;
    }
  }
  return Float32Array.from(out, (v, i) => v / Math.max(weight[i], 1e-3));
});
for (let i = 0, p = 0; i < w * h; i++, p += 4) {
  const x = i % w, y = (i / w) | 0;
  const m = grey[i] / 255;
  // dark sky -> transparent, so the picture sits on the page rather than on a black box
  const lit = smooth(0.07, 0.28, Math.max(pixels[p], pixels[p + 1], pixels[p + 2]) / 255);
  // edges fade out
  const nx = Math.abs(x / w - 0.5) * 2, ny = Math.abs(y / h - 0.5) * 2;
  const edge = 1 - smooth(0.7, 1, Math.pow(nx ** 4 + ny ** 4, 0.25));
  for (let c = 0; c < 3; c++) top[p + c] = Math.round(valid[i] * pixels[p + c] + (1 - valid[i]) * filled[c][i]);
  const litTop = smooth(0.07, 0.28, Math.max(top[p], top[p + 1], top[p + 2]) / 255);
  top[p + 3] = Math.round(255 * litTop * edge * (0.3 + 0.7 * soft[i]));
  bottom[p + 3] = Math.round(255 * lit * edge * (1 - m));
  mask[p] = mask[p + 1] = mask[p + 2] = 255;
  mask[p + 3] = Math.round(255 * m);
}
const out = (buf, file, fmt) => sharp(buf, { raw: size })[fmt](fmt === "webp" ? { quality: 90, alphaQuality: 100 } : {}).toFile(here(`../frontend/public/account/${file}`));
await Promise.all([out(bottom, "hands.webp", "webp"), out(top, "galaxy.webp", "webp"), out(mask, "galaxy-mask.png", "png")]);
console.log("done");
