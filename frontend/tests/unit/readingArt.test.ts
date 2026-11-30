import { describe, expect, it } from "vitest";

import {
  CARDS,
  EYE_EMBLEM,
  GUIDE_STAR,
  INK_DIVIDER,
  SPARKLE_COUNT,
  SUN_EMBLEM,
  card,
  constellationsMarkup,
  cornerCurlMarkup,
  heroArtMarkup,
  star4,
} from "@/lib/readingArt";

const ids = (svg: string) => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
const refs = (svg: string) => [...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);

describe("the section's drawings", () => {
  it("draws a four-pointed star of eight points round its centre", () => {
    const d = star4(10, 10, 5);
    expect(d.startsWith("M10 5L")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    expect(d.split("L")).toHaveLength(8);
  });

  it("is the same every time, so a visit never looks different from the last", () => {
    expect(heroArtMarkup()).toBe(heroArtMarkup());
    expect(constellationsMarkup()).toBe(constellationsMarkup());
  });

  it("puts three named cards, nine sparkles, a crescent and two orbits in the hero", () => {
    const hero = heroArtMarkup();
    expect(hero.match(/class="rg-tc"/g)).toHaveLength(3);
    expect(hero.match(/class="rg-spk"/g)).toHaveLength(SPARKLE_COUNT);
    expect(hero).toContain("rg-crs");
    expect(hero).toContain("rg-orbt");
    for (const c of CARDS) expect(hero).toContain(`>${c.title}</text>`);
  });

  it("gives each card its own gradient, clip and mask, so no two cards share (or fight over) an id", () => {
    const all = CARDS.flatMap((c) => ids(card(c.key, c.title, c.numeral)));
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(CARDS.length * 4);
  });

  it("only refers to gradients and masks that its own drawing defines", () => {
    for (const piece of [heroArtMarkup(), GUIDE_STAR, cornerCurlMarkup(), SUN_EMBLEM, EYE_EMBLEM, INK_DIVIDER]) {
      const defined = new Set(ids(piece));
      for (const ref of refs(piece)) expect(defined.has(ref), `${ref} is defined`).toBe(true);
    }
    // a mask is referenced as mask="url(#..)": covered by the same pattern
    expect(refs(card("moon", "THE MOON", "XVIII"))).toContain("rgmmmoon");
  });

  it("keeps every id unique across the whole section", () => {
    const all = [heroArtMarkup(), GUIDE_STAR].flatMap(ids);
    expect(new Set(all).size).toBe(all.length);
  });

  it("is hidden from assistive technology: every drawing is decoration", () => {
    for (const svg of [SUN_EMBLEM, EYE_EMBLEM, GUIDE_STAR, INK_DIVIDER, cornerCurlMarkup(), ...CARDS.map((c) => card(c.key, c.title, c.numeral))]) {
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).toContain('focusable="false"');
    }
  });

  it("draws three constellations and no stray numbers", () => {
    const c = constellationsMarkup();
    expect(c.match(/<polyline/g)).toHaveLength(3);
    expect(c).not.toMatch(/NaN|undefined/);
    for (const svg of [heroArtMarkup(), GUIDE_STAR, cornerCurlMarkup(), INK_DIVIDER]) expect(svg).not.toMatch(/NaN|undefined/);
  });
});
