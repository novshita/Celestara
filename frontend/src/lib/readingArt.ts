// The drawn pieces of the "Your reading and the Guide" section (design/Celestara Reading and
// Guide.html): the fan of three tarot cards with a crescent and orbits, the constellations, the two
// line emblems, the frame's corner curl, the Guide's star and its ink divider. Each is built as SVG
// text and drawn once; nothing here touches the page, so it is all pure and can be tested.

import { rng } from "@/lib/galaxy";

const GOLD = "#d8b46a";
const CREAM = "#f6e7bd";

/** A four-pointed star path centred on (cx, cy) with outer radius r. */
export function star4(cx: number, cy: number, r: number): string {
  const k = r * 0.22;
  return `M${cx} ${cy - r}L${cx + k} ${cy - k}L${cx + r} ${cy}L${cx + k} ${cy + k}L${cx} ${cy + r}L${cx - k} ${cy + k}L${cx - r} ${cy}L${cx - k} ${cy - k}Z`;
}

type Dot = readonly [number, number, number?];

const dots = (list: readonly Dot[], r: number, o = 0.8): string =>
  list.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="${p[2] ?? r}" fill="${CREAM}" opacity="${o}"/>`).join("");

const f1 = (n: number): string => n.toFixed(1);
const polyline = (points: readonly (readonly number[])[], stroke: string, width: string): string =>
  `<polyline points="${points.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;

// ---- line emblems -----------------------------------------------------------------------------

const point = (r: number, a: number): [string, string] => {
  const t = (a * Math.PI) / 180;
  return [f1(32 + r * Math.cos(t)), f1(32 + r * Math.sin(t))];
};

function rays(n: number, r1: number, ra: number, rb: number): string {
  let s = "";
  for (let i = 0; i < n; i++) {
    const a = (i * 360) / n;
    const p = point(r1, a);
    const q = point(i % 2 ? ra : rb, a);
    s += `<path d="M${p[0]} ${p[1]}L${q[0]} ${q[1]}"/>`;
  }
  return s;
}

const emblem = (inner: string): string =>
  `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true" focusable="false">${inner}</svg>`;

/** An engraved sun with an orbit: the Reading. */
export const SUN_EMBLEM = emblem(
  `${rays(16, 17, 22, 27)}<circle cx="32" cy="32" r="12"/><circle cx="32" cy="32" r="6"/><ellipse cx="32" cy="32" rx="30" ry="9" transform="rotate(-24 32 32)" stroke-width="1" opacity=".7"/><circle cx="55" cy="21" r="2.4" fill="currentColor" stroke="none"/>`,
);

/** An eye in a sunburst: the Guide. */
export const EYE_EMBLEM = emblem(
  `${rays(20, 19, 24, 28)}<path d="M12 32Q32 15 52 32Q32 49 12 32Z"/><circle cx="32" cy="32" r="7.5"/><circle cx="32" cy="32" r="3" fill="currentColor"/><circle cx="34.5" cy="29.5" r="1" fill="#03040b" stroke="none"/>`,
);

// ---- the tarot cards --------------------------------------------------------------------------

export type CardKey = "moon" | "star" | "wheel";

