// The "Your reading and the Guide" section of Home (design/Celestara Reading and Guide.html): a
// choice between a Reading and the AI Guide, one shared set of birth details, one calm form.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { fillBirth, register } from "./helpers";

async function violations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    // the planets on Home's arc can crowd on some days of the real sky; the section is what is tested here
    .exclude(".hm-scene")
    .analyze();
  return results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => n.target.join(" ")).slice(0, 3) }));
}

const readingTab = (page: Page) => page.getByRole("tab", { name: /^Reading/ });
const guideTab = (page: Page) => page.getByRole("tab", { name: /Ask the AI Guide/ });
const form = (page: Page) => page.locator("form.rg-rgrid");
const posts = (page: Page) => {
  const sent: string[] = [];
  page.on("request", (r) => r.method() === "POST" && sent.push(r.url()));
  return sent;
};

test.describe("the section", () => {
  test("opens on the Reading, with the Guide a click away and each panel hidden while it is not chosen", async ({ page }) => {
    await page.goto("/guide");
    await expect(page.getByRole("heading", { level: 2, name: "Your reading and the Guide" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1); // the section is not a second page title
    await expect(readingTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(guideTab(page)).toHaveAttribute("aria-selected", "false");
    await expect(page.locator("#reading")).toBeVisible();
    await expect(page.locator("#ask")).toBeHidden();
    await expect(page.getByRole("button", { name: "Get my reading" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ask", exact: true })).toHaveCount(0);

    await guideTab(page).click();
    await expect(guideTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#ask")).toBeVisible();
    await expect(page.locator("#reading")).toBeHidden();
    await expect(page.getByRole("button", { name: "Ask", exact: true })).toBeVisible();
  });

  test("the tabs work from the keyboard: arrows move between them and only the chosen one is in the tab order", async ({ page }) => {
    await page.goto("/guide");
    await expect(readingTab(page)).toHaveAttribute("tabindex", "0");
    await expect(guideTab(page)).toHaveAttribute("tabindex", "-1");
    await readingTab(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect(guideTab(page)).toBeFocused();
    await expect(guideTab(page)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowLeft");
    await expect(readingTab(page)).toBeFocused();
    await expect(readingTab(page)).toHaveAttribute("aria-selected", "true");
  });

  test("only the chosen panel's fields can be sent: the other panel is switched off", async ({ page }) => {
    await page.goto("/guide");
    await expect(page.locator("#rg-question")).toBeDisabled();
    await expect(page.locator("#rg-focus")).toBeEnabled();
    await guideTab(page).click();
    await expect(page.locator("#rg-focus")).toBeDisabled();
    await expect(page.locator("#rg-question")).toBeEnabled();
    // the birth details belong to neither panel: they are always on
    await expect(page.getByLabel("Birth date")).toBeEnabled();
  });

  test("#ask and #reading open the matching panel, from the header's link or a pasted address", async ({ page }) => {
    await page.goto("/guide#ask");
    await expect(guideTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#ask")).toBeVisible();
    await page.goto("/guide?q=Hello#ask");
    await expect(page.getByLabel("Your question")).toHaveValue("Hello");
    await expect(guideTab(page)).toHaveAttribute("aria-selected", "true");
    // a question with no hash still opens the Guide, since that is where it belongs
    await page.goto("/guide?q=Hello");
    await expect(guideTab(page)).toHaveAttribute("aria-selected", "true");
    // and moving between the two with the address bar
    await page.goto("/guide#reading");
    await expect(readingTab(page)).toHaveAttribute("aria-selected", "true");
  });

  test("the period's help text follows the choice, and a birth-chart reading has no focus", async ({ page }) => {
    await page.goto("/guide");
    const help = page.locator(".rg-help");
    await expect(help).toHaveText("Reads today’s transits against your natal chart.");
    await page.getByLabel("This week").check();
    await expect(help).toHaveText("Looks ahead at the changes that actually fall in this week.");
    await page.getByLabel("This month").check();
    await expect(help).toContainText("this month");
    await expect(page.locator("#rg-focus")).toBeEnabled();
    await page.getByLabel("Birth chart").check();
    await expect(help).toHaveText("Uses your natal chart alone, with no transits.");
    await expect(page.locator("#rg-focus")).toBeDisabled();
  });
});

test.describe("checking before anything is sent", () => {
  test("a Reading with no birth details says what is missing at each field, focuses the first, and sends nothing", async ({ page }) => {
    await page.goto("/guide");
    const sent = posts(page);
    await page.getByRole("button", { name: "Get my reading" }).click();
    await expect(page.getByText("Add the birth date.")).toBeVisible();
    await expect(page.getByText("Add the birth time, or choose “I don’t know the time”.")).toBeVisible();
    await expect(page.getByText("Add the latitude.")).toBeVisible();
    await expect(page.getByText("Add the longitude.")).toBeVisible();
    await expect(page.getByLabel("Birth date")).toBeFocused();
    await expect(page.getByLabel("Birth date")).toHaveAttribute("aria-invalid", "true");
    expect(sent).toEqual([]);
    await expect(page.locator(".rg-result")).toHaveCount(0);
  });

  test("an error goes as soon as that field is corrected, and an unknown time needs no time", async ({ page }) => {
    await page.goto("/guide");
    await page.getByRole("button", { name: "Get my reading" }).click();
    await page.getByLabel("Birth date").fill("1990-08-15");
    await expect(page.getByText("Add the birth date.")).toHaveCount(0);
    await expect(page.getByLabel("Birth date")).toHaveAttribute("aria-invalid", "false");
    await page.getByLabel("Time confidence").selectOption("UNKNOWN");
    await expect(page.getByText(/Add the birth time/)).toHaveCount(0);
  });

  test("coordinates outside the globe are refused, in words", async ({ page }) => {
    await page.goto("/guide");
    await fillBirth(form(page));
    await page.getByLabel("Latitude").fill("95");
    await page.getByLabel("Longitude").fill("200");
    await page.getByRole("button", { name: "Get my reading" }).click();
    await expect(page.getByText("Latitude is between −90 and 90.")).toBeVisible();
    await expect(page.getByText("Longitude is between −180 and 180.")).toBeVisible();
    await expect(page.getByLabel("Latitude")).toBeFocused();
  });

  test("the Guide wants a question first, a suggestion fills the box without sending, and typing clears the message", async ({ page }) => {
    await page.goto("/guide#ask");
    const sent = posts(page);
    await fillBirth(form(page));
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByText("Type a question first, or choose a suggestion.")).toBeVisible();
    await expect(page.getByLabel("Your question")).toBeFocused();
    await page.getByRole("button", { name: /What is Saturn doing in my chart right now/ }).click();
    await expect(page.getByLabel("Your question")).toHaveValue("What is Saturn doing in my chart right now?");
    await expect(page.getByLabel("Your question")).toBeFocused();
    await expect(page.getByText("Type a question first")).toHaveCount(0);
    expect(sent).toEqual([]);

    await page.getByLabel("Your question").fill("");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByText("Type a question first, or choose a suggestion.")).toBeVisible();
    await page.getByLabel("Your question").fill("x");
    await expect(page.getByText("Type a question first")).toHaveCount(0);
  });
});

test.describe("asking", () => {
  test("a Reading is given, and the birth details stay for the next one", async ({ page }) => {
    await page.goto("/guide");
    await fillBirth(form(page));
    await page.getByRole("radio", { name: "Today" }).check();
    await page.getByRole("button", { name: "Get my reading" }).click();
    const result = page.locator("#reading .rg-result");
    await expect(result).toContainText("Fake guide:");
    await expect(result).toContainText(/Today.*as of .* UTC/);
    await expect(page.getByLabel("Birth date")).toHaveValue("1990-08-15");
    await expect(page.getByLabel("Latitude")).toHaveValue("18.9756");

    await page.getByLabel("Birth chart").check();
    await page.getByRole("button", { name: "Get my reading" }).click();
    await expect(page.locator("#reading .rg-result")).toContainText("from your natal chart");
  });

  test("a Guide answer empties the question and keeps the birth details; a failed one keeps the question", async ({ page }) => {
    await page.goto("/guide#ask");
    await fillBirth(form(page));
    await page.getByLabel("Your question").fill("What does my Moon say?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByRole("status").getByText(/Fake guide:/)).toBeVisible();
    await expect(page.getByLabel("Your question")).toHaveValue("");
    await expect(page.getByLabel("Birth date")).toHaveValue("1990-08-15");

    await page.getByLabel("Your question").fill("[[AUTH]] What does my Moon say?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: /isn't answering right now/ })).toBeVisible();
    await expect(page.getByLabel("Your question")).toHaveValue("[[AUTH]] What does my Moon say?");
    await expect(page.getByLabel("Birth date")).toHaveValue("1990-08-15");
  });

  test("a declined question shows the standard response, not an error", async ({ page }) => {
    await page.goto("/guide#ask");
    await fillBirth(form(page));
    await page.getByLabel("Your question").fill("[[REFUSE]] What does my Moon say?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByText(/not able to answer that one/i)).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: /isn't answering/ })).toHaveCount(0);
  });

  test("the zodiac and the explanation level are sent with the question", async ({ page }) => {
    await page.goto("/guide#ask");
    await fillBirth(form(page));
    await page.getByLabel("Western (Tropical)").check();
    await page.locator("#rg-depth-g").selectOption("technical");
    await page.getByLabel("Your question").fill("What does my Sun say?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByRole("status").getByText(/Fake guide:/)).toBeVisible();
    await expect(page.getByRole("status")).toContainText("western");
  });

  test("a signed-in answer is saved, and the next question continues it until you start a new one", async ({ page }) => {
    await register(page);
    await page.goto("/guide#ask");
    await fillBirth(form(page));
    await page.getByLabel("Your question").fill("What does my Moon say?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByRole("status").getByText(/Fake guide:/)).toBeVisible();
    await expect(page.getByText("Continuing your saved conversation")).toBeVisible();
    await page.getByRole("button", { name: "Start a new one" }).click();
    await expect(page.getByText("Continuing your saved conversation")).toHaveCount(0);
  });
});

test.describe("the birth details", () => {
  test("are shared: typed once beside the form, and the same for the Reading and the Guide", async ({ page }) => {
    await page.goto("/guide");
    await fillBirth(form(page));
    await guideTab(page).click();
    await expect(page.getByLabel("Birth date")).toHaveValue("1990-08-15");
    await expect(page.getByLabel("Longitude")).toHaveValue("72.8258");
    await expect(page.getByLabel("Birth date")).toHaveCount(1); // one set, not one per panel
  });

  test("come from the saved profile, can be cleared, and brought back", async ({ page }) => {
    await register(page);
    await page.goto("/guide");
    await expect(page.locator(".rg").getByRole("link", { name: "Save a birth profile" })).toBeVisible();
    await page.goto("/profile");
    const profile = page.locator("#birth form");
    await fillBirth(profile);
    await profile.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();

    await page.goto("/guide");
    await expect(page.getByText("Filled from your saved profile")).toBeVisible();
    await expect(page.getByLabel("Birth date")).toHaveValue("1990-08-15");
    await expect(page.getByLabel("Timezone")).toHaveValue("Asia/Kolkata");
    await expect(page.locator(".rg").getByRole("link", { name: "Save a birth profile" })).toHaveCount(0);

    await page.getByRole("button", { name: "Clear" }).click();
    await expect(page.getByLabel("Birth date")).toHaveValue("");
    await expect(page.getByLabel("Latitude")).toHaveValue("");
    await expect(page.getByRole("button", { name: "Use saved profile" })).toBeVisible();
    await expect(page.getByText("Filled from your saved profile")).toHaveCount(0);

    await page.getByRole("button", { name: "Use saved profile" }).click();
    await expect(page.getByLabel("Birth date")).toHaveValue("1990-08-15");
    await expect(page.getByText("Filled from your saved profile")).toBeVisible();
  });

  test("a signed-out visitor sees empty fields and no talk of a profile", async ({ page }) => {
    await page.goto("/guide");
    await expect(page.getByLabel("Birth date")).toHaveValue("");
    await expect(page.getByText("Filled from your saved profile")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Use saved profile" })).toHaveCount(0);
    await expect(page.locator(".rg").getByRole("link", { name: "Save a birth profile" })).toHaveCount(0);
  });
});

test.describe("looks", () => {
  test("the three cards, the nebula and the emblems are drawn, and all of it is hidden from assistive technology", async ({ page }) => {
    await page.goto("/guide");
    await expect(page.locator(".rg-tc")).toHaveCount(3);
    await expect(page.locator(".rg-spk")).toHaveCount(9);
    for (const sel of [".rg-heroart", ".rg-cons", ".rg-neb", ".rg-phases", ".rg-arch svg"]) {
      const hidden = await page.locator(sel).first().evaluate((el) => !!el.closest("[aria-hidden=true]") || el.getAttribute("aria-hidden") === "true");
      expect(hidden, sel).toBe(true);
    }
    // the nebula is a canvas painted once: some pixels are not clear
    await expect
      .poll(() =>
        page.locator(".rg-neb canvas").evaluate((c: HTMLCanvasElement) => {
          const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
          let lit = 0;
          for (let i = 3; i < d.length; i += 4) if (d[i] > 0) lit++;
          return lit;
        }),
      )
      .toBeGreaterThan(1000);
  });

  test("with reduced motion the cards and sparkles stand still", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/guide");
    for (const sel of [".rg-tc", ".rg-spk", ".rg-orbt"]) {
      expect(await page.locator(sel).first().evaluate((el) => getComputedStyle(el).animationName), sel).toBe("none");
    }
    await context.close();
  });

  test("the cards are alive by default", async ({ page }) => {
    await page.goto("/guide");
    expect(await page.locator(".rg-tc").first().evaluate((el) => getComputedStyle(el).animationName)).not.toBe("none");
  });
});

for (const size of [
  { name: "desktop", width: 1280, height: 900 },
  { name: "phone", width: 390, height: 844 },
]) {
  test.describe(`on ${size.name}`, () => {
    for (const mode of ["reading", "guide"] as const) {
      test(`the ${mode} panel is accessible, and the page stays within the screen`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto(mode === "guide" ? "/guide#ask" : "/guide");
        await page.locator("#rg-title").scrollIntoViewIfNeeded();
        await page.getByRole("button", { name: mode === "guide" ? "Ask" : "Get my reading", exact: true }).click(); // shows the error states too
        await page.waitForTimeout(900);
        expect(await violations(page)).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      });
    }

    test("the tabs and buttons are big enough to press", async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto("/guide");
      for (const loc of [readingTab(page), guideTab(page), page.getByRole("button", { name: "Get my reading" })]) {
        const box = (await loc.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
    });
  });
}