function art(k: CardKey): string {
  const g = `url(#rgcg${k})`;
  let s = "";
  if (k === "moon") {
    s += `<circle cx="84" cy="108" r="46" fill="rgba(242,197,92,.1)"/>${dots([[44, 76], [120, 72], [56, 136], [124, 128], [100, 64, 1.2], [70, 66, 1.2]], 1.4, 0.8)}`;
    s += `<circle cx="80" cy="108" r="30" fill="${g}" mask="url(#rgmm${k})"/>`;
    [52, 68, 84, 100, 116].forEach((x, j) => {
      s += `<circle cx="${x}" cy="168" r="5" fill="none" stroke="${GOLD}" stroke-width=".9"/>`;
      if (j === 1) s += `<path d="M${x} 163A5 5 0 0 0 ${x} 173Z" fill="${GOLD}"/>`;
      if (j === 2) s += `<circle cx="${x}" cy="168" r="5" fill="${GOLD}"/>`;
      if (j === 3) s += `<path d="M${x} 163A5 5 0 0 1 ${x} 173Z" fill="${GOLD}"/>`;
    });
    s += `<g fill="none" stroke="${GOLD}" stroke-width=".9"><path d="M28 192q14 -8 28 0t28 0t28 0t28 0" opacity=".9"/><path d="M28 202q14 -8 28 0t28 0t28 0t28 0" opacity=".6"/><path d="M28 212q14 -8 28 0t28 0t28 0t28 0" opacity=".35"/></g>`;
  }
  if (k === "star") {
    let d = "";
    for (let i = 0; i < 16; i++) {
      const a = ((i * 22.5 - 90) * Math.PI) / 180;
      const r = i % 2 ? 8 : i % 4 === 0 ? 46 : 26;
      d += `${i ? "L" : "M"}${f1(84 + r * Math.cos(a))} ${f1(122 + r * Math.sin(a))}`;
    }
    s += `<circle cx="84" cy="122" r="50" fill="rgba(242,197,92,.1)"/><path d="${d}Z" fill="${g}"/>`;
    const left = [[40, 72], [58, 92], [46, 118], [38, 150], [62, 172]];
    const right = [[128, 66], [112, 88], [126, 112], [116, 148], [132, 176]];
    for (const c of [left, right]) s += polyline(c, "rgba(246,231,189,.5)", ".8") + dots(c as unknown as Dot[], 1.8, 0.95);
    s += dots([[84, 70, 1.2], [84, 176, 1.2], [100, 196, 1.2], [66, 200, 1.2]], 1.2, 0.7);
  }
  if (k === "wheel") {
    s += `<circle cx="84" cy="128" r="52" fill="rgba(242,197,92,.09)"/><g fill="none" stroke="${GOLD}"><circle cx="84" cy="128" r="46" stroke-width="1.1"/><circle cx="84" cy="128" r="36" stroke-width=".7"/><circle cx="84" cy="128" r="14" stroke-width=".9"/></g><g stroke="${GOLD}" stroke-width=".8">`;
    for (let i = 0; i < 36; i++) {
      const a = (i * 10 * Math.PI) / 180;
      const r = i % 3 === 0 ? 46 : 42;
      s += `<path d="M${f1(84 + 36 * Math.cos(a))} ${f1(128 + 36 * Math.sin(a))}L${f1(84 + r * Math.cos(a))} ${f1(128 + r * Math.sin(a))}"/>`;
    }
    s += "</g>";
    for (let i = 0; i < 12; i++) {
      const a = ((i * 30 + 15) * Math.PI) / 180;
      s += `<circle cx="${f1(84 + 25 * Math.cos(a))}" cy="${f1(128 + 25 * Math.sin(a))}" r="1.5" fill="${CREAM}" opacity=".8"/>`;
    }
    s += `<path d="${star4(84, 128, 9)}" fill="${g}"/>${dots([[54, 92, 3], [118, 160, 3], [96, 92, 2.4]], 2.4, 1)}${dots([[40, 70], [128, 76], [44, 186], [126, 192]], 1.3, 0.7)}`;
  }
  return s;
}

/** One card: a dark arched window with its drawing, a numeral above and a name below. */
export function card(k: CardKey, title: string, numeral: string): string {
  const g = `url(#rgcg${k})`;
  const arch = "M28 214V110A56 56 0 0 1 140 110V214Z";
  let s = `<svg viewBox="0 0 168 268" aria-hidden="true" focusable="false"><defs><linearGradient id="rgcb${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1a38"/><stop offset="1" stop-color="#050a1c"/></linearGradient><linearGradient id="rgcg${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e2a2"/><stop offset=".5" stop-color="${GOLD}"/><stop offset="1" stop-color="#8a6a30"/></linearGradient><clipPath id="rgcp${k}"><path d="${arch}"/></clipPath><mask id="rgmm${k}"><rect width="168" height="268" fill="#fff"/><circle cx="96" cy="100" r="26" fill="#000"/></mask></defs>`;
  s += `<rect x="1" y="1" width="166" height="266" rx="12" fill="url(#rgcb${k})" stroke="${g}" stroke-width="2"/><rect x="9" y="9" width="150" height="250" rx="7" fill="none" stroke="rgba(216,180,106,.5)"/>`;
  for (const [x, y] of [[17, 17], [151, 17], [17, 251], [151, 251]]) s += `<path d="${star4(x, y, 5)}" fill="${GOLD}"/>`;
  s += `<text x="84" y="32" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="9" letter-spacing="3" fill="${GOLD}">${numeral}</text>`;
  s += `<path d="${arch}" fill="#081027"/><g clip-path="url(#rgcp${k})">${art(k)}</g><path d="${arch}" fill="none" stroke="${g}" stroke-width="1"/>`;
  s += `<path d="M44 228H124" stroke="${GOLD}" stroke-width=".7" opacity=".5"/><text x="84" y="247" text-anchor="middle" font-family="Instrument Serif,serif" font-size="16" letter-spacing="3" fill="#ecd9a3">${title}</text></svg>`;
  return s;
}

/** The three cards of the fan: name, numeral, tilt in degrees, and where each sits. */
export const CARDS = [
  { key: "moon", title: "THE MOON", numeral: "XVIII", tilt: -14, left: 70, top: 74 },
  { key: "star", title: "THE STAR", numeral: "XVII", tilt: 0, left: 196, top: 34 },
  { key: "wheel", title: "THE WHEEL", numeral: "X", tilt: 14, left: 322, top: 82 },
] as const satisfies readonly { key: CardKey; title: string; numeral: string; tilt: number; left: number; top: number }[];

const CRESCENT = `<svg class="rg-crs" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><linearGradient id="rgcrg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e2a2"/><stop offset=".6" stop-color="${GOLD}"/><stop offset="1" stop-color="#8a6a30"/></linearGradient><mask id="rgcrm"><rect width="120" height="120" fill="#fff"/><circle cx="76" cy="46" r="42" fill="#000"/></mask></defs><g mask="url(#rgcrm)"><circle cx="52" cy="62" r="46" fill="url(#rgcrg)"/><g fill="none" stroke="rgba(90,62,22,.55)" stroke-width="1"><circle cx="24" cy="48" r="7"/><circle cx="34" cy="86" r="5"/><circle cx="52" cy="104" r="8"/><circle cx="18" cy="70" r="3"/></g></g></svg>`;

const ORBIT = `<svg class="rg-orbt" viewBox="0 0 500 280" aria-hidden="true" focusable="false"><g fill="none" stroke="rgba(216,180,106,.38)" stroke-width="1"><g transform="rotate(-12 250 140)"><ellipse cx="250" cy="140" rx="240" ry="82"/><circle cx="490" cy="140" r="3.5" fill="${GOLD}" stroke="none"/></g><g transform="rotate(18 250 140)"><ellipse cx="250" cy="140" rx="205" ry="122" stroke-dasharray="2 7"/><circle cx="45" cy="140" r="2.6" fill="${CREAM}" stroke="none"/></g></g></svg>`;

export const SPARKLE_COUNT = 9;

/** Everything inside the hero's picture: a glow, two orbits, the crescent, the three cards in a
 * fan, and nine sparkles. The sparkles' places come from a seeded source, so they are the same
 * on every visit. */
export function heroArtMarkup(): string {
  let h = `<div class="rg-glow"></div>${ORBIT}${CRESCENT}`;
  CARDS.forEach((c, i) => {
    h += `<div class="rg-tc" style="--r:${c.tilt}deg;left:${c.left}px;top:${c.top}px;animation-delay:${-i * 2.3}s">${card(c.key, c.title, c.numeral)}</div>`;
  });
  const r = rng(11);
  for (let i = 0; i < SPARKLE_COUNT; i++) {
    const size = 8 + Math.round(r() * 8);
    h += `<svg class="rg-spk" style="left:${Math.round(r() * 520)}px;top:${Math.round(r() * 370)}px;width:${size}px;height:${size}px;animation-delay:${(-r() * 4).toFixed(1)}s" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="${star4(6, 6, 6)}" fill="currentColor"/></svg>`;
  }
  return h;
}

/** Three small constellations drawn behind the heading (a 1240 by 560 sky). */
export function constellationsMarkup(): string {
  const groups = [
    [[980, 40], [1040, 70], [1090, 52], [1150, 100], [1120, 150]],
    [[560, 250], [610, 215], [660, 235], [700, 190], [742, 205]],
    [[30, 330], [80, 300], [120, 330], [170, 296]],
  ];
  let s = "";
  for (const c of groups) {
    s += polyline(c, "rgba(246,231,189,.28)", "1");
    s += c.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="2.2" fill="${CREAM}" opacity=".85"/><circle cx="${p[0]}" cy="${p[1]}" r="6" fill="${CREAM}" opacity=".12"/>`).join("");
  }
  return s;
}

// ---- the Guide's frame ------------------------------------------------------------------------

/** One corner of the Guide's frame: a curl with two rules (the other three are mirrors of it). */
export function cornerCurlMarkup(): string {
  let spiral = "";
  for (let t = 0; t < 9.2; t += 0.25) {
    const rr = 2.2 + t * 1.9;
    spiral += `${t ? "L" : "M"}${f1(24 + rr * Math.cos(t + 3.4))} ${f1(24 + rr * Math.sin(t + 3.4))}`;
  }
  return `<svg viewBox="0 0 72 72" fill="none" stroke="#f2c55c" opacity=".7" stroke-width="1.5" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="${spiral}"/><path d="M26 6H66M6 26V66" opacity=".7"/><circle cx="24" cy="24" r="1.6" fill="#ffe9a6" stroke="none"/></svg>`;
}

function starPath(outer: number, inner: number, cx: number, cy: number, rot: number): string {
  let d = "";
  for (let k = 0; k < 16; k++) {
    const a = ((k * 22.5 - 90 + rot) * Math.PI) / 180;
    const r = k % 2 ? inner : k % 4 === 0 ? outer : outer * 0.62;
    d += `${k ? "L" : "M"}${f1(cx + r * Math.cos(a))} ${f1(cy + r * Math.sin(a))}`;
  }
  return `${d}Z`;
}

/** The eight-pointed star that is the Guide's voice, with a soft pulse around it. */
export const GUIDE_STAR = `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><radialGradient id="rgstg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(242,197,92,.5)"/><stop offset="1" stop-color="rgba(242,197,92,0)"/></radialGradient><linearGradient id="rgstf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a6"/><stop offset=".6" stop-color="#f2c55c"/><stop offset="1" stop-color="#b8892c"/></linearGradient></defs><circle class="rg-gl" cx="60" cy="60" r="58" fill="url(#rgstg)"/><path d="${starPath(46, 9, 60, 60, 2)}" fill="none" stroke="#ffe9a6" stroke-width="1" opacity=".5"/><path d="${starPath(44, 9, 60, 60, 0)}" fill="url(#rgstf)" stroke="#5a3f14" stroke-width="1.2" stroke-linejoin="round"/><path d="M60 22V98M22 60H98" stroke="#5a3f14" stroke-width=".7" opacity=".55"/><circle cx="60" cy="60" r="4" fill="#fff6d6"/></svg>`;

/** The hand-inked divider under the Guide's introduction. */
export const INK_DIVIDER = `<svg class="rg-ink" viewBox="0 0 420 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M3 12c6-10 16-6 14 2c-2 6-10 4-8-1"/><path d="M24 12q18-9 36 0${"t36 0".repeat(10)}"/><path d="M417 12c-6-10-16-6-14 2c2 6 10 4 8-1"/></svg>`;
