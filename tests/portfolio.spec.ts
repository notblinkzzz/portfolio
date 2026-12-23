import { devices, expect, test, type Page } from "@playwright/test";

const routes = ["/", "/about", "/projects", "/projects/tourly-yours", "/credentials", "/contact"];

for (const route of routes) {
  test(`${route} renders without horizontal overflow`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("main h1")).toBeVisible();
    const dimensions = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
  });
}

test("dark is the default and an explicit theme choice persists", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("dark keeps its grain overlay; light paints a fine grain under the content", async ({ page }) => {
  await page.goto("/");
  const grain = () =>
    page.evaluate(() => {
      const frame = document.querySelector(".site-frame")!;
      const overlay = getComputedStyle(frame, "::after");
      return {
        overlayOn: overlay.content !== "none" && overlay.backgroundImage.includes("url("),
        frame: getComputedStyle(frame).backgroundImage,
      };
    });
  const dark = await grain();
  expect(dark.overlayOn).toBe(true);
  expect(dark.frame).not.toContain("url(");
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const light = await grain();
  expect(light.overlayOn).toBe(false);
  expect(light.frame).toContain("url(");
});

test("media frames are flat in both themes: hairline, near-square corners, no drop shadow", async ({ page }) => {
  for (const theme of ["dark", "light"] as const) {
    await page.addInitScript((value) => localStorage.setItem("johanne-portfolio-theme", value), theme);
    await page.goto("/projects/tourly-yours");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const frame = page.locator(".case-film-frame");
    await expect(frame).toHaveCSS("box-shadow", "none");
    await expect(frame).toHaveCSS("border-radius", "2px");
  }
});

test("mobile menu exposes navigation and closes after routing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const menuButton = page.locator("button[aria-controls='menu-overlay']");
  await expect(menuButton).toHaveAccessibleName("Menu");
  await menuButton.click();
  await expect(menuButton).toHaveAttribute("aria-expanded", "true");
  await expect(menuButton).toHaveAccessibleName("Close");
  await expect(page.locator("#site-navigation a").first()).toBeFocused();
  await page.locator("#site-navigation a[href='/about']").click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.locator("button[aria-controls='menu-overlay']")).toHaveAttribute("aria-expanded", "false");
});

test("menu words share one size and fit without horizontal scroll", async ({ page }) => {
  const viewport = page.viewportSize();
  for (const width of [320, 768, viewport?.width ?? 1440]) {
    await page.setViewportSize({ width, height: 852 });
    await page.goto("/about");
    await page.locator("button[aria-controls='menu-overlay']").click();
    await expect(page.locator("#site-navigation a").first()).toBeFocused();
    const words = await page.locator(".site-navigation a strong").evaluateAll((elements) =>
      elements.map((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return {
          text: range.getBoundingClientRect().width,
          box: element.getBoundingClientRect().width,
          size: getComputedStyle(element).fontSize,
        };
      }),
    );
    expect(words).toHaveLength(5);
    expect(new Set(words.map((word) => word.size)).size, `one size at ${width}px`).toBe(1);
    for (const word of words) expect(word.text, `word fits at ${width}px`).toBeLessThanOrEqual(word.box + 1);
    const overflow = await page.locator(".menu-overlay").evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow, `no sideways scroll at ${width}px`).toBe(0);
  }
});

test("mobile footer meta row has a round back-to-top button", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("meta[name='format-detection']")).toHaveAttribute("content", /address=no/);
  const top = page.getByRole("link", { name: "Back to top" });
  await top.scrollIntoViewIfNeeded();
  const button = await top.boundingBox();
  const meta = await page.locator(".footer-meta p").boundingBox();
  expect(button && meta).toBeTruthy();
  if (!button || !meta) return;
  expect(button.width).toBeGreaterThanOrEqual(44);
  expect(button.height).toBeGreaterThanOrEqual(44);
  const centre = button.y + button.height / 2;
  expect(centre).toBeGreaterThan(meta.y);
  expect(centre).toBeLessThan(meta.y + meta.height);
  expect(button.x).toBeGreaterThan(meta.x + meta.width);

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator(".footer-top-text")).toHaveCSS("position", "static");
});

test("the menu is five unnumbered words, with no Esc hint", async ({ page, isMobile }) => {
  await page.goto("/");
  await page.locator("button[aria-controls='menu-overlay']").click();
  await expect(page.locator("#site-navigation a").first()).toBeFocused();
  await expect(page.locator(".menu-hint")).toHaveCount(0);
  await expect(page.locator("#site-navigation a")).toHaveText(["Home", "About", "Projects", "Credentials", "Contact"]);
  if (isMobile) {
    // Based in / Currently stays anchored to the bottom of the menu.
    const context = await page.locator(".menu-context").boundingBox();
    const overlay = await page.locator(".menu-overlay").boundingBox();
    expect(context && overlay).toBeTruthy();
    expect(overlay!.y + overlay!.height - (context!.y + context!.height)).toBeLessThan(60);
  }
});

test("menu traps focus and restores it after Escape", async ({ page }) => {
  await page.goto("/");
  const menuButton = page.locator("button[aria-controls='menu-overlay']");
  await menuButton.click();
  const links = page.locator("#site-navigation a");
  await expect(links.first()).toBeFocused();
  await expect(links.first()).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Shift+Tab");
  await expect(menuButton).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(links.last()).toBeFocused();
  for (const label of await page.locator(".menu-context .micro-label").all()) {
    await expect(label).toHaveCSS("filter", "none");
    await expect(label).toHaveCSS("text-shadow", "none");
  }
  await page.keyboard.press("Escape");
  await expect(menuButton).toBeFocused();
  await expect(menuButton).toHaveCSS("outline-style", "none");
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");
});

test("full-bleed split hero and hidden scrollbar remain usable", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".hero-intro .availability")).toHaveCount(0);
  const shell = page.locator(".site-frame");
  await expect(shell).toHaveCSS("margin", "0px");
  await expect(shell).toHaveCSS("border-radius", "0px");
  await expect(page.locator("html")).toHaveCSS("scrollbar-width", "none");

  const nameLayout = await page.locator(".hero-name span").evaluateAll((lines) => ({
    width: document.documentElement.clientWidth,
    portrait: (() => {
      const rect = document.querySelector(".portrait-frame")?.getBoundingClientRect();
      return rect ? { left: rect.left, right: rect.right, top: rect.top } : null;
    })(),
    rects: lines.map((line) => {
      const rect = line.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    }),
  }));
  expect(nameLayout.rects).toHaveLength(3);
  nameLayout.rects.forEach((rect) => {
    expect(rect.left).toBeGreaterThanOrEqual(0);
    expect(rect.right).toBeLessThanOrEqual(nameLayout.width + 1);
  });
  expect(nameLayout.rects[1].top).toBeGreaterThan(nameLayout.rects[0].top);
  expect(nameLayout.rects[2].top).toBeGreaterThan(nameLayout.rects[1].top);
  expect(nameLayout.portrait).not.toBeNull();
  if (nameLayout.portrait) {
    const portraitRightGutter = nameLayout.width - nameLayout.portrait.right;
    expect(Math.abs(portraitRightGutter - nameLayout.rects[0].left)).toBeLessThanOrEqual(2);
  }
  if (nameLayout.portrait && nameLayout.width > 900) {
    expect(nameLayout.portrait.left).toBeLessThan(nameLayout.width * 0.52);
    expect(nameLayout.portrait.left).toBeGreaterThan(nameLayout.width * 0.32);
    expect(nameLayout.portrait.right).toBeGreaterThan(nameLayout.width * 0.88);
  } else if (nameLayout.portrait) {
    expect(nameLayout.rects[2].bottom).toBeLessThan(nameLayout.portrait.top);
  }

  const cueLink = page.getByRole("link", { name: /Scroll to explore/ });
  const cue = page.locator(".scroll-cue");
  await expect(cueLink).toBeVisible();
  await page.waitForTimeout(50);
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, 80);
    window.dispatchEvent(new Event("scroll"));
  });
  await expect(cue).toHaveAttribute("data-hidden", "true");
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    window.dispatchEvent(new Event("scroll"));
  });
  await expect(cue).toHaveAttribute("data-hidden", "false");
  await cueLink.click();
  await expect(page).toHaveURL(/#featured-work$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test("sticky header is opaque and below-fold text reveals again on every pass", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; });
  await expect(page.locator("html")).toHaveAttribute("data-reveal-ready", "true");
  const heading = page.locator("#featured-title");
  const words = heading.locator(".reveal-lw");
  await expect(words.first()).toHaveCSS("opacity", "0");
  await heading.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(words.last()).toHaveAttribute("data-line", "in");
  await expect(words.last()).toHaveCSS("opacity", "1");
  await expect(page.locator(".site-header")).toHaveCSS("background-color", "rgb(8, 8, 8)");

  // Scrolled fully off screen, it resets; scrolled back, it reveals again.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(words.first()).toHaveAttribute("data-line", "out");
  await expect(words.first()).toHaveCSS("opacity", "0");
  await heading.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(words.first()).toHaveAttribute("data-line", "in");
  await expect(words.first()).toHaveCSS("opacity", "1");
});

test("reduced motion replays reveals as opacity-only fades", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; });
  await expect(page.locator("html")).toHaveAttribute("data-reveal-motion", "reduced");
  const summary = page.locator("#featured-work .feature-summary");
  const word = summary.locator(".reveal-lw").first();
  await expect(word).toHaveAttribute("data-line", "out");
  await expect(word).toHaveCSS("translate", "none");
  await summary.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(word).toHaveAttribute("data-line", "in");
  await expect(word).toHaveCSS("opacity", "1");
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(word).toHaveAttribute("data-line", "out");
});

test("body text reveals line by line as each line is reached, and replays", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; });
  await expect(page.locator("html")).toHaveAttribute("data-reveal-ready", "true");
  const summary = page.locator("#featured-work .feature-summary");
  // Split into words without changing the text that is copied or read aloud.
  await expect(summary).toHaveText(/^A community-driven web and mobile tourism platform for CALABARZON\. Travelers/);
  const lineStates = () =>
    summary.evaluate((element) => {
      const states = new Map<number, string | null>();
      element.querySelectorAll(".reveal-lw").forEach((word) => {
        states.set((word as HTMLElement).offsetTop, word.getAttribute("data-line"));
      });
      return Array.from(states.values());
    });
  expect((await lineStates()).length).toBeGreaterThan(1);

  // Only the first line has crossed the enter line (bottom 12% of the viewport).
  await summary.evaluate((element) => {
    const top = element.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top - window.innerHeight * 0.88 + 8);
  });
  await expect.poll(lineStates).toEqual(expect.arrayContaining(["in", "out"]));
  const partial = await lineStates();
  expect(partial[0]).toBe("in");
  expect(partial[partial.length - 1]).toBe("out");

  await summary.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect.poll(async () => new Set(await lineStates())).toEqual(new Set(["in"]));
  await expect(summary.locator(".reveal-lw").last()).toHaveCSS("opacity", "1");

  // Left through the top: hidden, and it comes back from above.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const first = summary.locator(".reveal-lw").first();
  await expect(first).toHaveAttribute("data-line", "out");
  await expect(first).toHaveAttribute("data-line-from", "above");
  await summary.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(first).toHaveAttribute("data-line", "in");
});

test("line reveals leave client islands, headlines, and links intact", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-reveal-ready", "true");
  await expect(page.locator("button .reveal-lw, .project-preview .reveal-lw, .tech-stack .reveal-lw")).toHaveCount(0);
  await expect(page.locator(".site-footer").getByRole("link", { name: "LinkedIn" })).toBeVisible();
  await page.goto("/credentials");
  const code = page.locator(".cert-code").first();
  await expect(code.locator(".reveal-lw").first()).toHaveCSS("text-decoration-line", "underline");
  await page.goto("/contact");
  await expect(page.locator(".contact-form-wrap .reveal-lw")).toHaveCount(0);
});

test("icons, the email and underlines reveal with their line", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-reveal-ready", "true");
  const contactIcon = page.locator(".text-link", { hasText: "Contact me" }).locator("svg.icon");
  await expect(contactIcon).toHaveClass(/reveal-unit/);
  await expect(contactIcon).toHaveAttribute("data-line", "in");
  // The closing shimmer wall is left out of the line reveal (its lit copy must match the grey rows).
  await expect(page.locator(".shimmer-wall .reveal-lw")).toHaveCount(0);

  await page.goto("/about");
  await expect(page.locator("html")).toHaveAttribute("data-reveal-ready", "true");
  const download = page.locator(".cv-strip .cv-actions .text-link");
  const downloadIcon = download.locator("svg.icon");
  const arrow = page.locator(".cv-strip .cv-trigger-arrow");
  const wave = page.locator(".cv-strip .cv-trigger-line");
  const footerEmail = page.locator(".site-footer [data-line-unit]").first();
  await expect(downloadIcon).toHaveAttribute("data-line", "out");
  await expect(download).toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)");
  // The curtain-reveal footer is kept out of the line reveal (it's uncovered in place instead).
  await expect(footerEmail).not.toHaveAttribute("data-line", /.*/);
  await page.locator(".cv-strip").evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(downloadIcon).toHaveAttribute("data-line", "in");
  await expect(arrow).toHaveAttribute("data-line", "in");
  await expect(wave).toHaveAttribute("data-line", "in");
  await expect
    .poll(() => download.evaluate((element) => getComputedStyle(element).borderBottomColor))
    .not.toBe("rgba(0, 0, 0, 0)");

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(footerEmail).toBeVisible();
  await expect(page.locator(".site-footer .footer-top")).toBeVisible();
});

test("the Contact email fades in after its label when navigating there", async ({ page, isMobile }) => {
  test.skip(isMobile, "Uses the menu; one viewport is enough.");
  await page.goto("/about");
  await expect(page.locator("html")).toHaveAttribute("data-reveal-ready", "true");
  await page.evaluate(() => {
    const seen: number[] = [];
    (window as unknown as { __emailOpacity: number[] }).__emailOpacity = seen;
    const tick = () => {
      const email = document.querySelector(".contact-email-copy");
      if (email) seen.push(Number(getComputedStyle(email).opacity));
      if (seen.length < 40) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.locator(".menu-toggle").click();
  await page.locator('.menu-overlay a[href="/contact"]').click();
  const email = page.locator(".contact-email-copy");
  await expect(email).toHaveAttribute("data-line", "in");
  await expect(email).toHaveCSS("opacity", "1");
  const seen = await page.evaluate(() => (window as unknown as { __emailOpacity: number[] }).__emailOpacity);
  expect(Math.min(...seen)).toBeLessThan(0.1);
});

for (const width of [390, 1440]) {
  test(`header controls: round theme button first, comfortable tap targets at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/about");
    const classes = await page.locator(".header-actions > *").evaluateAll((els) => els.map((el) => el.className));
    expect(classes).toEqual(["theme-toggle", "menu-toggle"]);
    const theme = page.getByRole("button", { name: "Toggle color theme" });
    await expect(theme).toHaveText("");
    await expect(theme).toHaveCSS("border-top-width", "0px");
    const boxes = await page.locator(".header-actions > *").evaluateAll((els) =>
      els.map((el) => {
        const { x, width, height } = el.getBoundingClientRect();
        return { x, width, height };
      }),
    );
    expect(Math.round(boxes[0].width)).toBe(40);
    expect(Math.round(boxes[0].height)).toBe(40);
    // The slimmer bar (42px, user request 2026-12-15) sets Menu's tap height.
    for (const box of boxes.slice(1)) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(40);
    }
    for (let i = 1; i < boxes.length; i += 1) {
      expect(boxes[i].x - (boxes[i - 1].x + boxes[i - 1].width)).toBeGreaterThanOrEqual(8);
    }
    expect(boxes[1].x + boxes[1].width).toBeLessThanOrEqual(width);
  });
}

test("buttons answer hover with the fill and the arrow, never a lift", async ({ page, isMobile }) => {
  test.skip(isMobile, "Hover styles apply to fine pointers only.");
  await page.goto("/");
  const button = page.locator(".hero-intro .button");
  await expect(button).toBeVisible();
  await button.hover();
  await expect(button).toHaveCSS("transform", "none");
  await expect(button).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(button.locator(".icon")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 2, -2)");
});

test("header page name is absent on Home and on pages outside the menu", async ({ page }) => {
  await page.goto("/about");
  await expect(page.locator(".header-marker span")).toHaveText("About");
  await page.goto("/");
  await expect(page.locator(".header-marker")).toHaveText("");
  await page.goto("/no-such-page");
  await expect(page.locator(".header-marker")).toHaveText("");
});

test("a certificate row opens its certificate anywhere but the code, which still goes to Certiport", async ({ page }) => {
  await page.goto("/credentials");
  const row = page.locator(".cert-item").first();
  await expect(row.locator(".cert-view")).not.toContainText("View");
  // A click on the title lands on the row's click layer and opens the certificate.
  await row.locator(".cert-title").scrollIntoViewIfNeeded();
  const t = (await row.locator(".cert-title").boundingBox())!;
  await page.mouse.click(t.x + 10, t.y + t.height / 2);
  const viewer = page.locator("dialog.cert-dialog[open]");
  await expect(viewer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  // The code link sits above the row's click layer.
  const code = row.locator(".cert-code");
  const box = (await code.boundingBox())!;
  const topmost = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest(".cert-code") !== null, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  expect(topmost).toBe(true);
  await expect(code).toHaveAttribute("href", "https://verify.certiport.com");
});

test("header is the Archivo bar (black in dark, #e7e8e4 in light): page name, theme and Menu", async ({ page }) => {
  await page.goto("/about");
  const header = page.locator(".site-header");
  // The page name only: no "/02" template numbering.
  await expect(page.locator(".header-marker")).toHaveText("About");
  // No name in the bar (user decision, 2026-12-15).
  await expect(header.locator(".header-name")).toHaveCount(0);
  await expect(header.getByRole("button", { name: "Menu" })).toBeVisible();
  // Black in dark theme, #e7e8e4 in light (user decision, 2026-12-15).
  for (const [theme, background] of [["dark", "rgb(8, 8, 8)"], ["light", "rgb(231, 232, 228)"]]) {
    await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
    await expect(header).toHaveCSS("background-color", background);
    expect(await header.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Archivo");
  }
});

/** Whether ripple colour is showing: the WebGL water flags it on the frame; the 2D fallback paints it. */
const wavePixels = (page: Page) =>
  page.locator(".portrait-frame").evaluate((frame) => {
    if ((frame as HTMLElement).dataset.colour === "on") return 1;
    const canvas = frame.querySelector(".portrait-wave")!;
    const element = canvas as HTMLCanvasElement;
    const data = element.getContext("2d")?.getImageData(0, 0, element.width, element.height).data;
    if (!data) return 0;
    let painted = 0;
    for (let i = 3; i < data.length; i += 16) if (data[i] > 0) painted++;
    return painted;
  });

/** On first view a ripple drops at the centre-right of the portrait; wait for it to finish. */
const waitForIntroRipple = async (page: Page) => {
  const frame = page.locator(".portrait-frame");
  await frame.scrollIntoViewIfNeeded();
  const ripple = frame.locator(".portrait-ripple");
  await expect(ripple).toHaveCount(1, { timeout: 5000 });
  await expect(ripple).toHaveCount(0, { timeout: 6000 });
};

/** The removed hover flashlight left no colour circle: the colour layer itself is never shown directly. */
const colourLayerHidden = (page: Page) =>
  page.locator(".portrait-colour").evaluate((element) => getComputedStyle(element).visibility === "hidden");

test("portrait: the web-sized photo is drawn whole, with the person centred", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".portrait-frame")).toHaveAttribute("data-painted", /.+/);
  // The browser picks a size for the screen; the original is 4000px wide and 1.4 MB.
  const photo = await page.locator(".portrait-frame img").evaluate((image: HTMLImageElement) => image.currentSrc);
  expect(photo).toContain("/_next/image");
  // Brightness (0-255) at points of the painted photo: the black shirt in the middle, the light wall beside it.
  // Cropped by the wrong pixel size, the person is enlarged and pushed off to the right.
  const brightness = await page.locator(".portrait-colour").evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    const context = canvas.getContext("2d")!;
    const at = (x: number, y: number) => {
      const { data } = context.getImageData(Math.round(canvas.width * x), Math.round(canvas.height * y), 4, 4);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
      return sum / (data.length / 4);
    };
    // See-through columns (the outermost pixel aside) show as vertical lines where the wall is mirrored out.
    const row = context.getImageData(0, Math.round(canvas.height * 0.3), canvas.width, 1).data;
    let gaps = 0;
    for (let x = 1; x < canvas.width - 1; x++) if (row[x * 4 + 3] < 255) gaps++;
    return { shirt: at(0.5, 0.5), left: at(0.08, 0.5), right: at(0.92, 0.5), top: at(0.5, 0.01), gaps };
  });
  expect(brightness.gaps).toBe(0);
  expect(brightness.shirt).toBeLessThan(60);
  for (const wall of [brightness.left, brightness.right, brightness.top]) expect(wall).toBeGreaterThan(110);
});

test("portrait: no hover flashlight; a click sends colour along the ripple", async ({ page, isMobile }) => {
  test.skip(isMobile, "Hover is a fine-pointer interaction; tap is covered separately.");
  await page.goto("/");
  const frame = page.locator(".portrait-frame");
  await expect(frame).toHaveAttribute("role", "button");
  await expect(frame).toHaveAccessibleName(/Portrait of Johanne Jamieson Ventura/);
  await expect(frame).toHaveAccessibleDescription("Activate for a water ripple effect.");
  // Grey, colour and wave canvases, plus the WebGL water that covers them while a ripple runs.
  await expect(frame.locator("canvas")).toHaveCount(4);
  await expect(page.locator(".scratch-frame, .scratch-social-dock")).toHaveCount(0);
  await waitForIntroRipple(page);

  // Hovering the photo shows no colour on its own (the flashlight was removed; the hero lens shows colour).
  const box = await frame.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.3);
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.6, { steps: 5 });
  expect(await colourLayerHidden(page)).toBe(true);
  expect(await frame.evaluate((element) => element.style.getPropertyValue("--light-r"))).toBe("");
  expect(await wavePixels(page)).toBe(0);

  // A click drops the ripple, which carries colour, then fades back to grey.
  await frame.click({ position: { x: box.width * 0.45, y: box.height * 0.35 } });
  await page.mouse.move(2, 2);
  await expect(frame).not.toHaveAttribute("data-lit");
  await expect(frame).not.toHaveAttribute("aria-pressed");
  await expect.poll(() => wavePixels(page), { timeout: 1500, intervals: [50, 100] }).toBeGreaterThan(0);
  // Still coloured late in the ripple. It ends 3.85s after the click, so this leaves room for a slow machine.
  await page.waitForTimeout(2600);
  await expect.poll(() => wavePixels(page)).toBeGreaterThan(0);
  await expect.poll(() => wavePixels(page), { timeout: 7000 }).toBe(0);
  await expect(frame.locator(".portrait-ripple")).toHaveCount(0);
});

test("portrait ripple works from the keyboard and on touch", async ({ page }) => {
  await page.goto("/");
  const frame = page.locator(".portrait-frame");
  await waitForIntroRipple(page);
  await frame.focus();
  await page.keyboard.press("Enter");
  await expect(frame.locator(".portrait-ripple")).toHaveCount(1);
  await expect(frame).toBeFocused();
  await page.keyboard.press("Space");
  await expect(frame.locator(".portrait-ripple")).toHaveCount(2);
  await expect(frame).not.toHaveAttribute("data-lit");

  // A tap drops a ripple too.
  await frame.click({ position: { x: 40, y: 40 } });
  await expect(frame.locator(".portrait-ripple")).toHaveCount(3);
});

test("about CV has stable download and browser-view actions", async ({ page }) => {
  await page.goto("/about");
  const cvSection = page.locator(".cv-section");
  const download = cvSection.getByRole("link", { name: /Download PDF/ });
  await expect(download).toHaveAttribute("href", "/assets/documents/VENTURA_CV_2026.pdf");
  await expect(download).toHaveAttribute("download", "");
  // A plain text link now, not the old pill button.
  expect((await download.getAttribute("class"))!.split(" ")).toEqual(["text-link"]);
  // Type-led row: heading only, no label, no illustrated paper thumbnail.
  await expect(cvSection.locator(".micro-label")).toHaveCount(0);
  await expect(cvSection.locator(".cv-thumb")).toHaveCount(0);
  const strip = page.locator(".cv-strip");
  await strip.scrollIntoViewIfNeeded();
  await expect(strip).toBeVisible();
  await expect(cvSection.getByRole("heading", { name: "One-page CV" })).toBeVisible();
  await expect(cvSection.getByText("One page, ready to download.")).toHaveCount(0);
  const metrics = await strip.evaluate((el) => ({
    sectionHeight: el.closest(".cv-section")!.getBoundingClientRect().height,
    overflow: el.scrollWidth - el.clientWidth,
  }));
  expect(metrics.overflow).toBeLessThanOrEqual(1);
  if ((page.viewportSize()?.width ?? 0) >= 1200) {
    expect(metrics.sectionHeight).toBeLessThan(420);
    // Full width: the strip spans the section's content box.
    const widths = await strip.evaluate((el) => {
      const section = el.closest(".cv-section")!;
      const style = getComputedStyle(section);
      return { strip: el.getBoundingClientRect().width, content: section.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) };
    });
    expect(Math.abs(widths.strip - widths.content)).toBeLessThanOrEqual(2);
  }
});

test("CV heading opens the viewer and surges once on entry", async ({ page }) => {
  await page.goto("/about");
  const trigger = page.locator(".cv-section").getByRole("button", { name: "View CV" });
  await expect(trigger).toHaveAttribute("data-variant", "heading");
  await expect(page.locator(".cv-section").getByRole("heading", { name: "One-page CV" })).toBeAttached();
  await expect(trigger.locator(".cv-trigger-drop")).toHaveAttribute("aria-hidden", "true");
  await expect(trigger.locator(".cv-trigger-bead")).toHaveCount(0);
  await expect(trigger).not.toHaveAttribute("data-surge", /.+/);
  // Scrolling the row into view plays the surge once, then marks it done.
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
    document.querySelector(".cv-section")!.scrollIntoView({ block: "center" });
  });
  // The drop waits until the row has been in view for 2 seconds.
  await page.waitForTimeout(1000);
  await expect(trigger).not.toHaveAttribute("data-surge", /.+/);
  await expect(trigger).toHaveAttribute("data-surge", /play|done/, { timeout: 3000 });
  await expect(trigger).toHaveAttribute("data-surge", "done", { timeout: 6000 });
  // The button covers the whole heading: clicking the heading text opens the viewer.
  const heading = (await page.locator("#cv-title").boundingBox())!;
  await page.mouse.click(heading.x + heading.width / 2, heading.y + heading.height / 2);
  await expect(page.locator("dialog.cv-viewer")).toHaveJSProperty("open", true);
});

test("hovering the CV heading speeds the wave without stopping it", async ({ page, isMobile }) => {
  test.skip(isMobile, "Hover is a desktop interaction.");
  await page.goto("/about");
  const heading = page.locator("#cv-title");
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
    document.querySelector(".cv-section")!.scrollIntoView({ block: "center" });
  });
  const ripple = () =>
    page.evaluate(() => {
      const path = document.querySelector(".cv-section .cv-trigger-line path")!;
      const animation = path.getAnimations().find((item) => (item as CSSAnimation).animationName === "cv-ripple")!;
      return { time: Number(animation.currentTime), rate: animation.playbackRate, state: animation.playState };
    });
  const before = await ripple();
  expect(before.rate).toBe(1);
  const box = (await heading.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(async () => (await ripple()).rate).toBeGreaterThan(1);
  // Still running and moving forward: no stall, no jump back.
  const first = await ripple();
  await page.waitForTimeout(150);
  const second = await ripple();
  expect(first.state).toBe("running");
  expect(first.time).toBeGreaterThan(before.time);
  expect(second.time).toBeGreaterThan(first.time + 100);
  await page.mouse.move(5, 5);
  await expect.poll(async () => (await ripple()).rate).toBe(1);
});

test("View CV pours open the CV image and drains closed", async ({ page }) => {
  await page.goto("/about");
  const trigger = page.locator(".cv-section").getByRole("button", { name: "View CV" });
  await expect(trigger).toHaveText("View CV");
  // Decorative wavy underline, hidden from assistive tech; no idle drip.
  await expect(trigger.locator("svg.cv-trigger-line")).toHaveAttribute("aria-hidden", "true");
  await expect(trigger.locator(".cv-trigger-bead")).toHaveCount(0);
  await trigger.scrollIntoViewIfNeeded();
  await expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
  const dialog = page.locator("dialog.cv-viewer");

  await trigger.click();
  await expect(dialog).toHaveJSProperty("open", true);
  // The drop and stream are drawn as one path (cheap per frame), not a pool of circles.
  await expect(dialog.locator(".cv-viewer-liquid circle")).toHaveCount(0);
  await expect(dialog.locator(".cv-viewer-stream")).toHaveCount(1);
  // The page grain is paused from the first frame, never mid-pour.
  await expect(page.locator("html")).toHaveAttribute("data-cv-viewer", "open");
  await expect(dialog.locator("img")).toHaveAttribute("src", /VENTURA_CV_2026/);
  await expect(dialog.getByRole("link", { name: /Download PDF/ })).toHaveAttribute("download", "");
  // A pointer/touch open focuses the dialog itself, so Download PDF shows no focus box.
  await expect(dialog).toBeFocused();
  // The liquid is drawn on the GPU where WebGL2 exists (smooth on phones); otherwise the SVG goo path draws it.
  const liquidMode = await dialog.getAttribute("data-liquid");
  expect(["gpu", "svg"]).toContain(liquidMode);
  if (liquidMode === "gpu") {
    await expect(dialog.locator("canvas.cv-viewer-liquid-canvas")).toHaveAttribute("aria-hidden", "true");
    await expect(dialog.locator(".cv-viewer-liquid")).toBeHidden();
  }
  const frame = dialog.locator(".cv-viewer-frame");
  // Once the container has filled, the clip and liquid layer are removed.
  await expect(frame).toHaveAttribute("data-settled", "true");
  // The crisp HTML image replaces the clipped SVG copy used during the fill.
  await expect(frame).toHaveCSS("visibility", "visible");
  await expect(dialog.locator(".cv-viewer-svg-image")).toBeHidden();
  await expect(dialog.locator(".cv-viewer-bar")).toHaveCSS("opacity", "1");
  // No visible title above the CV, but the dialog keeps its accessible name.
  await expect(page.getByRole("dialog", { name: "Johanne Ventura · CV" })).toBeVisible();
  const titleBox = await dialog.locator(".cv-viewer-title").boundingBox();
  expect(titleBox!.width).toBeLessThanOrEqual(1);
  // The whole CV and its toolbar fit on screen, with nothing to scroll.
  const fit = await page.evaluate(() => {
    const boxes = [".cv-viewer-frame", ".cv-viewer-bar", ...Array.from(document.querySelectorAll(".cv-viewer-drips path"), (path) => path)].map((el) =>
      (typeof el === "string" ? document.querySelector(el)! : el).getBoundingClientRect(),
    );
    const dialogEl = document.querySelector("dialog.cv-viewer")!;
    return {
      inside: boxes.every((box) => box.top >= 0 && box.left >= 0 && box.bottom <= window.innerHeight && box.right <= window.innerWidth),
      scrolls: dialogEl.scrollHeight > dialogEl.clientHeight,
    };
  });
  expect(fit).toEqual({ inside: true, scrolls: false });
  // Drips hang under the CV once it's full.
  await expect(dialog.locator(".cv-viewer-drips path")).toHaveCount(4);
  const dripHeight = await dialog.locator(".cv-viewer-drips path").first().evaluate((path) => (path as SVGPathElement).getBBox().height);
  expect(dripHeight).toBeGreaterThan(10);
  const thirdDrip = await dialog.locator(".cv-viewer-drips path").nth(2).evaluate((path) => (path as SVGPathElement).getBBox().height);
  expect(thirdDrip).toBeGreaterThan(page.viewportSize()!.width < 600 ? 18 : 30);

  await dialog.getByRole("button", { name: /Close/ }).click();
  await expect(dialog).toHaveJSProperty("open", false);
  await expect(trigger).toBeFocused();

  await trigger.click();
  await expect(dialog.locator(".cv-viewer-frame")).toHaveAttribute("data-settled", "true");
  await page.keyboard.press("Escape");
  // Escape runs the drain animation first, so the dialog stays open briefly.
  await expect(dialog).toHaveJSProperty("open", true);
  await expect(dialog).toHaveJSProperty("open", false);
  await expect(trigger).toBeFocused();
  // After a click open, the restored focus draws no ring around View CV.
  await expect(trigger).toHaveCSS("outline-style", "none");
});

test("the Certiport link reads as a plain inline link, not a button-style link", async ({ page }) => {
  await page.goto("/credentials");
  const link = page.locator(".cert-intro a");
  await expect(link).not.toHaveClass(/text-link/);
  await expect(link).toHaveCSS("text-transform", "none");
  await expect(link).toHaveCSS("border-bottom-width", "0px");
});

test("Tourly Yours case study presents approved ownership, technology, and media", async ({ page }) => {
  await page.goto("/projects/tourly-yours");
  await expect(page.getByRole("heading", { level: 1, name: "Tourly Yours" })).toBeVisible();
  await expect(page.locator(".case-meta")).toContainText("Four-person capstone team");
  await expect(page.getByText(/complete React 19 and TypeScript web application/i)).toBeVisible();
  await expect(page.getByText(/the mobile app itself was built by my teammates/i)).toBeVisible();
  await expect(page.locator(".case-meta")).toContainText("2025–2026");
  // In the story block's "How it works" topic.
  await expect(page.getByRole("heading", { level: 3, name: "AI-assisted planning" })).toBeHidden();
  await page.getByRole("button", { name: "How it works", exact: true }).click();
  await expect(page.getByRole("heading", { level: 3, name: "AI-assisted planning" })).toBeVisible();
  await expect(page.locator(".case-slide")).toHaveCount(10);
  await expect(page.getByRole("button", { name: "Show screen 6: Traveler dashboard with itinerary summaries and featured destinations from across CALABARZON." })).toHaveCount(1);
  await expect(page.getByText(/test-account|development records/i)).toHaveCount(0);
  await expect(page.getByText(/public narrative pending review/i)).toHaveCount(0);
});

test("case study leads with the product, results, then six unnumbered sections", async ({ page, isMobile }) => {
  await page.goto("/projects/tourly-yours");
  // Team, period and status sit on one meta line under the title (Access removed).
  await expect(page.locator(".case-role")).toContainText("I built the complete React web app");
  await expect(page.locator(".case-meta")).toHaveText("Four-person capstone team · 2025–2026 · Complete");
  await expect(page.locator(".case-facts")).toHaveCount(0);
  await expect(page.getByText(/Access|Private, client-owned repository/)).toHaveCount(0);
  // Screens come before the numbered sections.
  const order = await page.evaluate(() => {
    const top = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().top;
    return { screens: top(".case-media-section"), results: top(".case-results-band"), built: top("#contribution-title") };
  });
  expect(order.screens).toBeLessThan(order.results);
  expect(order.results).toBeLessThan(order.built);
  // Results, worded as on the CV.
  const band = page.getByRole("region", { name: "Results" });
  await expect(band.locator("dt")).toHaveText(["4.57/5.00", "4.62/5.00", "100%", "50"]);
  await expect(band).toContainText("all 8 modules passed");
  await expect(band).toContainText("42 travelers, 5 IT professionals, and 3 travel agency representatives");
  await expect(band).not.toContainText("18 modules");
  // Every figure fits its column.
  expect(await band.locator("dt").evaluateAll((items) => items.every((item) => item.scrollWidth <= item.clientWidth + 1))).toBe(true);
  // The heading starts the same column as the other section headings. Above 900px two figures share a
  // row (the column design); narrower screens show one result per row, in order.
  const layout = await page.evaluate(() => {
    const x = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().x;
    const tops = [...document.querySelectorAll(".case-results-band dl > div")].map((item) => Math.round(item.getBoundingClientRect().top));
    return { results: x("#results-title"), built: x("#contribution-title"), tops };
  });
  expect(Math.abs(layout.results - layout.built)).toBeLessThanOrEqual(2);
  expect(layout.tops).toEqual([...layout.tops].sort((a, b) => a - b));
  const wide = page.viewportSize()!.width > 900;
  expect(new Set(layout.tops).size).toBe(wide ? Math.ceil(layout.tops.length / 2) : layout.tops.length);
  // No section numbers: each heading starts its column.
  await expect(page.locator(".case-section .case-section-head .micro-label")).toHaveCount(0);
  await expect(page.locator(".contribution-label")).toHaveText(["Web app", "REST API", "AI itineraries", "Shared API", "Integrations"]);
  for (const name of ["What I built", "Tech stack", "The problem & who it's for", "How it works", "Challenges & decisions", "Outcome & learning"]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  }
  // Tech stack uses Home's grouped band design, and no section heading is sticky.
  const stack = page.locator("section", { has: page.locator("#technology-title") }).locator('.tech-stack[data-variant="band"]');
  await expect(stack.locator("dt")).toHaveText(["Frontend & mobile", "Backend & APIs", "AI & maps", "Data, cloud & tools"]);
  await expect(stack.locator("li")).toHaveCount(22);
  await expect(page.locator(".case-tech-list")).toHaveCount(0);
  expect(await page.locator(".case-section-head").evaluateAll((heads) => heads.every((head) => getComputedStyle(head).position === "static"))).toBe(true);
  // Closing strip: the case study is the one page that keeps it.
  await expect(page.locator(".case-footer")).toHaveCount(0);
  await expect(page.locator(".inline-cta p")).toHaveText("Want to talk through how it was built?");
  await expect(page.locator(".inline-cta").getByRole("link", { name: /Get in touch/ })).toHaveAttribute("href", "/contact");
  if (!isMobile) {
    // Desktop: the story headings sit in the left column, the open topic to their right.
    const story = page.locator(".case-story");
    const headBox = (await story.locator(".story-heading").first().boundingBox())!;
    const bodyBox = (await story.locator(".story-panel:not([hidden])").boundingBox())!;
    expect(headBox.x + headBox.width).toBeLessThan(bodyBox.x);
  }
});

test("case study intro fills the first screen on laptop and desktop", async ({ page, isMobile }) => {
  test.skip(isMobile, "Desktop viewports only.");
  for (const size of [{ width: 1440, height: 900 }, { width: 1910, height: 956 }]) {
    await page.setViewportSize(size);
    await page.goto("/projects/tourly-yours");
    const bottoms = await page.evaluate(() => ({
      hero: document.querySelector(".case-hero")!.getBoundingClientRect().bottom,
      role: document.querySelector(".case-role")!.getBoundingClientRect().bottom,
      height: window.innerHeight,
    }));
    expect(Math.abs(bottoms.hero - bottoms.height)).toBeLessThanOrEqual(2);
    expect(bottoms.role).toBeLessThanOrEqual(bottoms.height);
    // Only Home has a "Scroll to explore" cue.
    await expect(page.locator(".case-hero .scroll-cue")).toHaveCount(0);
  }
});

// Phones have no carousel arrows (2026-12-10): a tap on the next peek steps forward. (The peek is
// mostly off-screen inside the clipped track, so the click is dispatched rather than aimed.)
async function nextScreen(page: import("@playwright/test").Page, isMobile: boolean) {
  if (isMobile) await page.locator(".case-slide[data-active] + .case-slide .case-shot-frame").dispatchEvent("click");
  else await page.getByRole("region", { name: "Product screens" }).getByRole("button", { name: "Next screen" }).click();
}

test("case study screens are a peek carousel, and sections use a narrow heading column", async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/projects/tourly-yours");
  const carousel = page.getByRole("region", { name: "Product screens" });
  await expect(carousel).toHaveAttribute("aria-roledescription", "carousel");
  await expect(carousel.locator(".case-slide")).toHaveCount(10);
  // No steps rail: the "3 / 10 · Step" line carries position and step.
  await expect(carousel.locator(".case-carousel-steps, .case-film-chapter")).toHaveCount(0);
  const count = carousel.locator(".case-carousel-count");
  const caption = carousel.locator(".case-carousel-caption");
  await expect(count).toHaveText(/^1 \/\s*of\s*10$/);
  await expect(carousel.locator(".case-carousel-step")).toHaveText("Arrive");

  // Previous is disabled at the start, Next steps forward. Phones have no arrows: swipe or tap a peek.
  const previous = carousel.getByRole("button", { name: "Previous screen" });
  const next = carousel.getByRole("button", { name: "Next screen" });
  if (isMobile) {
    await expect(carousel.locator(".case-carousel-nav")).toBeHidden();
    await nextScreen(page, true);
    await expect(count).toHaveText(/^2 /);
    await page.locator(".case-slide[data-active]").evaluate((el) => (el.previousElementSibling!.querySelector(".case-shot-frame") as HTMLElement).click());
    await expect(count).toHaveText(/^1 /);
  } else {
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(count).toHaveText(/^2 /);
  await expect(caption).toHaveText("Sign-in page shared by every role on the platform.");
  for (let i = 0; i < 5; i++) await next.click();
  await expect(count).toHaveText(/^7 /);
  await expect(carousel.locator(".case-carousel-step")).toHaveText("Plan with AI");
  for (let i = 0; i < 3; i++) await next.click();
  await expect(count).toHaveText(/^10 /);
  // On the last screen Next turns into "Start over", keeping focus, and it sweeps back to the first.
  await expect(next).toHaveCount(0);
  const startOver = carousel.getByRole("button", { name: "Start over" });
  await expect(startOver).toBeFocused();
  await startOver.click();
  await expect(count).toHaveText(/^1 /);
  await expect(next).toBeFocused();
  await expect(startOver).toHaveCount(0);
  }

  // Left/Right and Home/End on the focused carousel. Its focus ring circles the centre screen, not the
  // whole full-width region. (A keyboard visitor: after the clicks above, rings return only once Tab is used.)
  await page.keyboard.press("Tab");
  await carousel.focus();
  await page.keyboard.press("ArrowRight");
  await expect(carousel).toHaveCSS("outline-style", "none");
  await expect(carousel.locator(".case-slide[data-active] .case-shot-frame")).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("End");
  await expect(count).toHaveText(/^10 /);
  await page.keyboard.press("ArrowLeft");
  await expect(count).toHaveText(/^9 /);
  await page.keyboard.press("Home");
  await expect(count).toHaveText(/^1 /);
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await expect(count).toHaveText(/^9 /);

  // The centred screen sits in the middle of the viewport, with its neighbours peeking in.
  // (Motion applies the new position on the next frame, so wait for it.)
  const offCentre = () =>
    page.evaluate(() => {
      const active = document.querySelector(".case-slide[data-active]")!.getBoundingClientRect();
      return Math.abs(active.left + active.width / 2 - window.innerWidth / 2);
    });
  await expect.poll(offCentre).toBeLessThanOrEqual(2);
  const layout = await page.evaluate(() => {
    const active = document.querySelector(".case-slide[data-active]")!.getBoundingClientRect();
    const prev = document.querySelector(".case-slide[data-active]")!.previousElementSibling!.getBoundingClientRect();
    return { prevRight: prev.right, activeLeft: active.left };
  });
  expect(layout.prevRight).toBeGreaterThan(0);
  expect(layout.prevRight).toBeLessThan(layout.activeLeft);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  if (isMobile) return;
  const section = page.locator(".case-section").first();
  const head = (await section.locator(".case-section-head").boundingBox())!;
  const body = (await section.locator(".contribution-list").boundingBox())!;
  expect(head.width / body.width).toBeGreaterThan(0.4);
  expect(head.width / body.width).toBeLessThan(0.75);
});

test("the screens carousel follows a drag, and a peeking screen moves it without opening the viewer", async ({ page, isMobile }) => {
  test.skip(isMobile, "Mouse drag on desktop; touch swipe uses the same handler.");
  await page.goto("/projects/tourly-yours");
  const carousel = page.getByRole("region", { name: "Product screens" });
  await carousel.scrollIntoViewIfNeeded();
  const count = carousel.locator(".case-carousel-count");
  const box = (await carousel.locator(".case-slide[data-active]").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 300, box.y + box.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(count).toHaveText(/^2 /);
  await expect(page.locator(".case-gallery-dialog")).toBeHidden();
  // The next screen peeks in on the right: clicking it moves there.
  await carousel.getByRole("button", { name: /^Show screen 3:/ }).click({ force: true });
  await expect(count).toHaveText(/^3 /);
  await expect(page.locator(".case-gallery-dialog")).toBeHidden();
});

test("closing strips: case study and Credentials only, arrows kept on the last word", async ({ page }) => {
  await page.goto("/about");
  await expect(page.locator(".inline-cta")).toHaveCount(0);
  await page.goto("/credentials");
  await expect(page.locator(".inline-cta p")).toHaveText("Want to see how I apply this?");
  await expect(page.locator(".inline-cta").getByRole("link", { name: /View my capstone project/ })).toHaveAttribute("href", "/projects/tourly-yours");
  for (const path of ["/projects/tourly-yours", "/credentials"]) {
    await page.goto(path);
    const link = page.locator(".inline-cta .text-link");
    await link.scrollIntoViewIfNeeded();
    // Measured once the line reveal has settled (words slide in).
    await expect.poll(() => link.evaluate((el) => {
      const icon = el.querySelector("svg.icon")!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = Array.from(range.getClientRects()).filter((rect) => rect.width > 1 && rect.height > 4 && rect.right <= icon.left + 1);
      const lastWord = text[text.length - 1];
      const middle = icon.top + icon.height / 2;
      return middle >= lastWord.top && middle <= lastWord.bottom;
    }), `${path}: the arrow sits on the last word's line`).toBe(true);
    // On phones the link stays on one line: beside the question on the case study, under it on Credentials.
    if (page.viewportSize()!.width <= 680) {
      expect(await link.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(40);
      const beside = await page.locator(".inline-cta").evaluate((el) => {
        const question = el.querySelector("p")!.getBoundingClientRect();
        const cta = el.querySelector(".text-link")!.getBoundingClientRect();
        return cta.left >= question.right;
      });
      expect(beside, path).toBe(path === "/projects/tourly-yours");
    }
  }
});

test("the project story switches topics in one block", async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/projects/tourly-yours");
  const story = page.locator(".case-story");
  await expect(story).toHaveCount(1);
  const tabs = story.locator(".story-tab");
  const panels = story.locator(".story-panel");
  await expect(tabs).toHaveCount(4);
  expect(new Set(await story.locator(".story-label").evaluateAll((labels) => labels.map((label) => label.getAttribute("data-stroke")))).size).toBe(4);
  await expect(tabs.first()).toHaveAttribute("aria-expanded", "true");
  await expect(panels.first()).toBeVisible();
  // Closed topics stay findable with the browser's find-in-page.
  for (let i = 1; i < 4; i++) await expect(panels.nth(i)).toHaveAttribute("hidden", "until-found");

  await story.scrollIntoViewIfNeeded();
  // Page position of the row after the story block.
  const belowTop = () => page.locator(".inline-cta").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const belowBefore = await belowTop();
  await page.getByRole("button", { name: "How it works", exact: true }).click();
  await expect(tabs.nth(1)).toHaveAttribute("aria-expanded", "true");
  await expect(panels.nth(1).getByRole("heading", { level: 3, name: "Architecture" })).toBeVisible();
  await expect(panels.first()).toBeHidden();
  // The open heading's underline draws on and is only as long as its last line; closed ones have none.
  const label = (i: number) => story.locator(".story-label").nth(i);
  await expect(label(1)).toHaveCSS("animation-name", "story-draw");
  expect(await label(0).evaluate((el) => getComputedStyle(el).backgroundSize.startsWith("0"))).toBe(true);
  // The new topic rises in.
  await expect(panels.nth(1).locator("> p, > .case-part").first()).toHaveCSS("animation-name", "story-rise");

  // Next opens the following topic and moves focus to its heading; the last topic has no Next.
  // Phones hide Next (the next row is right there), so they tap the row.
  const nextLink = panels.nth(1).getByRole("button", { name: "Next: Challenges & decisions" });
  if (isMobile) {
    await expect(nextLink).toBeHidden();
    await tabs.nth(2).click();
  } else {
    await nextLink.click();
    await expect(tabs.nth(2)).toBeFocused();
  }
  await expect(tabs.nth(2)).toHaveAttribute("aria-expanded", "true");
  await expect(panels.nth(3).getByRole("button", { name: /^Next/ })).toHaveCount(0);
  const wrapped = await story.locator(".story-label").evaluateAll((labels) =>
    labels.map((el) => parseFloat((el as HTMLElement).style.getPropertyValue("--stroke-w")) <= el.getBoundingClientRect().width + 4),
  );
  expect(wrapped.every(Boolean)).toBe(true);

  // Switching eases the height (inline while it runs, cleared after), and the content below follows.
  if (isMobile) {
    await tabs.nth(3).click();
    await expect(story).toHaveAttribute("data-resizing", "true");
    await expect(story).not.toHaveAttribute("data-resizing", "true");
    expect(await story.evaluate((el) => (el as HTMLElement).style.height)).toBe("");
    // "Outcome" is far shorter than "The problem": the row below moved up.
    expect(await belowTop()).toBeLessThan(belowBefore);
    // Phones: each open topic sits right under its own heading, above the next one.
    const open = (await panels.nth(3).boundingBox())!;
    expect(open.y).toBeGreaterThan((await tabs.nth(3).boundingBox())!.y);
    await tabs.nth(0).click();
    const first = (await panels.nth(0).boundingBox())!;
    expect(first.y + first.height).toBeLessThanOrEqual((await tabs.nth(1).boundingBox())!.y);

    // Compact accordion rows (2026-12-10): slim rows with a +/- icon; the open row closes on a tap.
    await expect(story.locator(".story-toggle").first()).toBeVisible();
    await tabs.nth(0).click();
    await expect(tabs.nth(0)).toHaveAttribute("aria-expanded", "false");
    await expect(story).not.toHaveAttribute("data-resizing", "true");
    for (let i = 0; i < 4; i++) await expect(panels.nth(i)).toBeHidden();
    const heights = await tabs.evaluateAll((all) => all.map((tab) => tab.getBoundingClientRect().height));
    expect(Math.max(...heights)).toBeLessThanOrEqual(76);
    expect(heights.reduce((sum, height) => sum + height, 0)).toBeLessThan(300);
    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute("aria-expanded", "true");
    await expect(panels.nth(1)).toBeVisible();
  } else {
    // Desktop tabs: the open one can't be closed, and the toggle icon isn't shown.
    await tabs.nth(2).click();
    await expect(tabs.nth(2)).toHaveAttribute("aria-expanded", "true");
    await expect(story.locator(".story-toggle").first()).toBeHidden();
  }

  // Find-in-page reveals a closed topic (beforematch), which opens it.
  await panels.nth(3).evaluate((panel) => {
    panel.removeAttribute("hidden");
    panel.dispatchEvent(new Event("beforematch", { bubbles: true }));
  });
  await expect(tabs.nth(3)).toHaveAttribute("aria-expanded", "true");
});

test("the project story switches instantly under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/projects/tourly-yours");
  const story = page.locator(".case-story");
  await story.scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Outcome & learning", exact: true }).click();
  await expect(story.locator(".story-tab").nth(3)).toHaveAttribute("aria-expanded", "true");
  expect(await story.evaluate((el) => (el as HTMLElement).style.height)).toBe("");
  await expect(story).not.toHaveAttribute("data-resizing", "true");
  await expect(story.locator(".story-panel").nth(3).locator("> p").first()).toHaveCSS("animation-name", "none");
  const label = story.locator(".story-label").nth(3);
  await expect(label).toHaveCSS("animation-name", "none");
  expect(await label.evaluate((el) => !getComputedStyle(el).backgroundSize.startsWith("0"))).toBe(true);
});

test("the whole screens carousel fits in one screen once you land on it", async ({ page, isMobile }) => {
  const sizes = isMobile ? [null] : [{ width: 1920, height: 953 }, { width: 1440, height: 900 }, { width: 1280, height: 720 }];
  for (const size of sizes) {
    if (size) await page.setViewportSize(size);
    await page.goto("/projects/tourly-yours");
    // Land the way the hero's "Scroll to explore" cue does.
    await page.evaluate(() => document.querySelector("#screens")!.scrollIntoView({ behavior: "instant" }));
    // Heading, centred screen, caption and arrows are all inside the viewport.
    const fit = await page.evaluate(() => {
      const r = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      return { heading: r("#interface-title").top, bottom: r(".case-carousel-bar").bottom, caption: r(".case-carousel-caption").bottom, height: window.innerHeight };
    });
    expect(fit.heading, `heading at ${size?.width ?? "mobile"}`).toBeGreaterThanOrEqual(0);
    expect(fit.caption, `caption at ${size?.width ?? "mobile"}`).toBeLessThanOrEqual(fit.height);
    expect(fit.bottom, `caption bar at ${size?.width ?? "mobile"}`).toBeLessThanOrEqual(fit.height);
  }
});

test("hovering the screens carousel sharpens the centre frame and leans a peek in, without zooming", async ({ page, isMobile }) => {
  test.skip(isMobile, "Hover is for fine pointers.");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/projects/tourly-yours");
  const carousel = page.getByRole("region", { name: "Product screens" });
  await carousel.scrollIntoViewIfNeeded();
  const frame = carousel.locator(".case-slide[data-active] .case-shot-frame");
  const before = await frame.evaluate((element) => getComputedStyle(element).borderColor);
  await frame.hover();
  // The image never scales; the frame's edge changes instead.
  await expect(frame.locator("img")).toHaveCSS("transform", "none");
  await expect.poll(() => frame.evaluate((element) => getComputedStyle(element).borderColor)).not.toBe(before);
  // The next screen peeks in on the right: hovering it leans it toward the centre.
  const peek = carousel.locator('.case-slide[data-side="next"]').first();
  await peek.hover({ position: { x: 20, y: 60 }, force: true });
  await expect.poll(() => peek.evaluate((element) => getComputedStyle(element).translate)).toBe("-10px");
});

test("the screens carousel moves without animating under reduced motion", async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/projects/tourly-yours");
  await nextScreen(page, isMobile);
  await expect(page.locator(".case-carousel-count")).toHaveText(/^2 /);
  // Read the track's transform on the very next frame: it has already arrived.
  const moved = await page.evaluate(
    () =>
      new Promise<number>((resolve) =>
        requestAnimationFrame(() => resolve(new DOMMatrix(getComputedStyle(document.querySelector(".case-carousel-track")!).transform).m41)),
      ),
  );
  // Layout distance between slides (on-screen boxes would include the inactive slides' scale).
  const stride = await page.evaluate(() => {
    const [first] = document.querySelectorAll<HTMLElement>(".case-slide");
    return parseFloat(getComputedStyle(first).width) + parseFloat(getComputedStyle(first.parentElement!).columnGap);
  });
  expect(Math.abs(moved + stride)).toBeLessThanOrEqual(2);
});

test("case study Screens and Results labels are crisp", async ({ page }) => {
  await page.goto("/projects/tourly-yours");
  await expect(page.locator(".case-media-heading .micro-label")).toHaveText("Screens");
  const label = page.locator(".case-media-heading .micro-label");
  await expect(label).toHaveCSS("filter", "none");
  await expect(label).toHaveCSS("text-shadow", "none");
  // Results is a section-size display heading now, not a micro label.
  const results = page.locator(".case-results-band .case-section-head").getByRole("heading", { level: 2, name: "Results" });
  await expect(results).toBeVisible();
  expect(parseFloat(await results.evaluate((element) => getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(32);
});

test("case study screenshots open in an in-page viewer", async ({ page, isMobile }) => {
  await page.goto("/projects/tourly-yours");
  const frames = page.locator(".case-shot-frame");
  await expect(frames).toHaveCount(10);
  await expect(frames.first().locator(".case-shot-chrome")).toHaveCount(1);
  await expect(page.locator(".case-shot-frame[href], .case-carousel a")).toHaveCount(0);
  // Bring the dashboard (screen 6) to the centre, then open it.
  for (let i = 0; i < 5; i++) {
    await nextScreen(page, isMobile);
    await expect(page.locator(".case-carousel-count")).toHaveText(new RegExp(`^${i + 2} `));
  }
  const trigger = page.getByRole("button", { name: /View full screenshot: Traveler dashboard/ });
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  await expect(page).toHaveURL(/\/projects\/tourly-yours$/);
  const dialog = page.getByRole("dialog", { name: /Traveler dashboard/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("img")).toHaveAttribute("alt", /.+/);
  // The viewer itself takes focus (not Close), so its arrow keys never light up a button's ring.
  await expect(dialog).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

/** The screenshot viewer's raised tab names the screen shown: "Screen 3 of 10: Travel style". */
const viewerScreen = (dialog: import("@playwright/test").Locator) => dialog.locator('.bw-tab[aria-current="page"]');

test("after a click or tap, keys never draw a focus box; Tab brings the rings back", async ({ page, isMobile }) => {
  const ringOf = (locator: import("@playwright/test").Locator) =>
    locator.evaluate((el) => {
      const style = getComputedStyle(el);
      return style.outlineStyle === "none" || parseFloat(style.outlineWidth) === 0 ? "none" : "ring";
    });
  await page.goto("/credentials");
  const thumb = page.locator(".cert-view").first();
  await thumb.click();
  const viewer = page.locator("dialog.cert-dialog[open]");
  await expect(viewer).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(viewer.locator(".cert-dialog-close")).toBeFocused();
  expect(await ringOf(viewer.locator(".cert-dialog-close"))).toBe("none");
  await page.keyboard.press("Escape");
  await expect(thumb).toBeFocused();
  expect(await ringOf(thumb)).toBe("none");
  // Keyboard visitors still get a ring as soon as they Tab.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(thumb).toBeFocused();
  expect(await ringOf(thumb)).toBe("ring");

  // The screenshot viewer and carousel: a clicked arrow stays quiet when the arrow keys take over.
  await page.goto("/projects/tourly-yours");
  if (!isMobile) {
    const next = page.getByRole("region", { name: "Product screens" }).getByRole("button", { name: "Next screen" });
    await next.scrollIntoViewIfNeeded();
    await next.click();
    await page.keyboard.press("ArrowRight");
    expect(await ringOf(next)).toBe("none");
  } else {
    await nextScreen(page, true);
    await nextScreen(page, true);
  }
  await page.locator(".case-slide[data-active] .case-shot-frame").scrollIntoViewIfNeeded();
  await page.locator(".case-slide[data-active] .case-shot-frame").click();
  const gallery = page.locator(".case-gallery-dialog");
  await gallery.getByRole("button", { name: "Next screen" }).click();
  await page.keyboard.press("ArrowRight");
  await expect(gallery).toBeFocused();
  await gallery.getByRole("button", { name: "Previous screen" }).click();
  await gallery.getByRole("button", { name: "Previous screen" }).click();
  await gallery.getByRole("button", { name: "Previous screen" }).click();
  await gallery.getByRole("button", { name: "Previous screen" }).click();
  await expect(viewerScreen(gallery)).toHaveAttribute("aria-label", /^Screen 1 of 10:/);
  // Previous is now disabled; focus stayed in the viewer, so the arrow keys still work.
  await page.keyboard.press("ArrowRight");
  await expect(viewerScreen(gallery)).toHaveAttribute("aria-label", /^Screen 2 of 10:/);
});

test("the screenshot viewer steps through all ten screens, and the carousel follows it", async ({ page, isMobile }) => {
  await page.goto("/projects/tourly-yours");
  const carousel = page.getByRole("region", { name: "Product screens" });
  await nextScreen(page, isMobile);
  const second = page.getByRole("button", { name: /View full screenshot: Sign-in page/ });
  await second.scrollIntoViewIfNeeded();
  await second.click();
  const dialog = page.locator(".case-gallery-dialog");
  await expect(dialog).toBeVisible();
  await expect(viewerScreen(dialog)).toHaveAttribute("aria-label", /^Screen 2 of 10:/);
  await dialog.getByRole("button", { name: "Next screen" }).click();
  await expect(viewerScreen(dialog)).toHaveAttribute("aria-label", /^Screen 3 of 10:/);
  await expect(viewerScreen(dialog)).toHaveAttribute("aria-label", /Travel style$/);
  await expect(dialog.getByRole("img")).toHaveAttribute("alt", /Travel style/);
  // It stops at the ends (no silent wrap): Previous is disabled on the first screen.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(viewerScreen(dialog)).toHaveAttribute("aria-label", /^Screen 1 of 10:/);
  await expect(dialog.getByRole("button", { name: "Previous screen" })).toBeDisabled();
  // Forward stops on the last screen; reload ("Start over") goes back to the first.
  await page.keyboard.press("End");
  await expect(viewerScreen(dialog)).toHaveAttribute("aria-label", /^Screen 10 of 10:/);
  await expect(dialog.getByRole("button", { name: "Next screen" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Start over" }).click();
  await expect(viewerScreen(dialog)).toHaveAttribute("aria-label", /^Screen 1 of 10:/);
  await page.keyboard.press("End");
  await expect(page.getByRole("dialog", { name: /The day plan/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  // The carousel moves to the screen last shown, and focus lands on it.
  await expect(carousel.locator(".case-carousel-count")).toHaveText(/^10 /);
  await expect(page.getByRole("button", { name: /View full screenshot: The day plan/ })).toBeFocused();
});

test("the screenshot viewer never scrolls, on any screen", async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1560, height: 887 });
  await page.goto("/projects/tourly-yours");
  const trigger = page.locator(".case-slide[data-active] .case-shot-frame");
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  const dialog = page.locator(".case-gallery-dialog");
  await expect(dialog).toBeVisible();
  for (let i = 1; i <= 10; i++) {
    await expect(viewerScreen(dialog)).toHaveAttribute("aria-label", new RegExp(`^Screen ${i} of 10:`));
    await expect.poll(() => dialog.locator(".cert-dialog-image").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    const fit = await dialog.evaluate((d) => {
      const image = d.querySelector(".cert-dialog-image")!.getBoundingClientRect();
      const page = d.querySelector(".bw-page")!.getBoundingClientRect();
      return {
        overflow: d.scrollHeight - d.clientHeight,
        bottom: d.getBoundingClientRect().bottom,
        imageInside: image.top >= page.top - 1 && image.bottom <= page.bottom + 1,
      };
    });
    expect(fit.overflow).toBeLessThanOrEqual(0);
    expect(fit.bottom).toBeLessThanOrEqual(page.viewportSize()!.height);
    expect(fit.imageInside).toBe(true);
    if (i < 10) await page.keyboard.press("ArrowRight");
  }
});

test("media viewers are browser windows: address slug, a typed address can't be reached, window buttons", async ({ page, isMobile }) => {
  await page.goto("/projects/tourly-yours");
  const trigger = page.locator(".case-slide[data-active] .case-shot-frame");
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  const dialog = page.locator(".case-gallery-dialog");
  await expect(dialog).toBeVisible();
  const address = dialog.getByRole("textbox", { name: "Address" });
  await expect(address).toHaveValue("public-landing-page-for-finding-destinations-and-planning-trips-around-calabarzon");
  // Arrow keys in the address bar edit the text; they don't change the screen.
  await address.fill("simpcity.xd");
  await address.press("ArrowLeft");
  await expect(viewerScreen(dialog)).toHaveAttribute("aria-label", /^Screen 1 of 10:/);
  await address.press("Enter");
  await expect(dialog.getByRole("heading", { name: "This site can’t be reached" })).toBeVisible();
  await expect(dialog.getByText("Check if there is a typo in simpcity.xd.")).toBeVisible();
  await expect(dialog.getByText("DNS_PROBE_FINISHED_NXDOMAIN")).toBeVisible();
  await expect(dialog.locator(".cert-dialog-image")).toBeHidden();
  // Reload brings the image back, on the same screen.
  await dialog.locator(".bw-error").getByRole("button", { name: "Reload" }).click();
  await expect(dialog.locator(".bw-error")).toHaveCount(0);
  await expect(dialog.locator(".cert-dialog-image")).toBeVisible();
  await expect(viewerScreen(dialog)).toHaveAttribute("aria-label", /^Screen 1 of 10:/);
  await expect(address).toHaveValue(/^public-landing-page/);
  if (!isMobile) {
    // Maximize fills the screen and restores.
    await dialog.getByRole("button", { name: "Maximize" }).click();
    await expect(dialog).toHaveAttribute("data-maximized", "");
    await expect.poll(() => dialog.evaluate((d) => Math.round(d.getBoundingClientRect().width))).toBe(page.viewportSize()!.width);
    await dialog.getByRole("button", { name: "Restore" }).click();
    await expect(dialog).not.toHaveAttribute("data-maximized", /.*/);
    // A tab opens its screen.
    await dialog.getByRole("button", { name: /^Screen 3 of 10:/ }).click();
    await expect(viewerScreen(dialog)).toHaveAttribute("aria-label", /^Screen 3 of 10:/);
    // Minimize shrinks the window away and closes it.
    await dialog.getByRole("button", { name: "Minimize" }).click();
    await expect(dialog).toBeHidden();
  } else {
    // Phones: a phone browser, with no tab strip or minimize/maximize.
    await expect(dialog.getByRole("button", { name: "Maximize" })).toBeHidden();
    await expect(dialog.getByRole("button", { name: "Minimize" })).toBeHidden();
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
  }
});

test("the exhibit posters are a small row under the screens carousel and open full size", async ({ page, isMobile }) => {
  await page.goto("/projects/tourly-yours");
  // Part of the Screens section ("A look inside."), not a section of their own.
  const section = page.locator("#screens").getByRole("region", { name: "From the exhibit" });
  await expect(section).toBeVisible();
  await expect(page.getByRole("heading", { name: /Exhibit poster/ })).toHaveCount(0);
  await expect(section.getByRole("heading", { level: 3, name: "From the exhibit" })).toHaveCount(1);
  await expect(section.locator("figcaption strong")).toHaveText(["Project poster", "Research poster"]);
  const order = await page.evaluate(() => ({
    bar: document.querySelector(".case-carousel-bar")!.getBoundingClientRect(),
    exhibit: document.querySelector(".case-exhibit")!.getBoundingClientRect().top,
    results: document.querySelector(".case-results-band")!.getBoundingClientRect().top,
  }));
  expect(order.bar.bottom).toBeLessThan(order.exhibit);
  expect(order.exhibit).toBeLessThan(order.results);
  // Side by side on every screen, starting at the caption's left edge.
  const frames = await section.locator(".case-poster-frame").evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().toJSON()));
  expect(Math.abs(frames[0].top - frames[1].top)).toBeLessThan(2);
  expect(frames[1].left).toBeGreaterThan(frames[0].right);
  expect(Math.abs(frames[0].left - order.bar.left)).toBeLessThan(2);
  if (!isMobile) for (const frame of frames) expect(frame.width).toBeLessThanOrEqual(260);
  for (const [name, alt] of [["Project poster", /four team members and two advisers/], ["Research poster", /Introduction, Objectives, Methodology/]] as const) {
    const trigger = section.getByRole("button", { name: `View full poster: ${name}` });
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog).toBeVisible();
    const image = dialog.getByRole("img");
    await expect(image).toHaveAttribute("alt", alt);
    await expect.poll(async () => {
      const box = await image.boundingBox();
      return box ? box.height > box.width && box.width > 0 : false;
    }).toBe(true);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
});

const filmState = (page: Page, selector: string) =>
  page.locator(selector).evaluate((video: HTMLVideoElement) => ({ paused: video.paused, muted: video.muted, time: video.currentTime, src: video.currentSrc }));

test("case study film autoplays silently beside the intro, with chapters, pause and a full-size view", async ({ page, isMobile }) => {
  await page.goto("/projects/tourly-yours");
  const film = page.locator(".case-film");
  const video = ".case-film-video";
  await expect(film.locator(video)).toHaveAttribute("poster", "/assets/videos/tourly-yours-film-poster.jpg");
  await expect.poll(async () => (await filmState(page, video)).paused).toBe(false);
  const state = await filmState(page, video);
  expect(state.muted).toBe(true);
  expect(state.src).toContain(isMobile ? "tourly-yours-film-720.mp4" : "tourly-yours-film.mp4");
  await expect(page.locator(".case-film-video")).toHaveAttribute("aria-describedby", /.+/);

  if (!isMobile) {
    // Split hero: the film sits to the right of the summary, and the page still fits the first screen.
    const intro = (await page.locator(".case-intro").boundingBox())!;
    const box = (await film.boundingBox())!;
    expect(box.x).toBeGreaterThan(intro.x + intro.width);
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  }

  // Chapters seek the film and follow playback.
  const chapters = page.getByRole("list", { name: "Film chapters" }).getByRole("button");
  await expect(chapters).toHaveText(["1 Landing", "2 Sign in", "3 Traveler profile", "4 Plan with AI", "5 Itinerary"]);
  await chapters.nth(3).click();
  await expect(chapters.nth(3)).toHaveAttribute("aria-current", "step");
  expect((await filmState(page, video)).time).toBeGreaterThanOrEqual(12);
  await page.keyboard.press("ArrowRight");
  await expect(chapters.nth(4)).toBeFocused();
  await expect(chapters.nth(4)).toHaveAttribute("aria-current", "step");

  // Pause sticks.
  await film.getByRole("button", { name: "Pause film" }).click();
  await expect.poll(async () => (await filmState(page, video)).paused).toBe(true);
  await page.waitForTimeout(600);
  expect((await filmState(page, video)).paused).toBe(true);
  await film.getByRole("button", { name: "Play film" }).click();
  await expect.poll(async () => (await filmState(page, video)).paused).toBe(false);

  // Full-size view in an in-page dialog; focus returns to the trigger.
  const expand = film.getByRole("button", { name: "Expand film" });
  await expand.click();
  const dialog = page.getByRole("dialog", { name: "Tourly Yours walkthrough film" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("video")).toHaveAttribute("controls", "");
  await expect(dialog.getByRole("button", { name: /Close/ })).toBeFocused();
  expect((await filmState(page, video)).paused).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(expand).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("reduced motion shows the film poster until the visitor presses Play", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/projects/tourly-yours");
  const video = ".case-film-video";
  await page.waitForTimeout(1200);
  expect((await filmState(page, video)).paused).toBe(true);
  await page.locator(".case-film").getByRole("button", { name: "Play film" }).click();
  await expect.poll(async () => (await filmState(page, video)).paused).toBe(false);
});

test("home preview plays the film in view and links to the case study", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("#featured-work");
  const video = "#featured-work .project-preview-video";
  await expect(section.locator(".project-preview-step")).toHaveCount(0);
  await section.evaluate((element) => {
    document.documentElement.style.scrollBehavior = "auto";
    element.scrollIntoView({ block: "center", behavior: "instant" });
  });
  // Let the media reveal finish first: mid-slide the stage can dip below the 60% in-view line,
  // which briefly pauses autoplay and flips the button to "Play" under the click.
  const stageTop = () => section.locator(".project-preview-stage").evaluate((element) => element.getBoundingClientRect().top);
  await expect
    .poll(async () => {
      const a = await stageTop();
      await page.waitForTimeout(80);
      return a === (await stageTop());
    })
    .toBe(true);
  await expect.poll(async () => (await filmState(page, video)).paused).toBe(false);
  // No corner pill: the film itself is the Pause/Play control, and only the CTA is a link.
  await expect(section.locator(".project-preview-controls")).toHaveCount(0);
  const stage = section.locator(".project-preview-stage");
  await expect(stage.getByRole("link")).toHaveCount(1);
  const link = stage.getByRole("link", { name: /View the full Tourly Yours capstone project/ });
  await stage.getByRole("button", { name: "Pause film" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(async () => (await filmState(page, video)).paused).toBe(true);
  // A pause icon flashes in the centre, then clears so the film is unobstructed.
  await expect(section.locator('.project-film-flash[data-flash="on"]')).toHaveCount(1);
  await expect(section.locator(".project-film-flash")).toHaveCount(0, { timeout: 3000 });
  await stage.getByRole("button", { name: "Play film" }).click();
  await expect.poll(async () => (await filmState(page, video)).paused).toBe(false);
  await stage.getByRole("button", { name: "Pause film" }).click();
  // Scrolled away, it stays paused; the CTA opens the case study.
  await page.evaluate(() => window.scrollTo(0, 0));
  expect((await filmState(page, video)).paused).toBe(true);
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(page).toHaveURL(/\/projects\/tourly-yours$/);
});

test("reduced motion: the Home film waits behind a Play badge until pressed", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const stage = page.locator("#featured-work .project-preview-stage");
  await stage.scrollIntoViewIfNeeded();
  await expect(stage.locator('.project-film-flash[data-cue="play"]')).toBeVisible();
  expect((await filmState(page, "#featured-work .project-preview-video")).paused).toBe(true);
  await stage.getByRole("button", { name: "Play film" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(async () => (await filmState(page, "#featured-work .project-preview-video")).paused).toBe(false);
  await expect(stage.locator('.project-film-flash[data-cue="play"]')).toHaveCount(0);
});

test("featured capstone forms one complete desktop frame and a clean mobile stack", async ({ page }) => {
  await page.goto("/");
  const viewport = page.viewportSize();
  const section = page.locator("#featured-work");
  const preview = section.locator(".project-preview-media");
  const heading = page.locator("#featured-title");
  const action = preview.locator(".project-preview-action");
  await section.evaluate((element) => {
    // Measure the settled position, not a frame mid smooth-scroll.
    document.documentElement.style.scrollBehavior = "auto";
    element.scrollIntoView({ block: "start", behavior: "instant" });
  });
  const sectionBounds = await section.boundingBox();
  const previewBounds = await preview.boundingBox();
  expect(viewport).not.toBeNull();
  expect(sectionBounds).not.toBeNull();
  expect(previewBounds).not.toBeNull();
  await expect(heading).toContainText("Tourly");
  await expect(heading).toContainText("Yours");
  await expect(section.getByText("Capstone client", { exact: true })).toHaveCount(0);
  await expect(section.getByText("Capstone project for Jazgot Tour Services · 2025–2026", { exact: true })).toBeVisible();
  await expect(section.locator(".feature-role")).toHaveCSS("border-left-width", "0px");
  await expect(section.getByText(/Jazgot Tour Services · 2025–2026/)).toBeVisible();
  await expect(section.getByRole("link", { name: /Jazgot Tour Services/ })).toHaveCount(0);
  await expect(section.getByText(/community-driven web and mobile tourism platform for CALABARZON/i)).toBeVisible();
  await expect(section.getByText("My role", { exact: true })).toBeVisible();
  await expect(section.getByText(/I built the complete React web app and the Laravel backend/i)).toBeVisible();
  // No big-number metric strip (8 core modules, 4 user roles, 2 applications) under the project.
  await expect(section.getByText("Core modules", { exact: true })).toHaveCount(0);
  await expect(section.getByText("Featured project", { exact: true })).toHaveCount(0);
  await expect(section.locator(".feature-client")).toContainText("Capstone project for Jazgot Tour Services");
  await expect(section.getByText("Product · Engineering · Systems", { exact: true })).toHaveCount(0);
  await expect(section.getByText("Selected work · 01", { exact: true })).toHaveCount(0);
  await expect(section.getByText("One project. The full story.", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/TourlyYours: A Web and Mobile Community-Driven Platform/i)).toHaveCount(0);
  await expect(action).toContainText("View capstone project");
  await expect(section.locator(".feature-frame")).toHaveCSS("opacity", "1");
  await expect(section.locator(".feature-summary")).toHaveCSS("opacity", "1");
  await expect(section.locator(".feature-system-facts")).toHaveCount(0);
  await expect(section.locator('[class*="crt-"]')).toHaveCount(0);
  if (viewport && sectionBounds && previewBounds) {
    expect(previewBounds.x).toBeGreaterThanOrEqual(sectionBounds.x);
    expect(previewBounds.x + previewBounds.width).toBeLessThanOrEqual(sectionBounds.x + sectionBounds.width + 1);
    if (viewport.width > 900) {
      const verticalOverflow = await section.evaluate((element) => element.scrollHeight - element.clientHeight);
      // Fills the screen below the sticky header, whatever its height.
      const headerHeight = await page.locator(".site-header").evaluate((el) => el.getBoundingClientRect().height);
      expect(sectionBounds.height).toBeLessThanOrEqual(viewport.height - headerHeight + 1);
      expect(sectionBounds.y).toBeGreaterThanOrEqual(headerHeight - 1);
      expect(sectionBounds.y + sectionBounds.height).toBeLessThanOrEqual(viewport.height + 1);
      expect(verticalOverflow).toBeLessThanOrEqual(1);
    }
  }
});

test("projects index uses the clean project preview", async ({ page }) => {
  await page.goto("/projects");
  const preview = page.getByRole("link", { name: /View the full Tourly Yours capstone project/ });
  await expect(preview).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "What I've built." })).toBeVisible();
  await expect(page.locator(".projects-hero .page-description")).toHaveText("The projects I've built, the decisions behind them, and how the pieces fit together.");
  await expect(page.getByText(/Less work shown/i)).toHaveCount(0);
  await expect(page.getByText(/One academic project receives/i)).toHaveCount(0);
  await expect(preview.locator(".project-preview-image").first()).toHaveAttribute("alt", /Tourly Yours landing page/i);
  // Screen names are checked in order by the arrows test; here just the two arrow buttons.
  await expect(page.locator(".project-card .project-preview-step")).toHaveCount(2);
  await expect(page.locator('[class*="crt-"]')).toHaveCount(0);
});

test("projects entry is a one-screen card with facts beside the preview", async ({ page, isMobile }) => {
  await page.goto("/projects");
  const card = page.locator(".project-card");
  const facts = card.locator(".project-card-facts");
  for (const label of ["Role", "Period", "Team", "Status", "Stack"]) {
    await expect(facts.locator("dt", { hasText: label })).toHaveCount(1);
  }
  await expect(facts).toContainText("React");
  await expect(facts).toContainText("Laravel");
  await expect(facts).not.toContainText("React 19");
  // The full stack is visible at once: it wraps, with no sideways scroll or fade.
  const stack = card.locator(".project-card-stack");
  await expect(stack.locator("li")).toHaveCount(15);
  const clipped = await stack.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return [...element.querySelectorAll("li")].filter((item) => item.getBoundingClientRect().right > box.right + 1).length;
  });
  expect(clipped).toBe(0);
  expect(await stack.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await expect(card.locator(".stack-scroller")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(card.getByRole("link", { name: /Read the case study/ })).toHaveAttribute("href", "/projects/tourly-yours");
  await expect(card.getByText(/Private, client-owned repository/)).toHaveCount(0);
  for (const label of await card.locator(".project-card-copy > .micro-label, .project-card-facts dt").all()) {
    await expect(label).toHaveCSS("filter", "none");
  }
  if (isMobile) return;
  // Desktop: fits within one screen, with the preview to the right of the copy.
  const viewport = page.viewportSize();
  const cardBox = await card.boundingBox();
  const copy = await card.locator(".project-card-copy").boundingBox();
  const preview = await card.locator(".project-preview").boundingBox();
  expect(cardBox!.height).toBeLessThanOrEqual(viewport!.height);
  expect(preview!.x).toBeGreaterThan(copy!.x + copy!.width);
});

// The screenshot carousel lives on /projects; Home plays the product film (2026-12-09).
const currentScreen = (page: Page) => page.locator(".project-card .project-preview-name").textContent();

const SCREENS = ["Landing", "Sign in", "Traveler profile", "Dashboard", "Plan with AI", "Itinerary"];

test("preview arrows switch screens without leaving the page", async ({ page }) => {
  // The picker only shows where the /projects card sits side by side (stacked cards hide it).
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/projects");
  const controls = page.getByRole("group", { name: "Choose a screen to preview" }).first();
  await controls.scrollIntoViewIfNeeded();
  // ← 01/06 Landing → (user decision, 2026-12-12): two arrow buttons, no dots.
  await expect(controls.getByRole("button")).toHaveCount(2);
  const previous = controls.getByRole("button", { name: "Previous screen" });
  const next = controls.getByRole("button", { name: "Next screen" });
  await expect(page.locator(".project-card .project-preview-dot")).toHaveCount(0);

  // Hovering the pill pauses autoplay, so the walk below is deterministic from wherever it is.
  await controls.hover();
  const start = SCREENS.indexOf((await currentScreen(page)) ?? "");
  expect(start).toBeGreaterThanOrEqual(0);
  for (let step = 1; step <= SCREENS.length; step += 1) {
    await next.click();
    await expect.poll(() => currentScreen(page)).toBe(SCREENS[(start + step) % SCREENS.length]);
  }
  await expect(page).toHaveURL(/\/projects$/);

  // Walk to Dashboard and check the counter and image.
  for (let guard = 0; guard < SCREENS.length && (await currentScreen(page)) !== "Dashboard"; guard += 1) await next.click();
  await expect.poll(() => currentScreen(page)).toBe("Dashboard");
  await expect(page.locator(".project-card .project-preview-image").last()).toHaveAttribute("alt", /traveler dashboard/i);
  await expect(controls.locator(".project-preview-count")).toHaveText("4/ of 6");

  await previous.click();
  await expect.poll(() => currentScreen(page)).toBe("Traveler profile");

  // Left/Right keys on a focused arrow move too, and focus stays put.
  await next.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => currentScreen(page)).toBe("Dashboard");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => currentScreen(page)).toBe("Traveler profile");
  await expect(next).toBeFocused();
});

test("preview image still opens the case study", async ({ page }) => {
  // /projects: the carousel screenshot is a link to the case study.
  await page.goto("/projects");
  const preview = page.locator(".project-card a.project-preview-media").first();
  await preview.scrollIntoViewIfNeeded();
  await preview.click({ position: { x: 200, y: 80 } });
  await expect(page).toHaveURL(/\/projects\/tourly-yours$/);
  // Home: the film is the pause control, so the CTA pill is the way in.
  await page.goto("/");
  const cta = page.locator("#featured-work").getByRole("link", { name: /View the full Tourly Yours capstone project/ });
  await cta.scrollIntoViewIfNeeded();
  await cta.click();
  await expect(page).toHaveURL(/\/projects\/tourly-yours$/);
});

test("preview autoplays in view, pauses on hover, and stops after a manual choice", async ({ page, isMobile }) => {
  test.skip(isMobile, "Hover pause is a fine-pointer interaction.");
  await page.goto("/projects");
  const preview = page.locator(".project-card").getByRole("link", { name: /View the full Tourly Yours capstone project/ });
  const stage = page.locator(".project-card .project-preview-stage");
  const action = preview.locator(".project-preview-action");
  await preview.evaluate((element) => {
    document.documentElement.style.scrollBehavior = "auto";
    element.scrollIntoView({ block: "center" });
  });
  await page.mouse.move(2, 2);

  // Autoplay without hovering.
  await expect.poll(() => currentScreen(page), { timeout: 4500 }).not.toBe("Landing");

  // Hovering the image pauses autoplay, does not float the card, and does not light the CTA.
  const box = await preview.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.3);
  const pausedOn = await currentScreen(page);
  await page.waitForTimeout(3600);
  await expect.poll(() => currentScreen(page)).toBe(pausedOn);
  await expect(stage).toHaveCSS("transform", "none");
  await expect(action).not.toHaveCSS("background-color", "rgb(242, 241, 237)");

  // Only the CTA itself lights up.
  await action.hover();
  await expect(action).toHaveCSS("background-color", "rgb(242, 241, 237)");

  // A manual choice stops autoplay even after the mouse leaves.
  const controls = page.getByRole("group", { name: "Choose a screen to preview" }).first();
  await controls.getByRole("button", { name: "Next screen" }).click();
  const chosen = await currentScreen(page);
  await page.mouse.move(2, 2);
  await page.waitForTimeout(3600);
  await expect.poll(() => currentScreen(page)).toBe(chosen);
});

test("preview label and CTA text are crisp", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#featured-work .project-preview-action")).toHaveCSS("text-shadow", "none");
  await page.goto("/projects");
  await expect(page.locator(".project-preview-label").first()).toHaveCSS("text-shadow", "none");
  await expect(page.locator(".project-preview-action").first()).toHaveCSS("text-shadow", "none");
});

test("phones show the whole film with the CTA below it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Home shows the 16:9 film; /projects shows the 3200×1814 screenshots.
  // /projects on phones has no picker or pill (user decision, 2026-12-12); see the stacked-card test.
  for (const [path, media, ratio] of [["/", ".project-preview-video", 16 / 9]] as const) {
    await page.goto(path);
    const stage = page.locator(".project-preview-stage").first();
    await stage.scrollIntoViewIfNeeded();
    // Measured in one pass so the scroll-reveal transform can't shift boxes between reads.
    const { frame, image, controls, action } = await stage.evaluate((el, mediaSelector) => {
      const r = (selector: string) => {
        const { x, y, width, height } = el.querySelector(selector)!.getBoundingClientRect();
        return { x, y, width, height };
      };
      return {
        frame: r(".project-preview-frame"),
        image: r(mediaSelector),
        controls: el.querySelector(".project-preview-controls") ? r(".project-preview-controls") : null,
        action: r(".project-preview-action"),
      };
    }, media);
    // Native ratio, so object-fit: cover crops nothing.
    expect(frame.width / frame.height).toBeCloseTo(ratio, 1);
    expect(image.width / image.height).toBeCloseTo(ratio, 1);
    // Both pills sit below the screenshot, never over it, and never over each other.
    expect(action.y).toBeGreaterThanOrEqual(frame.y + frame.height);
    // Home's film has no picker (the film itself pauses); the carousel stacks its picker above the CTA.
    if (path === "/") expect(controls).toBeNull();
    if (controls) {
      expect(controls.y).toBeGreaterThanOrEqual(frame.y + frame.height);
      expect(controls.y + controls.height <= action.y || controls.x + controls.width < action.x).toBe(true);
    }
    expect(action.x + action.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
  }
  // On the light canvas the CTA uses the theme ink, not white-on-glass.
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await expect(page.locator(".project-preview-action").first()).toHaveCSS("color", "rgb(10, 10, 10)");
});

test("dashboard slide uses the short Dashboard label", async ({ page }) => {
  await page.goto("/projects");
  // The fourth screen's pill label is the short "Dashboard" (walked to by the arrows test).
  await page.setViewportSize({ width: 1280, height: 800 });
  const controls = page.getByRole("group", { name: "Choose a screen to preview" }).first();
  await controls.scrollIntoViewIfNeeded();
  await controls.hover();
  for (let guard = 0; guard < 6 && (await currentScreen(page)) !== "Dashboard"; guard += 1) {
    await controls.getByRole("button", { name: "Next screen" }).click();
  }
  await expect.poll(() => currentScreen(page)).toBe("Dashboard");
  await expect(controls.locator(".project-preview-count")).toHaveText("4/ of 6");
});

test("the stacked preview card hides its picker and does not autoplay (WCAG 2.2.2)", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Covered for desktop by the in-view autoplay test.");
  await page.goto("/projects");
  const preview = page.getByRole("link", { name: /View the full Tourly Yours capstone project/ });
  await preview.evaluate((element) => {
    document.documentElement.style.scrollBehavior = "auto";
    element.scrollIntoView({ block: "center" });
  });
  await expect(page.locator(".project-card .project-preview-controls")).toBeHidden();
  await expect(page.locator(".project-card .project-preview-stage")).toHaveAttribute("data-playing", "false");
  // Longer than two autoplay intervals: the screen must not change on its own.
  await page.waitForTimeout(7000);
  expect(await currentScreen(page)).toBe("Landing");
});

test("footer reveals at the end of the page (closing VENTURA word removed for now)", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  for (const item of await page.locator(".footer-grid [data-reveal]").all()) {
    await expect(item).toHaveCSS("opacity", "1");
  }
  // Removed at the user's request (2026-12-07). Restoring it: see HANDOFF.md.
  await expect(page.locator(".footer-word")).toHaveCount(0);
});

test("footer: curtain reveal in the other theme's colours", async ({ page }) => {
  await page.goto("/credentials");
  const footer = page.locator(".site-footer");
  // The content is an opaque layer above the footer, which sticks to the bottom underneath.
  await expect(page.locator("main")).toHaveCSS("z-index", "1");
  await expect(footer).toHaveAttribute("data-reveal", "on");
  await expect(footer).toHaveCSS("position", "sticky");
  await expect(footer).toHaveAttribute("data-line-reveal", "off");

  // Inverted: the footer wears the other theme in both themes.
  const colours = () =>
    page.evaluate(() => ({
      page: getComputedStyle(document.querySelector("main")!).backgroundColor,
      footer: getComputedStyle(document.querySelector(".site-footer")!).backgroundColor,
    }));
  const dark = await colours();
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
  const light = await colours();
  expect(dark.footer).toBe(light.page);
  expect(light.footer).toBe(dark.page);

  // At the end of the page the footer's links are on top and usable.
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  const link = footer.getByRole("link", { name: "LinkedIn" });
  const box = await link.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    const hit = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest("a")?.getAttribute("href") ?? "",
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    );
    expect(hit).toBe(await link.getAttribute("href"));
  }
});

test("phone hero kicker is one left-aligned line above the name", async ({ page }) => {
  const viewport = page.viewportSize();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const kicker = page.locator(".hero-kicker");
    await expect(kicker.locator(".hero-location-short")).toBeVisible();
    await expect(kicker.locator(".hero-location-full")).toBeHidden();
    await expect(kicker.locator(".hero-kicker-sep")).toBeVisible();
    const box = await kicker.boundingBox();
    const name = await page.locator(".hero-name").boundingBox();
    const lineHeight = await kicker.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect(box && name).toBeTruthy();
    expect(box!.height, `one line at ${width}px`).toBeLessThan(lineHeight * 2);
    expect(Math.abs(box!.x - name!.x)).toBeLessThanOrEqual(2);
    expect(name!.y - (box!.y + box!.height)).toBeLessThanOrEqual(40);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator(".hero-location-full")).toHaveText("Metro Manila, Philippines");
  await expect(page.locator(".hero-location-short")).toBeHidden();
  await expect(page.locator(".hero-kicker-sep")).toBeHidden();
  if (viewport) await page.setViewportSize(viewport);
});

test("hero shows social links directly", async ({ page }) => {
  await page.goto("/");
  const row = page.getByRole("list", { name: "Elsewhere" });
  await expect(row).toBeVisible();
  await expect(row.getByRole("link", { name: /LinkedIn/ })).toHaveAttribute("href", "https://www.linkedin.com/in/johanne-jamieson-ventura/");
  await expect(row.getByRole("link", { name: /GitHub/ })).toHaveAttribute("href", "https://github.com/notblinkzzz");
  await expect(row.getByRole("link", { name: /Instagram/ })).toHaveAttribute("href", "https://www.instagram.com/jamie.ventura/");
  await expect(row.getByRole("button", { name: /Copy email address johannejamieson\.ventura@gmail\.com/ }).locator(".copy-email-text")).toHaveText("Email");
});

for (const width of [1280, 1440]) {
  test(`hero name does not overlap the portrait at ${width}px`, async ({ page, isMobile }) => {
    test.skip(isMobile, "Side-by-side hero is desktop only.");
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const name = await page.locator(".hero-name").evaluate((element) =>
      Math.max(...Array.from(element.children).map((child) => {
        const range = document.createRange();
        range.selectNodeContents(child);
        return range.getBoundingClientRect().right;
      })),
    );
    const portrait = await page.locator(".portrait-frame").boundingBox();
    expect(portrait).not.toBeNull();
    if (portrait) expect(name).toBeLessThanOrEqual(portrait.x);
  });
}

test("Home closes with a shimmering 'Got something worth building?' wall", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const wall = page.locator(".shimmer-wall");
  // Only "Let's talk" links to Contact; the wall itself is no link. Up to 900px it closes the last row at
  // the right; wider, it stands big on the right of the rows and the small one is hidden.
  const wide = (page.viewportSize()?.width ?? 0) > 900;
  await expect(wall).not.toHaveAttribute("href", /.*/);
  const cta = wall.getByRole("link");
  await expect(cta).toHaveCount(1);
  await expect(cta).toHaveAttribute("href", "/contact");
  await expect(cta).toHaveAccessibleName("Got something worth building? Let's talk");
  await expect(cta).toHaveText(/Let's talk/);
  await expect(cta).toHaveClass(wide ? /shimmer-cta-big/ : /^shimmer-cta$/);
  if (wide) {
    const [rows, big] = await page.evaluate(() =>
      [".shimmer-text > .shimmer-rows", ".shimmer-text > .shimmer-cta-big"].map((s) => {
        const r = document.querySelector(s)!.getBoundingClientRect();
        return { left: r.left, right: r.right, mid: r.top + r.height / 2 };
      }),
    );
    expect(big.left).toBeGreaterThanOrEqual(rows.right);
    expect(Math.abs(big.mid - rows.mid)).toBeLessThanOrEqual(4);
  } else {
    await expect(wall.locator(".shimmer-text > .shimmer-rows > .shimmer-row").last().locator("a.shimmer-cta")).toHaveText(/Let's talk/);
  }
  await expect(wall.locator(".shimmer-arrow")).toHaveCount(0);
  // The repeats and the lit copy are decoration, hidden from assistive tech.
  await expect(wall.locator(".shimmer-window")).toHaveAttribute("aria-hidden", "true");
  await expect(wall.locator(".shimmer-text > .shimmer-rows > .shimmer-row:not(.shimmer-row--end)")).toHaveCount(3);
  for (const row of await wall.locator(".shimmer-text > .shimmer-rows > .shimmer-row:not(.shimmer-row--end)").all()) {
    await expect(row).toHaveAttribute("aria-hidden", "true");
  }
  await expect(wall.locator(".shimmer-text > .shimmer-rows .shimmer-row")).toHaveCount(4);
  // The old panel is gone: no second "Start a conversation" pill, no "useful" marker.
  await expect(page.locator(".home-contact-band, .marker-word")).toHaveCount(0);

  const sweep = wall.locator(".shimmer-window");
  await expect(sweep).toHaveCSS("animation-play-state", "paused");
  await wall.scrollIntoViewIfNeeded();
  await expect(sweep).toHaveCSS("animation-name", "shimmer-window");
  await expect(sweep).toHaveCSS("animation-play-state", "running");
  // It sweeps once, not in a loop.
  await expect(sweep).toHaveCSS("animation-iteration-count", "1");
  // One word per row lights as the first sweep passes and stays lit (ink, not the grey rows); they step
  // down the rows left to right and read the sentence. "building?" sits one grey sentence before
  // "Let's talk" where there's room (desktop), or runs straight into it (phones).
  const lit = wall.locator(".shimmer-text > .shimmer-rows .shimmer-word[data-lit]");
  await expect(lit).toHaveText(["Got", "something", "worth", "building?"]);
  const lefts = await lit.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().left));
  for (let i = 1; i < lefts.length; i += 1) expect(lefts[i]).toBeGreaterThan(lefts[i - 1]);
  // "building?" ends at the rows' end (the small "Let's talk", or the clip edge on wide screens) or one
  // grey sentence before it.
  const [gap, copyWidth] = await page.evaluate((wide) => [
    (wide
      ? document.querySelector(".shimmer-text > .shimmer-rows .shimmer-clip")!.getBoundingClientRect().right
      : document.querySelector(".shimmer-text > .shimmer-rows .shimmer-cta")!.getBoundingClientRect().left) -
      document.querySelector(".shimmer-text > .shimmer-rows .shimmer-word[data-word='3'][data-lit]")!.getBoundingClientRect().right,
    document.querySelector(".shimmer-text > .shimmer-rows .shimmer-run")!.firstElementChild!.getBoundingClientRect().width,
  ], wide);
  expect(Math.min(Math.abs(gap), Math.abs(gap - copyWidth))).toBeLessThanOrEqual(2);
  const ink = await page.evaluate(() => getComputedStyle(document.querySelector(".shimmer-lit .shimmer-rows")!).color);
  for (const worth of await lit.all()) {
    await expect.poll(() => worth.evaluate((el) => getComputedStyle(el).color), { timeout: 12000 }).toBe(ink);
  }
  // Wider screens: the same sweep carries on over the big "Let's talk", grey until the light reaches it;
  // each letter (and the arrow) lights as the light passes it, left to right, and stays lit. Its lit
  // copy sits exactly over it.
  if (wide) {
    const letters = cta.locator(".shimmer-letter[data-lit]");
    await expect(letters).toHaveCount("Let's talk".length + 1);
    const delays = await page.evaluate(() =>
      [".shimmer-text > .shimmer-rows .shimmer-word[data-word='3'][data-lit]", ".shimmer-text > .shimmer-cta-big .shimmer-letter[data-lit]"]
        .flatMap((s) => Array.from(document.querySelectorAll(s)))
        .map((el) => parseFloat(getComputedStyle(el).getPropertyValue("--worth-delay"))),
    );
    for (let i = 1; i < delays.length; i += 1) expect(delays[i]).toBeGreaterThanOrEqual(delays[i - 1]);
    for (const letter of await letters.all()) {
      await expect.poll(() => letter.evaluate((el) => getComputedStyle(el).color), { timeout: 12000 }).toBe(ink);
    }
    const offset = await page.evaluate(() => {
      const a = document.querySelector(".shimmer-text > .shimmer-cta-big")!.getBoundingClientRect();
      const b = document.querySelector(".shimmer-lit > .shimmer-cta-big")!.getBoundingClientRect();
      return Math.abs(a.top - b.top);
    });
    expect(offset).toBeLessThanOrEqual(1);
  }
  const box = (await wall.boundingBox())!;
  for (const worth of await lit.all()) {
    const word = (await worth.boundingBox())!;
    expect(word.x).toBeGreaterThanOrEqual(box.x);
    expect(word.x + word.width).toBeLessThanOrEqual(box.x + box.width);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);

  // Off screen the sweep pauses.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(sweep).toHaveCSS("animation-play-state", "paused");

  // A click on the repeats stays on Home; only "Let's talk" goes to Contact.
  await wall.scrollIntoViewIfNeeded();
  const wallBox = (await wall.boundingBox())!;
  await page.mouse.click(wallBox.x + wallBox.width * 0.3, wallBox.y + wallBox.height * 0.3);
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/\/$/);
  await cta.click();
  await expect(page).toHaveURL(/\/contact$/);
});

test("reduced motion rests the shimmer wall with its sentence lit", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const wall = page.locator(".shimmer-wall");
  await wall.scrollIntoViewIfNeeded();
  await expect(wall.locator(".shimmer-window")).toBeHidden();
  const ink = await page.evaluate(() => getComputedStyle(document.querySelector(".shimmer-lit .shimmer-rows")!).color);
  const lit = wall.locator(".shimmer-text > .shimmer-rows .shimmer-word[data-lit]");
  await expect(lit).toHaveCount(4);
  for (const word of await lit.all()) await expect(word).toHaveCSS("color", ink);
});

test("key phrases on the About lead underline once they reveal", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/about");
  const phrases = page.locator(".page-intro .page-description .key-phrase");
  await expect(phrases).toHaveText(["full-stack developer", "eight industry certifications", "internship"]);
  await expect(page.locator(".page-intro .page-description")).toContainText(/^I'm a full-stack developer in Metro Manila/);
  // Even on the first screen (revealed during setup, with transitions off) the stroke draws.
  await expect(phrases.first()).toHaveCSS("animation-name", "key-draw");
  // Drawn: the page-colour cover over the stroke has shrunk to nothing, the stroke is full size.
  for (const phrase of await phrases.all()) {
    await expect.poll(() => phrase.evaluate((element) => getComputedStyle(element).backgroundSize), { timeout: 5000 }).toMatch(/^0% [\d.]+px, 100% [\d.]+px$/);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  // No mask anywhere: Safari masked a phrase that wrapped onto two lines away entirely (2026-12-10).
  // Phrases wrap like the text around them.
  for (const phrase of await phrases.all()) {
    await expect(phrase).toHaveCSS("mask-image", "none");
    await expect(phrase).not.toHaveCSS("white-space", "nowrap");
  }
});

test("the key-phrase stroke is drawn on, not stretched", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/about");
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => (a as CSSAnimation).animationName === "key-draw").length)).toBe(3);
  // Halfway through: the stroke keeps its full size while the page-colour cover, anchored right,
  // has shrunk to about half, so the stroke is uncovered left to right. No mask is involved.
  const midway = await page.evaluate(() => {
    const animation = document.getAnimations().find((a) => (a as CSSAnimation).animationName === "key-draw")!;
    animation.pause();
    const { delay, duration } = animation.effect!.getTiming();
    animation.currentTime = Number(delay) + Number(duration) / 2;
    const style = getComputedStyle((animation.effect as KeyframeEffect).target!);
    return { size: style.backgroundSize, position: style.backgroundPosition, mask: style.maskImage };
  });
  expect(midway.size).toMatch(/^\d+(\.\d+)?% [\d.]+px, 100% [\d.]+px$/);
  const covered = parseFloat(midway.size);
  expect(covered).toBeGreaterThan(20);
  expect(covered).toBeLessThan(80);
  expect(midway.position).toBe("100% 100%, 0px 100%");
  expect(midway.mask).toBe("none");
});

test("reduced motion shows the key-phrase underline without the draw", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/about");
  const phrase = page.locator(".page-intro .key-phrase").first();
  await expect(phrase).toHaveCSS("animation-name", "none");
  await expect.poll(() => phrase.evaluate((element) => getComputedStyle(element).backgroundSize)).toMatch(/^100% /);
});

test("the scroll cue's dash travels and its arrow bobs, both still under reduced motion", async ({ page }) => {
  const dashAnimation = () =>
    page.locator(".home-hero .scroll-cue-line").evaluate((element) => getComputedStyle(element, "::after").animationName);
  const arrow = page.locator(".home-hero .scroll-cue .icon");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  expect(await dashAnimation()).toBe("scroll-cue-dash");
  await expect(arrow).toHaveCSS("animation-name", "scroll-cue-bob");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await dashAnimation()).toBe("none");
  await expect(arrow).toHaveCSS("animation-name", "none");
});

test("footer section labels and links render crisp", async ({ page }) => {
  await page.goto("/");
  for (const label of await page.locator(".feature-kicker, .feature-role .micro-label, .stack-band-rail .micro-label").all()) {
    await expect(label).toHaveCSS("filter", "none");
    await expect(label).toHaveCSS("text-shadow", "none");
  }
  const labels = page.locator(".footer-label");
  await expect(labels).toHaveCount(2);
  for (const label of await labels.all()) {
    await expect(label).toHaveCSS("filter", "none");
    await expect(label).toHaveCSS("text-shadow", "none");
  }
  // Footer links render crisp on every device: no SVG grain filter (it cost frames while scrolling).
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect(page.locator(".site-footer a").first()).toHaveCSS("filter", "none");

  // About's section label ("Background") is crisp too.
  await page.goto("/about");
  const aboutLabels = page.locator(".about-grid .micro-label, .skills-section .micro-label");
  await expect(aboutLabels).toHaveCount(1);
  for (const label of await aboutLabels.all()) {
    await expect(label).toHaveCSS("filter", "none");
    await expect(label).toHaveCSS("text-shadow", "none");
  }
});

test("footer leads with availability, with social links beside it and no repeated menu", async ({ page }) => {
  await page.goto("/about");
  const footer = page.locator(".site-footer");
  await expect(footer.locator(".footer-status-line")).toHaveText("Open to internships and opportunities.");
  await expect(footer.getByRole("button", { name: /Copy email address/ })).toBeVisible();
  await expect(footer.getByRole("link", { name: /Back to top/ })).toBeVisible();
  await expect(footer.locator(".footer-meta p")).toContainText(String(new Date().getFullYear()));
  // No status dot: the label, statement and email share one left edge; the email shows a copy cue.
  await expect(footer.locator(".footer-status-dot")).toHaveCount(0);
  const labelBox = await footer.locator(".footer-status .micro-label").boundingBox();
  const lineBox = await footer.locator(".footer-status-line").boundingBox();
  expect(Math.abs(labelBox!.x - lineBox!.x)).toBeLessThanOrEqual(1);
  await expect(footer.locator(".footer-email svg.icon")).toHaveCount(1);
  const fontSize = await footer.locator(".footer-status-line").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  // Compact footer (user request, 2026-12-13): the lead line is still clearly larger than body text.
  expect(fontSize).toBeGreaterThanOrEqual(20);
  // The menu's links are not repeated in the footer (2026-12-14); only the social links remain.
  await expect(footer.locator("nav[aria-label='Footer navigation']")).toHaveCount(0);
  await expect(footer.locator(".footer-links a")).toHaveText(["LinkedIn", "GitHub", "Instagram"]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("display lettering receives the stronger grain treatment", async ({ page, isMobile }) => {
  await page.goto("/");
  // Every device: a static speckle texture on display type. Desktop adds rough edges (an SVG filter) only
  // once the heading has stopped moving; phones never filter. Body text is never filtered.
  // The heading itself never carries a filter once split; desktop roughens each word (its own GPU layer).
  await expect(page.locator(".hero-name")).toHaveCSS("filter", "none");
  await expect(page.locator(".hero-name .reveal-lw").first()).toHaveCSS("filter", isMobile ? "none" : 'url("#text-rough")');
  expect(await page.locator(".hero-name").evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage)).toContain("data:image/svg");
  await expect(page.locator(".hero-intro > p").first()).toHaveCSS("filter", "none");
  if (isMobile) await expect(page.locator(".hero-intro > p").first()).toHaveCSS("text-shadow", "none");
  await expect(page.getByRole("link", { name: /See my work/ })).toHaveCSS("filter", "none");
  await expect(page.getByRole("link", { name: /See my work/ })).toHaveCSS("text-shadow", "none");
  await expect(page.getByRole("link", { name: /Contact me/ })).toHaveCSS("filter", "none");
  await expect(page.getByRole("link", { name: /Contact me/ })).toHaveCSS("text-shadow", "none");
});

test("contact hero fits the screen and the email never breaks mid-word", async ({ page }) => {
  const viewport = page.viewportSize();
  for (const [width, height] of [[320, 640], [1280, 720], [viewport?.width ?? 1440, viewport?.height ?? 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/contact");
    const result = await page.evaluate(() => {
      const heading = document.querySelector(".contact-hero h1") as HTMLElement;
      const email = document.querySelector(".contact-email-copy") as HTMLElement;
      const text = email.querySelector(".copy-email-text") as HTMLElement;
      // Each rendered line of the address, as its own string.
      // The copy-feedback tag and icon sit outside the address's text and are left out.
      const isAddress = (node: Node) => !node.parentElement?.closest(".copy-email-tag");
      const rects: DOMRect[] = [];
      const addressWalker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
      while (addressWalker.nextNode()) {
        if (!isAddress(addressWalker.currentNode)) continue;
        const range = document.createRange();
        range.selectNodeContents(addressWalker.currentNode);
        rects.push(...[...range.getClientRects()].filter((rect) => rect.width > 1));
      }
      const tops = [...new Set(rects.map((rect) => Math.round(rect.top)))];
      const lines = tops.map((top) => {
        let line = "";
        const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode as Text;
          if (!isAddress(node)) continue;
          for (let i = 0; i < node.length; i += 1) {
            const r = document.createRange();
            r.setStart(node, i);
            r.setEnd(node, i + 1);
            if (Math.round(r.getBoundingClientRect().top) === top) line += node.data[i];
          }
        }
        return line;
      });
      const formHeading = document.querySelector("#contact-form-title .reveal-lw, #contact-form-title") as HTMLElement;
      const firstWord = heading.querySelector(".reveal-lw") ?? heading;
      return {
        lines,
        edges: [firstWord, email, formHeading].map((element) => Math.round(element.getBoundingClientRect().left)),
        hasLabel: Boolean(document.querySelector(".contact-email-label")),
        hasIcon: Boolean(email.closest("button")?.querySelector("svg.icon")),
        headingRight: heading.getBoundingClientRect().right,
        wordsRight: Math.max(...[...heading.querySelectorAll(".reveal-lw")].map((word) => word.getBoundingClientRect().right)),
        emailBottom: email.getBoundingClientRect().bottom,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(result.overflow, `no sideways scroll at ${width}px`).toBe(0);
    // Headline, email and the sections below share one left edge.
    for (const edge of result.edges) expect(Math.abs(edge - result.edges[0]), `left edges ${result.edges} at ${width}px`).toBeLessThanOrEqual(2);
    // No "click to copy" label: a copy icon beside the address signals it (user decision, 2026-12-12).
    expect(result.hasLabel).toBe(false);
    expect(result.hasIcon).toBe(true);
    // The headline says "Or send a message.", so no redundant "Message" label sits above it.
    await expect(page.locator(".contact-form-section > div > .micro-label")).toHaveCount(0);
    const fieldLabels = page.locator(".contact-form .form-field label");
    await expect(fieldLabels).toHaveText(["Name", "Email", "Message"]);
    for (const label of await fieldLabels.all()) {
      await expect(label).toHaveCSS("filter", "none");
      await expect(label).toHaveCSS("text-shadow", "none");
    }
    expect(result.wordsRight, `headline fits at ${width}px`).toBeLessThanOrEqual(width);
    expect(result.lines.join(""), `address intact at ${width}px`).toBe("johannejamieson.ventura@gmail.com");
    // One line, or split exactly before "@".
    expect(result.lines.length === 1 || result.lines[1].startsWith("@"), `clean break at ${width}px: ${result.lines.join(" | ")}`).toBe(true);
    if (width >= 1024) expect(result.emailBottom, `email above the fold at ${width}px`).toBeLessThanOrEqual(height);
  }
});

test("contact form sends through Formspree when configured (mocked, never a real submission)", async ({ page }) => {
  await page.goto("/contact");
  const submit = page.getByRole("button", { name: /Send message/ });
  test.skip(await submit.isDisabled(), "NEXT_PUBLIC_FORMSPREE_FORM_ID is not set");
  await expect(page.locator(".form-pending")).toHaveCount(0);
  await expect(page.locator("#form-privacy")).toHaveText("Formspree processes your name, email, and message so I can reply.");

  let status = 200;
  const posts: string[] = [];
  await page.route("https://formspree.io/**", async (route) => {
    posts.push(route.request().url());
    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ ok: status === 200 }) });
  });
  const fill = async () => {
    await page.fill("#name", "Test Visitor");
    await page.fill("#email", "visitor@example.com");
    await page.fill("#message", "Hello, this is an automated test message.");
  };

  await fill();
  await submit.click();
  await expect(page.locator("#form-status")).toHaveAttribute("data-status", "success");
  await expect(page.locator("#form-status")).toContainText("your message is on its way");
  await expect(page.locator("#name")).toHaveValue("");

  status = 500;
  await fill();
  await submit.click();
  await expect(page.locator("#form-status")).toHaveAttribute("data-status", "error");
  await expect(page.locator("#form-status")).toContainText("johannejamieson.ventura@gmail.com");
  expect(posts).toHaveLength(2);
  expect(posts[0]).toMatch(/^https:\/\/formspree\.io\/f\/\w+$/);
});

test("contact fields are boxes on phones and minimal lines on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/contact");
  const fields = page.locator(".contact-form .form-field input, .contact-form .form-field textarea");
  await expect(fields).toHaveCount(3);
  for (const field of await fields.all()) {
    await expect(field).toHaveCSS("border-top-width", "1px");
    await expect(field).toHaveCSS("border-left-width", "1px");
    await expect(field).toHaveCSS("border-top-left-radius", "2px");
    await expect(field).not.toHaveAttribute("placeholder", /.+/);
  }
  // Send message keeps its natural width, and the privacy note sits just under it.
  const submitBox = (await page.locator(".form-submit-row .button").boundingBox())!;
  const formBox = (await page.locator(".contact-form").boundingBox())!;
  const noteBox = (await page.locator(".privacy-note").boundingBox())!;
  expect(submitBox.width).toBeLessThan(formBox.width * 0.7);
  expect(noteBox.y - (submitBox.y + submitBox.height)).toBeLessThanOrEqual(24);

  await page.setViewportSize({ width: 1440, height: 900 });
  const isTouch = await page.evaluate(() => matchMedia("(hover: none) and (pointer: coarse)").matches);
  if (!isTouch) await expect(fields.first()).toHaveCSS("border-top-width", "0px");
});

test("unconfigured contact form is honest and disabled", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.locator(".contact-email-row").getByRole("button", { name: "Copy email address johannejamieson.ventura@gmail.com" })).toBeVisible();
  const submit = page.getByRole("button", { name: /Send message/ });
  test.skip(await submit.isEnabled(), "the form is configured; covered by the mocked submission test");
  await expect(submit).toBeDisabled();
  const pending = page.locator(".form-pending");
  await expect(pending).toContainText("The form is coming soon.");
  await expect(pending.getByRole("link")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /Or send a message/ })).toBeVisible();
  await expect(page.getByText(/when configured|Form activation pending/)).toHaveCount(0);
});

const certifications = [
  ["Cisco Certified Support Technician (CCST) Cybersecurity", "wEeCJ-48cp"],
  ["Microsoft Certified: Azure AI Fundamentals (AI-900)", "wvqzk-H9uQ"],
  ["Microsoft Certified: Azure Fundamentals (AZ-900)", "wvqKV-Fa44"],
  ["Microsoft Certified: Security, Compliance, and Identity Fundamentals (SC-900)", "wBsEa-2FmN"],
  ["IT Specialist – Artificial Intelligence", "n7B8-uTEm"],
  ["PMI Project Management Ready®", "waQpa-Fahz"],
  ["Cisco Certified Support Technician (CCST) Networking", "wLyCu-H9QR"],
  ["IT Specialist – Python", "uRzB-XMzH"],
] as const;

test("credentials list every verified certification with a verification code", async ({ page }) => {
  await page.goto("/credentials");
  const items = page.getByTestId("certification");
  await expect(items).toHaveCount(certifications.length);
  await expect(page.getByText(/No certifications have been supplied/)).toHaveCount(0);

  for (const [index, [title, code]] of certifications.entries()) {
    const item = items.nth(index);
    await expect(item.getByRole("heading", { level: 3 })).toHaveText(title);
    await expect(item.locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}$/);
    const verify = item.locator(".cert-code");
    await expect(verify).toContainText(code);
    await expect(verify).toHaveAttribute("href", "https://verify.certiport.com");
    await expect(verify).toHaveAttribute("rel", /noopener/);
    await expect(item.getByRole("button", { name: `View certificate: ${title}` })).toBeVisible();
    await expect(item.locator("img:visible")).toHaveCount(0);
  }
});

test("credentials education reads as one degree line with crisp labels", async ({ page }) => {
  await page.goto("/credentials");
  await expect(page.locator(".credential-program")).toHaveText(
    "Bachelor of Science in Information Technology, specializing in Web and Mobile Application.",
  );
  const facts = page.locator(".credential-facts dt");
  await expect(facts).toHaveText(["Expected graduation"]);
  await expect(page.locator(".credential-section > .micro-label, .cert-aside > .micro-label")).toHaveText(["Education", "Certifications"]);

  const crisp = page.locator(".credential-section > .micro-label, .cert-aside > .micro-label, .credential-facts dt, .credential-facts dd, .cert-verify-label");
  const styles = await crisp.evaluateAll((elements) =>
    elements.map((element) => {
      const own = getComputedStyle(element);
      const parent = getComputedStyle(element.parentElement as Element);
      return { filter: own.filter, shadow: own.textShadow, parentFilter: element.matches(".cert-verify-label") ? parent.filter : "none" };
    }),
  );
  expect(styles.length).toBeGreaterThan(3);
  for (const style of styles) expect(style).toEqual({ filter: "none", shadow: "none", parentFilter: "none" });
});

test("phone certifications stay compact: code and arrow share a line under the title", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/credentials");
  const items = await page.locator(".cert-item").evaluateAll((els) =>
    els.map((el) => {
      const r = (s: string) => {
        const { x, y, width, height, bottom } = el.querySelector(s)!.getBoundingClientRect();
        return { x, y, width, height, bottom };
      };
      const item = el.getBoundingClientRect();
      return { item: { right: item.right, height: item.height }, body: r(".cert-body"), code: r(".cert-code"), view: r(".cert-view") };
    }),
  );
  expect(items).toHaveLength(8);
  for (const { item, body, code, view } of items) {
    // Under the title, one line, nothing past the row's edge.
    expect(code.y).toBeGreaterThanOrEqual(body.bottom - 1);
    expect(Math.abs(code.y + code.height / 2 - (view.y + view.height / 2))).toBeLessThanOrEqual(8);
    expect(view.x + view.width).toBeLessThanOrEqual(item.right + 1);
    expect(item.height).toBeLessThan(160);
  }
});

test("certifications: heading and intro share the left column on desktop, stack above the list on phones", async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/credentials");
    const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
    const [label, heading, intro, list] = await Promise.all([
      box(".cert-aside .micro-label"), box("#certifications-title"), box(".cert-intro"), box(".cert-list"),
    ]);
    if (width > 900) {
      expect(heading.x + heading.width).toBeLessThanOrEqual(list.x);
      expect(intro.x + intro.width).toBeLessThanOrEqual(list.x);
      expect(Math.abs(label.y - list.y)).toBeLessThanOrEqual(4);
    } else {
      expect(intro.y + intro.height).toBeLessThanOrEqual(list.y);
    }
  }
  // The list no longer numbers its rows.
  const marker = await page.locator(".cert-item").first().evaluate((el) => getComputedStyle(el, "::before").content);
  expect(["none", "normal"]).toContain(marker);
});

test("certificate viewer opens, traps focus, closes on Escape, and restores focus", async ({ page }) => {
  await page.goto("/credentials");
  const trigger = page.getByRole("button", { name: "View certificate: IT Specialist – Python" });
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();

  const dialog = page.getByRole("dialog", { name: "IT Specialist – Python" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("img", { name: /Certificate for IT Specialist – Python/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Close/ })).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-dialog-open", "true");

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page.locator("html")).not.toHaveAttribute("data-dialog-open", "true");

  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: /Close/ }).click();
  await expect(dialog).toBeHidden();
});

test("reduced motion still autoplays and swipes the preview, and the arrows still work", async ({ page }) => {
  // The picker only shows where the /projects card sits side by side (stacked cards hide it).
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/projects");
  const preview = page.getByRole("link", { name: /View the full Tourly Yours capstone project/ });
  await preview.evaluate((element) => {
    document.documentElement.style.scrollBehavior = "auto";
    element.scrollIntoView({ block: "center" });
  });
  await page.mouse.move(2, 2);
  await expect.poll(() => currentScreen(page), { timeout: 4500 }).not.toBe("Landing");
  await expect(page.locator(".project-card .project-preview-stage")).toHaveCSS("transform", "none");
  const controls = page.getByRole("group", { name: "Choose a screen to preview" }).first();
  // Under reduced motion the Next arrow sits bright and still (no fill, no nudge) while autoplay runs.
  await expect(controls.locator(".project-preview-next-fill")).toHaveCSS("animation-name", "none");
  await expect(controls.locator(".project-preview-next")).toHaveCSS("animation-name", "none");
  const before = await currentScreen(page);
  await controls.getByRole("button", { name: "Next screen" }).click();
  await expect.poll(() => currentScreen(page)).not.toBe(before);
  // The swipe plays for everyone by the user's decision, including reduced motion.
  await controls.getByRole("button", { name: "Previous screen" }).click();
  await expect
    .poll(() => page.locator(".project-card .project-preview-slide").evaluateAll((elements) =>
      elements.some((element) => Math.abs(new DOMMatrix(getComputedStyle(element).transform).m41) > 1),
    ), { timeout: 2000, intervals: [16, 32, 50] })
    .toBe(true);
});

test("home shows the grouped tech stack between the hero and the project", async ({ page }) => {
  await page.goto("/");
  const band = page.locator(".stack-band");
  await expect(band.getByRole("heading", { name: "What I build with" })).toBeVisible();
  await expect(band.locator(".tech-stack-row")).toHaveCount(4);
  for (const label of ["Frontend", "Backend & APIs", "Data, cloud & tools", "Mobile & languages"]) {
    await expect(band.locator("dt", { hasText: label })).toBeVisible();
  }
  for (const item of ["React", "Laravel", "MySQL", "React Native"]) {
    await expect(band.getByText(item, { exact: true })).toBeVisible();
  }
  const order = await page.evaluate(() => {
    const hero = document.querySelector(".home-hero");
    const stack = document.querySelector(".stack-band");
    const featured = document.querySelector("#featured-work");
    if (!hero || !stack || !featured) return false;
    return Boolean(hero.compareDocumentPosition(stack) & Node.DOCUMENT_POSITION_FOLLOWING)
      && Boolean(stack.compareDocumentPosition(featured) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order).toBe(true);
  await expect(page.locator(".hero-intro > p").first()).toContainText("I build web apps end to end, from the React interface to the Laravel API behind it.");
});

test("about lists the grouped stack in first person", async ({ page }) => {
  await page.goto("/about");
  await expect(page.locator(".skills-section .tech-stack-row")).toHaveCount(4);
  await expect(page.getByText("Confirmed tools")).toHaveCount(0);
  await expect(page.getByText(/^010$/)).toHaveCount(0);
  // The build itself is spelled out on Home and the case study; About keeps it to one line and a link.
  await expect(page.getByText(/I built the complete React web app/)).toHaveCount(0);
  await expect(page.locator("#background").getByRole("link", { name: "The case study" })).toHaveAttribute("href", "/projects/tourly-yours");
});

test("contact form heading stays on two lines on desktop", async ({ page, isMobile }) => {
  test.skip(isMobile, "Desktop layout check.");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/contact");
  const heading = page.locator("#contact-form-title");
  await heading.scrollIntoViewIfNeeded();
  const { height, lineHeight } = await heading.evaluate((element) => {
    const style = getComputedStyle(element);
    return { height: element.getBoundingClientRect().height, lineHeight: parseFloat(style.lineHeight) };
  });
  expect(height).toBeLessThanOrEqual(lineHeight * 2.4);
});

test("case study uses first-person copy", async ({ page }) => {
  await page.goto("/projects/tourly-yours");
  await expect(page.getByRole("heading", { name: "What I built" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tech stack" })).toBeVisible();
  await expect(page.getByText(/the mobile app itself was built by my teammates/)).toBeVisible();
  await expect(page.getByText(/What is confirmed|Johanne-built|Contact Johanne/)).toHaveCount(0);
});

test("screen picker is a slim pill that never overlaps the CTA", async ({ page }) => {
  // The picker lives on the /projects carousel (Home's film has none).
  // The picker only shows where the /projects card sits side by side (stacked cards hide it).
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/projects");
  const controls = page.locator(".project-card .project-preview-controls");
  // Phones shorten the CTA to "View project" so it shares the picker's row.
  expect((await page.locator(".project-card .project-preview-action").innerText()).trim()).toMatch(
    /^View capstone project$/i,
  );
  await controls.evaluate((element) => {
    document.documentElement.style.scrollBehavior = "auto";
    element.scrollIntoView({ block: "center" });
  });
  // Measure both in one pass once the media reveal has settled (two readings a frame apart agree).
  const measure = () =>
    page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON() as DOMRect;
      return { pill: box(".project-card .project-preview-controls"), cta: box(".project-card .project-preview-action") };
    });
  await expect
    .poll(async () => {
      const a = await measure();
      await page.waitForTimeout(50);
      const b = await measure();
      return a.pill.y === b.pill.y && a.cta.y === b.cta.y;
    })
    .toBe(true);
  const { pill, cta } = await measure();
  expect(pill.height).toBeLessThanOrEqual(36);
  // The CTA is the picker's twin: same slim height, and on desktop the same bottom edge.
  expect(cta.height).toBeLessThanOrEqual(36);
  expect(Math.abs(cta.y + cta.height - (pill.y + pill.height))).toBeLessThanOrEqual(1);
  const overlaps = pill.x < cta.x + cta.width && cta.x < pill.x + pill.width && pill.y < cta.y + cta.height && cta.y < pill.y + pill.height;
  expect(overlaps).toBe(false);
  await expect(controls.locator(".project-preview-label")).toHaveCSS("text-shadow", "none");
  // ← 01/06 Landing →: the Next arrow is the autoplay timer, filling while the carousel plays.
  await page.mouse.move(2, 2);
  await expect(controls.locator(".project-preview-next-fill")).toHaveCSS("animation-name", "preview-arrow-fill");
  // Both arrows are at least 24px targets (WCAG 2.5.8).
  for (const button of await controls.getByRole("button").all()) {
    const box = await button.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(24);
    expect(box!.height).toBeGreaterThanOrEqual(24);
  }
});

test("content that left through the top comes back from above in reverse order", async ({ page, isMobile }) => {
  test.skip(isMobile, "Desktop scroll-direction check.");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/about");
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; });
  await expect(page.locator("html")).toHaveAttribute("data-reveal-ready", "true");
  const heading = page.locator("#background-title");
  const first = heading.locator(".reveal-lw").first();
  const last = heading.locator(".reveal-lw").last();
  await heading.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(last).toHaveAttribute("data-line", "in");

  // Scroll far below so the heading leaves through the top edge.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(first).toHaveAttribute("data-line", "out");
  await expect(first).toHaveAttribute("data-line-from", "above");
  // Poll: the line moves to its hidden (above) offset.
  await expect.poll(() => first.evaluate((element) => parseFloat(getComputedStyle(element).translate.split(" ")[1] ?? "0"))).toBeLessThan(0);

  // Jumping back reveals every line at once: they cascade bottom-up.
  await heading.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(first).toHaveAttribute("data-line", "in");
  const firstDelay = await first.evaluate((element) => parseFloat(getComputedStyle(element).transitionDelay));
  const lastDelay = await last.evaluate((element) => parseFloat(getComputedStyle(element).transitionDelay));
  expect(firstDelay).toBeGreaterThan(lastDelay);
});

test("copy uses CV naming, hyphenated title, and consistent role names", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".hero-kicker")).toContainText("Full-Stack Developer");
  await page.goto("/about");
  await expect(page.locator(".cv-section").getByRole("heading", { name: "One-page CV" })).toBeAttached();
  await expect(page.getByText("Résumé")).toHaveCount(0);
  await page.goto("/credentials");
  await expect(page.getByRole("heading", { level: 1, name: "Always learning. Always building." })).toBeVisible();
  await page.goto("/projects/tourly-yours");
  await expect(page.getByText(/service providers/)).toHaveCount(0);
});

test("preview screens swipe: next enters from the right, previous from the left", async ({ page, isMobile }) => {
  test.skip(isMobile, "Desktop direction check.");
  await page.goto("/projects");
  const controls = page.getByRole("group", { name: "Choose a screen to preview" }).first();
  await controls.evaluate((element) => {
    document.documentElement.style.scrollBehavior = "auto";
    element.scrollIntoView({ block: "center" });
  });
  const slideOffsets = () =>
    page.locator(".project-card .project-preview-slide").evaluateAll((elements) =>
      elements.map((element) => ({
        slide: element.getAttribute("data-slide"),
        x: new DOMMatrix(getComputedStyle(element).transform).m41,
      })),
    );

  // Hovering pauses autoplay; wait for any slide in flight to settle, then start from the current screen.
  await controls.hover();
  await expect.poll(async () => (await slideOffsets()).length).toBe(1);
  const from = (await slideOffsets())[0].slide;
  const to = String((Number(from) + 1) % 6);

  // Forward (Next): the incoming slide sits to the right, the outgoing to the left.
  await controls.getByRole("button", { name: "Next screen" }).click();
  await expect
    .poll(async () => {
      const offsets = await slideOffsets();
      const incoming = offsets.find((o) => o.slide === to);
      const outgoing = offsets.find((o) => o.slide === from);
      return Boolean(incoming && outgoing && incoming.x > 1 && outgoing.x < -1);
    }, { timeout: 2000, intervals: [16, 32, 50] })
    .toBe(true);
  await expect.poll(async () => (await slideOffsets()).length).toBe(1);

  // Backward (Previous): the incoming slide comes from the left.
  await controls.getByRole("button", { name: "Previous screen" }).click();
  await expect
    .poll(async () => {
      const incoming = (await slideOffsets()).find((o) => o.slide === from);
      return Boolean(incoming && incoming.x < -1);
    }, { timeout: 2000, intervals: [16, 32, 50] })
    .toBe(true);
});

test("reduced motion still plays the load ripple, and a click drops another", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const frame = page.locator(".portrait-frame");
  const ripple = frame.locator(".portrait-ripple");
  // On phones the photo starts below the fold; the first-view ripple waits until it is seen.
  await frame.scrollIntoViewIfNeeded();
  await expect(ripple).toHaveCount(1, { timeout: 5000 });
  // Dropped at the centre-right of the photo.
  const position = await frame.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const drop = element.querySelector<HTMLElement>(".portrait-ripple");
    return drop ? { x: parseFloat(drop.style.left) / bounds.width, y: parseFloat(drop.style.top) / bounds.height } : null;
  });
  expect(position?.x).toBeCloseTo(0.72, 2);
  expect(position?.y).toBeCloseTo(0.5, 2);
  await expect(ripple).toHaveCount(0, { timeout: 6000 });

  const box = await frame.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  await frame.click({ position: { x: box.width * 0.5, y: box.height * 0.3 } });
  await expect(ripple).toHaveCount(1);
});

test("clicking the portrait drops a water-droplet ripple, even with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const frame = page.locator(".portrait-frame");
  await waitForIntroRipple(page);
  await frame.click({ position: { x: 120, y: 140 } });
  const ripple = frame.locator(".portrait-ripple");
  await expect(ripple).toHaveCount(1);
  await expect(ripple.locator(".portrait-ripple-drop")).toHaveCount(1);
  await expect(ripple.locator(".portrait-ripple-ring")).toHaveCount(1);
  const left = await ripple.evaluate((element) => parseFloat(getComputedStyle(element).left));
  expect(Math.abs(left - 120)).toBeLessThan(2);
  await expect(ripple.locator(".portrait-ripple-ring").first()).toHaveCSS("animation-duration", "3.8s");
  await expect.poll(() => wavePixels(page), { timeout: 1500, intervals: [50, 100] }).toBeGreaterThan(0);
  // Where WebGL2 exists the photo is redrawn as rippling water (the CSS rings are the fallback).
  const webgl2 = await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"));
  if (webgl2) {
    await expect(frame).toHaveAttribute("data-water", "on");
    await expect(frame.locator(".portrait-water")).toHaveAttribute("aria-hidden", "true");
    await expect(frame.locator(".portrait-ripples")).toBeHidden();
  }
  // The ripple cleans itself up.
  await expect(ripple).toHaveCount(0, { timeout: 6000 });
});

test("redundant copy stays removed", async ({ page }) => {
  await page.goto("/projects/tourly-yours");
  await expect(page.getByRole("heading", { name: "What shipped" })).toHaveCount(0);
  await expect(page.locator(".case-caution")).toHaveCount(0);
  await expect(page.getByText(/The completed repository contains/)).toHaveCount(0);
  await page.goto("/about");
  await expect(page.locator(".about-grid").getByText("Open to internships and opportunities.")).toHaveCount(0);
  await expect(page.getByText("Working with", { exact: true })).toHaveCount(0);
  await expect(page.getByText("CV · PDF · One page")).toHaveCount(0);
  await page.goto("/credentials");
  await expect(page.getByText("Education · 01")).toHaveCount(0);
  await expect(page.getByText(/each with a verifiable certificate/)).toHaveCount(0);
  await page.goto("/projects");
  await expect(page.locator(".project-card-facts")).toContainText("Full-stack developer · web app and backend");
});

test("no Unicode arrows render as text; SVG icons are used instead", async ({ page }) => {
  for (const route of ["/", "/about", "/projects", "/projects/tourly-yours", "/credentials", "/contact", "/missing-page"]) {
    await page.goto(route);
    const arrows = await page.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const found: string[] = [];
      while (walker.nextNode()) {
        const text = walker.currentNode.textContent ?? "";
        if (/[←-⇿×]/.test(text)) found.push(text.trim());
      }
      return found;
    });
    expect(arrows, `arrow characters on ${route}`).toEqual([]);
  }
  await page.goto("/");
  await expect(page.locator(".hero-intro .button svg.icon")).toHaveCount(1);
  await expect(page.locator(".project-preview-action svg.icon").first()).toBeVisible();
});

test("rough edges show instantly on revealing words, drawn once per word, never on the moving heading", async ({ page, isMobile }) => {
  await page.goto("/");
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; });
  await expect(page.locator("html")).toHaveAttribute("data-reveal-ready", "true");
  const heading = page.locator("#featured-title");
  await heading.evaluate((element) => element.scrollIntoView({ block: "center" }));
  // The heading itself is never filtered once split: a filter there re-ran every frame while its words moved.
  // On desktop each word carries the rough edges from its first frame; the browser composites a moving
  // word as its own layer, so the reveal only moves and fades it. Phones never filter.
  const word = heading.locator(".reveal-lw").first();
  await expect(heading.locator("[data-lines]:not([data-settled='true'])")).not.toHaveCount(0);
  await expect(heading).toHaveCSS("filter", "none");
  await expect(word).toHaveCSS("filter", isMobile ? "none" : 'url("#text-rough")');
  await expect(heading.locator("[data-lines]:not([data-settled='true'])")).toHaveCount(0, { timeout: 4000 });
  await expect(heading).toHaveCSS("filter", "none");
  expect(await heading.evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage)).toContain("data:image/svg");
  // Body text is never filtered, and the old grain filters are gone.
  await expect(page.locator(".hero-intro > p").first()).toHaveCSS("filter", "none");
  const grained = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((el) => getComputedStyle(el).filter.includes("text-grain")).length);
  expect(grained).toBe(0);
  await expect(page.locator("#text-grain-strong, #text-grain-medium")).toHaveCount(0);
});

test("clicking Email copies the address and briefly shows a Copied tag", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Clipboard permissions are granted through Chromium.");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  const button = page.locator(".hero-social .copy-email");
  const label = button.locator(".copy-email-text");
  const tag = button.locator(".copy-email-tag");
  await expect(label).toHaveText("Email");
  await expect(tag).toHaveCSS("opacity", "0");
  await button.click();
  // The label stays; the tag fades in above it.
  await expect(label).toHaveText("Email");
  await expect(tag).toHaveText("Copied");
  await expect(tag).toHaveCSS("opacity", "1");
  await expect(page.getByRole("status").filter({ hasText: "Email address copied." })).toHaveCount(1);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("johannejamieson.ventura@gmail.com");
  // Fades back out after a brief moment.
  await expect(tag).toHaveCSS("opacity", "0", { timeout: 3000 });
});

test("every email reference copies instead of opening a mail app", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Clipboard permissions are granted through Chromium.");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  for (const route of ["/", "/about", "/contact", "/projects", "/credentials", "/projects/tourly-yours"]) {
    await page.goto(route);
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  }
  for (const [route, selector] of [["/contact", ".contact-email-row .copy-email"], ["/about", ".site-footer .copy-email"]] as const) {
    await page.goto(route);
    const button = page.locator(selector);
    const width = (await button.boundingBox())!.width;
    // The copy glyph morphs into a check: the tick draws in (dash offset 1 → 0) as the squares fade.
    const tick = button.locator(".copy-email-text .copy-check-tick, .copy-email-end .copy-check-tick");
    const squares = button.locator(".copy-email-text .copy-check-copy, .copy-email-end .copy-check-copy");
    const tickOffset = () => tick.evaluate((path) => parseFloat(getComputedStyle(path).strokeDashoffset));
    expect(await tickOffset()).toBe(1);
    await button.click();
    // The address stays; the copy icon turns into a check and a tag shows above it.
    await expect(button.locator(".copy-email-text")).toHaveText(/^johannejamieson\.ventura@gmail\.com/);
    await expect(button.locator(".copy-email-tag")).toHaveCSS("opacity", "1");
    await expect.poll(tickOffset).toBe(0);
    await expect(squares).toHaveCSS("opacity", "0");
    // The tag is centred on the check icon.
    const [iconMid, tagMid] = await button.evaluate((el) =>
      [el.querySelector("svg.icon")!, el.querySelector(".copy-email-tag")!].map((node) => {
        const r = node.getBoundingClientRect();
        return (r.top + r.bottom) / 2;
      }),
    );
    if (!(await page.evaluate(() => innerWidth < 375)) || selector.startsWith(".contact")) expect(Math.abs(iconMid - tagMid)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("johannejamieson.ventura@gmail.com");
    expect(Math.abs((await button.boundingBox())!.width - width)).toBeLessThan(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await expect(button.locator(".copy-email-tag")).toHaveCSS("opacity", "0", { timeout: 3000 });
    await expect.poll(tickOffset).toBe(1);
    await expect(squares).toHaveCSS("opacity", "1");
  }
});

test("pages no longer repeat the header's page label", async ({ page }) => {
  for (const route of ["/about", "/projects", "/credentials", "/contact", "/projects/tourly-yours"]) {
    await page.goto(route);
    const labels = await page.locator("main").evaluate((main) =>
      Array.from(main.querySelectorAll("p, span, div"))
        .map((element) => element.childNodes.length === 1 ? (element.textContent ?? "").trim() : "")
        .filter((text) => /^\/0\d(\.\d+)? · /.test(text)),
    );
    expect(labels, `in-page label on ${route}`).toEqual([]);
  }
  await page.goto("/about");
  await expect(page.locator(".header-marker")).toHaveText("About");
});

test("about intro fills the first screen with heading, lead, facts, and scroll cue", async ({ page, isMobile }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hi, I'm Jamie.");
  const lead = page.locator(".page-intro .page-description");
  await expect(lead).toContainText(/^I'm a full-stack developer in Metro Manila/);
  await expect(lead).toContainText("With eight industry certifications across networking, cybersecurity, cloud, AI, and project management");
  await expect(lead).not.toContainText("Short for");
  await expect(lead).toContainText("at FEU Institute of Technology, specializing in Web and Mobile Application.");
  await expect(page.locator(".manifesto-section")).toHaveCount(0);

  const facts = page.locator(".page-intro-facts");
  await expect(facts.locator("dt")).toHaveText(["Graduating", "Certifications", "CV"]);
  await expect(facts.locator("dd").first()).toHaveText("September 2027");
  await expect(facts.getByRole("link", { name: "View all" })).toHaveAttribute("href", "/credentials");
  const cvLink = facts.getByRole("link", { name: /Download PDF/ });
  await expect(cvLink).toHaveAttribute("href", "/assets/documents/VENTURA_CV_2026.pdf");
  await expect(cvLink).toHaveAttribute("download", "");

  await expect(page.locator(".page-intro .scroll-cue")).toHaveCount(0);
  if (!isMobile) {
    const viewport = page.viewportSize();
    const intro = await page.locator(".page-intro--fill").boundingBox();
    const background = await page.locator(".about-grid").boundingBox();
    expect(viewport && intro && background).toBeTruthy();
    if (viewport && intro && background) {
      expect(intro.height).toBeGreaterThanOrEqual(viewport.height - 62 - 2);
      expect(background.y).toBeGreaterThanOrEqual(viewport.height - 2);
    }
  }
});

test("about background covers the capstone and TICAP leadership", async ({ page }) => {
  await page.goto("/about");
  const section = page.locator(".about-grid");
  await expect(section.getByRole("heading", { name: "Building the work, leading the team." })).toBeVisible();
  await expect(section).toContainText("our capstone project for Jazgot Tour Services, I built the web app and the backend behind it");
  await expect(section).toContainText("Technicals Committee Head for TICAP");
  await expect(section).toContainText("more than 400 participants");
  await expect(section).not.toContainText("four-person");
});

test("contact intro fills the first screen, with no scroll cue (Home only)", async ({ page }) => {
  await page.goto("/contact");
  const hero = page.locator(".contact-hero");
  await expect(hero.locator(".scroll-cue")).toHaveCount(0);
  const viewport = page.viewportSize()!;
  const heroBox = (await hero.boundingBox())!;
  expect(heroBox.y + heroBox.height).toBeGreaterThanOrEqual(viewport.height - 8);
});

test("projects and credentials intros fill the first screen, with no scroll cue (Home only)", async ({ page }) => {
  for (const path of ["/projects", "/credentials"] as const) {
    await page.goto(path);
    const intro = page.locator(".page-intro--fill");
    await expect(intro.locator(".scroll-cue")).toHaveCount(0);
    const box = (await intro.boundingBox())!;
    expect(box.y + box.height).toBeGreaterThanOrEqual(page.viewportSize()!.height - 8);
  }
});

test("projects hero: a liquid blob over the real heading, skipped under reduced motion", async ({ page, browser }) => {
  await page.goto("/projects");
  const hero = page.locator(".projects-hero");
  await expect(hero.getByRole("heading", { level: 1, name: "What I've built." })).toBeVisible();
  const liquid = hero.locator(".liquid-title");
  await expect(liquid).toHaveAttribute("aria-hidden", "true");
  await expect(liquid).toHaveCSS("pointer-events", "none");
  // Where WebGL2 exists, the canvas fades in once the heading has revealed and its letters are drawn.
  const webgl2 = await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"));
  if (webgl2) {
    await expect(liquid.locator("canvas")).toHaveCount(1);
    await expect(liquid).toHaveAttribute("data-ready", "true", { timeout: 8000 });
  }
  // The blob shows the hero background image, with the heading and the description redrawn inside it.
  await expect(hero.locator("[data-liquid-text]")).toHaveText("The projects I've built, the decisions behind them, and how the pieces fit together.");
  if (webgl2) {
    const images = await page.evaluate(() => performance.getEntriesByType("resource").map((entry) => entry.name).filter((name) => name.includes("background-project")));
    expect(images.length).toBeGreaterThan(0);
  }

  const reduced = await browser.newContext({ reducedMotion: "reduce" });
  const still = await reduced.newPage();
  await still.goto("/projects");
  await expect(still.getByRole("heading", { level: 1, name: "What I've built." })).toBeVisible();
  await still.waitForTimeout(1500);
  await expect(still.locator(".liquid-title canvas")).toHaveCount(0);
  await reduced.close();
});

test("home hero: a liquid lens drifts over the hero text in the opposite theme, skipped under reduced motion", async ({ page, browser }) => {
  await page.goto("/");
  const lens = page.locator(".home-hero .liquid-lens");
  await expect(lens).toHaveAttribute("aria-hidden", "true");
  await expect(lens).toHaveCSS("pointer-events", "none");
  const webgl2 = await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"));
  if (webgl2) {
    await expect(lens.locator("canvas")).toHaveCount(1);
    await expect(lens).toHaveAttribute("data-ready", "true", { timeout: 8000 });
    // It wanders on its own over the text; it never follows the cursor.
    await expect(lens).toHaveAttribute("data-motion", "drift");
    await expect(lens).toHaveAttribute("data-texture-built", /\d+/);
    // The person is cut out with the supplied background-removed portrait (not the automatic fallback).
    await expect(lens).toHaveAttribute("data-cutout", "supplied", { timeout: 8000 });
  }
  // The links stay usable through it: the topmost element under "See my work" is still the link.
  const work = page.locator(".home-hero .button-row a").first();
  const box = await work.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    const topmost = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest("a")?.textContent ?? "",
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    );
    expect(topmost.length).toBeGreaterThan(0);
  }

  const reduced = await browser.newContext({ reducedMotion: "reduce" });
  const still = await reduced.newPage();
  await still.goto("/");
  await still.waitForTimeout(1500);
  await expect(still.locator(".liquid-lens canvas")).toHaveCount(0);
  await reduced.close();
});

test("credentials hero: rain and rising water blend over the text, skipped under reduced motion", async ({ page, browser }) => {
  await page.goto("/credentials");
  const rain = page.locator(".page-intro .hero-rain");
  await expect(rain).toHaveAttribute("aria-hidden", "true");
  await expect(rain).toHaveCSS("pointer-events", "none");
  // Difference blending flips whatever the rain and water overlap (white text turns black, and back).
  await expect(rain).toHaveCSS("mix-blend-mode", "difference");
  const webgl2 = await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"));
  if (webgl2) {
    await expect(rain.locator("canvas")).toHaveCount(1);
    await expect(rain).toHaveAttribute("data-ready", "true", { timeout: 8000 });
  }

  const reduced = await browser.newContext({ reducedMotion: "reduce" });
  const still = await reduced.newPage();
  await still.goto("/credentials");
  await still.waitForTimeout(1500);
  await expect(still.locator(".hero-rain canvas")).toHaveCount(0);
  await reduced.close();
});

test("projects hero: the liquid copy of the words is captured at rest after a resize", async ({ page, isMobile }) => {
  test.skip(isMobile, "Resizing to a large desktop window is a desktop case.");
  const webgl2 = await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2")).catch(() => true);
  test.skip(!webgl2, "Needs WebGL2.");
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto("/projects");
  const liquid = page.locator(".liquid-title");
  await expect(liquid).toHaveAttribute("data-ready", "true", { timeout: 8000 });
  // Going fullscreen replays the heading's reveal; the letters inside the blob must be measured from where
  // the words come to rest, not mid-slide (that is what put them out of line on a large monitor).
  const before = Number(await liquid.getAttribute("data-texture-built"));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect.poll(async () => Number(await liquid.getAttribute("data-texture-built")), { timeout: 8000 }).toBeGreaterThan(before);
  await page.waitForTimeout(2500);
  const moving = await page.locator(".projects-hero h1, .projects-hero [data-liquid-text]").evaluateAll((elements) =>
    elements.flatMap((element) => [...element.querySelectorAll<HTMLElement>(".reveal-lw")]).filter((word) => {
      const value = getComputedStyle(word).translate;
      return value !== "none" && value.split(" ").some((part) => Math.abs(parseFloat(part)) > 0.5);
    }).length,
  );
  expect(moving).toBe(0);
});

test("stacked projects card: screenshot under the summary, facts, then the case study link", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Reduced motion keeps scroll reveals from shifting boxes mid-measure.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/projects");
  const card = page.locator(".project-card");
  await card.locator(".project-card-cta--below").scrollIntoViewIfNeeded();
  await expect(card.locator(".project-preview-controls")).toBeHidden();
  await expect(card.locator(".project-preview-action")).toBeHidden();
  await expect(card.locator(".project-card-copy > .project-card-cta")).toBeHidden();
  const row = card.locator(".project-card-cta--below");
  await expect(row).toBeVisible();
  await expect(row).toHaveAttribute("href", "/projects/tourly-yours");
  const boxes = await card.evaluate((el) => {
    const r = (s: string) => el.querySelector(s)!.getBoundingClientRect().toJSON() as DOMRect;
    return { lede: r(".project-lede"), frame: r(".project-preview-frame"), media: r(".project-preview-media"), facts: r(".project-card-facts"), row: r(".project-card-cta--below"), arrow: r(".project-card-cta--below svg") };
  });
  expect(boxes.frame.y).toBeGreaterThanOrEqual(boxes.lede.y + boxes.lede.height);
  expect(boxes.facts.y).toBeGreaterThanOrEqual(boxes.frame.y + boxes.frame.height);
  expect(boxes.row.y).toBeGreaterThanOrEqual(boxes.facts.y + boxes.facts.height - 1);
  // The screenshot keeps its native ratio, with no room reserved under it.
  expect(boxes.frame.width / boxes.frame.height).toBeCloseTo(3200 / 1814, 1);
  expect(Math.abs(boxes.media.height - boxes.frame.height)).toBeLessThanOrEqual(1);
  // A plain underlined link: as wide as its text, starting at the left edge, arrow right after the words.
  expect(boxes.row.width).toBeLessThan(boxes.facts.width / 2);
  expect(Math.abs(boxes.row.x - boxes.facts.x)).toBeLessThanOrEqual(1);
  expect(boxes.arrow.x + boxes.arrow.width).toBeLessThanOrEqual(boxes.row.x + boxes.row.width + 1);

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(row).toBeHidden();
  await expect(card.locator(".project-card-copy > .project-card-cta")).toBeVisible();
  await expect(card.locator(".project-preview-controls")).toBeVisible();
});

async function navigateAndRecordTransition(page: Page, href: string) {
  return page.evaluate(async (target) => {
    const link = document.querySelector<HTMLAnchorElement>(`main a[href="${target}"]`)!;
    link.click();
    const started = performance.now();
    const pageNames = ["page-fade", "page-hold-out", "page-hold-in"];
    const pageAnimations = () =>
      document.getAnimations().filter((animation) => pageNames.includes((animation as CSSAnimation).animationName));
    // Wait until both the old page's and the new page's animations exist.
    while (pageAnimations().length < 2 && performance.now() - started < 5000) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    const header = document.querySelector(".site-header")!;
    const canvas = document.querySelector<HTMLCanvasElement>(".page-sweep-canvas");
    return {
      headerName: getComputedStyle(header).viewTransitionName,
      water: document.documentElement.getAttribute("data-page-sweep") === "water",
      canvasPixels: canvas ? canvas.width * canvas.height : 0,
      animations: document
        .getAnimations()
        .filter((animation) => (animation.effect as KeyframeEffect | null)?.pseudoElement?.includes("view-transition"))
        .map((animation) => ({
          pseudo: (animation.effect as KeyframeEffect).pseudoElement!,
          name: (animation as CSSAnimation).animationName,
          duration: Number(animation.effect!.getTiming().duration),
          delay: Number(animation.effect!.getTiming().delay),
        })),
    };
  }, href);
}

test("rising water swallows the old page, then the new page shows, while the header stays put", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator("main h1")).toBeVisible();
  // Where WebGL2 is missing (or not set up yet) the CSS band sweeps instead of the water.
  const { headerName, animations, water, canvasPixels } = await navigateAndRecordTransition(page, "/projects/tourly-yours");

  expect(headerName).toBe("site-header");
  const sweep = animations.find((a) => a.pseudo === "::view-transition-group(page-sweep)");
  expect(sweep?.name).toBe(water ? "page-sweep-hold" : "page-sweep");
  // The pages never fade: the old one holds until the water covers it, and the water itself fades away.
  expect(animations.some((a) => a.pseudo.startsWith("::view-transition-old(") && a.name === "page-hold-out")).toBe(true);
  expect(animations.some((a) => a.pseudo.startsWith("::view-transition-new(") && a.name === "page-hold-in")).toBe(true);
  expect(animations.some((a) => a.name === "page-fade")).toBe(false);
  expect(animations.some((a) => a.pseudo === "::view-transition-new(page-sweep)" && a.name === "page-sweep-fade")).toBe(true);
  animations.forEach((a) => expect(a.delay + a.duration).toBeLessThanOrEqual(1600));
  expect(animations.some((a) => a.pseudo.includes("site-header"))).toBe(false);

  // The shader is drawing: the canvas is sized to the screen while the water is on its way...
  if (water) expect(canvasPixels).toBeGreaterThan(1);
  // ...and shrinks back to a single pixel afterwards, so it holds no GPU memory between pages.
  if (water) {
    await expect
      .poll(() => page.locator(".page-sweep-canvas").evaluate((canvas: HTMLCanvasElement) => canvas.width * canvas.height))
      .toBe(1);
  }

  await expect(page).toHaveURL(/\/projects\/tourly-yours$/);
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page.locator(".site-header")).toBeVisible();
});

test("under reduced motion pages only crossfade briefly", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("main h1")).toBeVisible();
  const { animations } = await navigateAndRecordTransition(page, "/projects/tourly-yours");

  expect(animations.some((a) => a.name === "page-sweep")).toBe(false);
  const fades = animations.filter((a) => a.name === "page-fade");
  expect(fades.length).toBeGreaterThan(0);
  fades.forEach((fade) => expect(fade.delay + fade.duration).toBeLessThanOrEqual(200));

  await expect(page.locator("main h1")).toBeVisible();
});

test("opening the menu after scrolling keeps the header on screen", async ({ page }) => {
  await page.goto("/about");
  await expect(page.locator("main h1")).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 1200));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
  const scrolled = await page.evaluate(() => window.scrollY);

  await page.locator(".menu-toggle").click();
  await expect(page.locator("#menu-overlay")).toHaveAttribute("data-open", "true");
  // The scroll lock sits on <html>, so <body> never turns into its own scroll box (which would
  // carry the sticky header off screen).
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe("visible");
  const header = (await page.locator(".site-header").boundingBox())!;
  expect(Math.abs(header.y)).toBeLessThanOrEqual(1);
  await expect(page.locator(".menu-toggle")).toBeInViewport();

  await page.keyboard.press("Escape");
  await expect(page.locator("#menu-overlay")).toHaveAttribute("data-open", "false");
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrolled)).toBeLessThanOrEqual(220);
});

test("Home opens under water that drains away once per visit, and the hero reveals as it clears", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as Window & { __intro?: [number, string, number][] };
    w.__intro = [];
    const start = performance.now();
    let last: string | undefined;
    const id = window.setInterval(() => {
      const state = document.documentElement?.dataset.intro ?? "-";
      if (state === last) return;
      last = state;
      w.__intro!.push([performance.now() - start, state, document.querySelectorAll('.home-hero [data-line="in"]').length]);
      if (performance.now() - start > 10000) window.clearInterval(id);
    }, 8);
  });
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.intro ?? "done"), { timeout: 15000 }).toBe("done");
  const log = await page.evaluate(() => (window as Window & { __intro?: [number, string, number][] }).__intro ?? []);
  const at = (state: string) => log.find(([, s]) => s === state);
  expect(at("play"), JSON.stringify(log)).toBeTruthy();
  const draining = at("draining")!;
  const clearing = at("clearing")!;
  expect(draining, JSON.stringify(log)).toBeTruthy();
  expect(clearing, JSON.stringify(log)).toBeTruthy();
  // Hero text stays held under the water, then reveals once it starts clearing.
  expect(draining[2]).toBe(0);
  const end = log[log.length - 1];
  expect(end[1]).toBe("-");
  // About a second of draining.
  expect(end[0] - draining[0]).toBeGreaterThan(700);
  expect(end[0] - draining[0]).toBeLessThan(1800);
  await expect(page.locator(".home-hero [data-line='in']").first()).toBeAttached();

  // A reload in the same visit loads straight away.
  await page.reload();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.documentElement.dataset.intro ?? "none")).toBe("none");
});

test("the Home intro is skipped under reduced motion and when landing on another page", async ({ browser }) => {
  const reduced = await browser.newContext({ reducedMotion: "reduce" });
  const reducedPage = await reduced.newPage();
  await reducedPage.goto("/");
  expect(await reducedPage.evaluate(() => document.documentElement.dataset.intro ?? "none")).toBe("none");
  await reduced.close();

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto("/about");
  expect(await otherPage.evaluate(() => document.documentElement.dataset.intro ?? "none")).toBe("none");
  await expect(otherPage.locator(".intro-water")).toBeHidden();
  await other.close();
});

const gravityReady = (page: Page) =>
  page.waitForFunction(
    () => document.querySelector<HTMLElement>(".gravity-layer")?.dataset.ready && !document.querySelector('.page-intro .reveal-lw[data-line="out"]'),
    null,
    { timeout: 15000 },
  );

test("About hero: holding pulls the letters into a charge, letting go bursts them, and they come home", async ({ page }) => {
  await page.goto("/about");
  await gravityReady(page);
  const hero = page.locator(".page-intro");
  const tip = page.locator(".gravity-tip");
  // The tooltip is in view in the hero (not over the header) before any hover. It is kept out of the line
  // reveal: a split, hidden "Hold" emptied the bubble and blocked every hold from starting.
  await expect(tip).toHaveText("Hold");
  await expect(page.locator(".gravity-layer .reveal-lw, .zero-g-layer .reveal-lw")).toHaveCount(0);
  await expect.poll(() => tip.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
  const tipBox = (await tip.boundingBox())!;
  const heroBox = (await hero.boundingBox())!;
  const headerBox = (await page.locator(".site-header").boundingBox())!;
  expect(tipBox.y).toBeGreaterThanOrEqual(heroBox.y);
  expect(tipBox.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height);

  // A plain click changes nothing: the effect only starts after a brief, still hold.
  await page.mouse.click(heroBox.x + heroBox.width * 0.6, heroBox.y + heroBox.height * 0.45);
  await page.waitForTimeout(400);
  await expect(hero).not.toHaveAttribute("data-gravity", /.*/);
  expect(await page.locator(".page-intro h1").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");

  await page.mouse.move(heroBox.x + heroBox.width * 0.6, heroBox.y + heroBox.height * 0.45);
  await page.mouse.down();
  await expect(hero).toHaveAttribute("data-gravity", "active");
  await expect(tip).toHaveText(/^Hold \d+%$/);
  // The real text hides while the canvas draws the letters.
  expect(await page.locator(".page-intro h1").evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  await expect(tip).toHaveText("Release", { timeout: 6000 });
  // Liquid at full charge wherever WebGL2 runs.
  if (await page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl2")))) {
    await expect(page.locator(".gravity-layer")).toHaveAttribute("data-goo", "on");
  }
  await page.mouse.up();
  await expect(page.locator(".gravity-layer")).toHaveAttribute("data-phase", /burst|returning/);
  // Pressing again mid-scatter gathers the letters and charges again, then they still come home.
  await page.mouse.down();
  await expect(page.locator(".gravity-layer")).toHaveAttribute("data-phase", /charging|full/);
  await page.waitForTimeout(800);
  await page.mouse.up();
  await expect(page.locator(".gravity-layer")).toHaveAttribute("data-phase", /burst|returning/);
  await expect(hero).not.toHaveAttribute("data-gravity", /.*/, { timeout: 6000 });
  expect(await page.locator(".page-intro h1").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await expect(page.locator(".gravity-layer")).not.toHaveAttribute("data-goo", /.*/);
  // Between uses the canvas costs nothing.
  expect(await page.locator(".gravity-canvas").evaluate((el: HTMLCanvasElement) => el.width * el.height)).toBe(1);
});

test("About hero: links in the gravity hero still work, and reduced motion turns the effect off", async ({ page, browser }) => {
  await page.goto("/about");
  await gravityReady(page);
  await page.locator(".page-intro-facts a[href='/credentials']").click();
  await expect(page).toHaveURL(/\/credentials$/);
  await expect(page.locator(".page-intro[data-gravity]")).toHaveCount(0);

  const reduced = await browser.newContext({ reducedMotion: "reduce" });
  const reducedPage = await reduced.newPage();
  await reducedPage.goto("/about");
  await reducedPage.waitForTimeout(1500);
  await expect(reducedPage.locator(".gravity-layer")).toBeHidden();
  const box = (await reducedPage.locator(".page-intro").boundingBox())!;
  await reducedPage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await reducedPage.mouse.down();
  await reducedPage.waitForTimeout(400);
  await expect(reducedPage.locator(".page-intro")).not.toHaveAttribute("data-gravity", /.*/);
  await reducedPage.mouse.up();
  await reduced.close();
});

const zeroGravityReady = (page: Page) =>
  page.waitForFunction(
    () =>
      document.querySelector<HTMLElement>(".zero-g-layer")?.dataset.ready &&
      document.documentElement.dataset.revealReady === "true" &&
      !document.querySelector('.contact-hero .reveal-lw[data-line="out"]'),
    null,
    { timeout: 15000 },
  );

/** Centre of the n-th letter (from the end when negative) of `word` in the Contact heading. */
const headingLetter = (page: Page, word: string, index: number) =>
  page.evaluate(
    ([word, index]) => {
      const heading = document.querySelector(".contact-hero h1")!;
      const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        const at = node.data.toLowerCase().indexOf(word);
        if (at < 0) continue;
        const i = at + (index < 0 ? word.length + index : index);
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2, height: box.height };
      }
      throw new Error(`${word} not found`);
    },
    [word, index] as const,
  );

test("Contact hero: letters near the cursor float the way it moves, then glide home; the email never floats", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile-chromium", "mouse hover; the touch drag is covered below");
  await page.goto("/contact");
  await zeroGravityReady(page);
  const hero = page.locator(".contact-hero");
  const layer = page.locator(".zero-g-layer");
  await expect(layer).toHaveAttribute("data-floating", "0");
  await expect(page.locator(".zero-g-canvas")).toHaveJSProperty("width", 1);
  // The arrow cursor over the letters, not the text I-beam.
  await expect(page.locator(".contact-hero h1")).toHaveCSS("cursor", "default");

  // Sweep up past the right end of "opportunity": only the letters within the radius lift, upward.
  const y = await headingLetter(page, "opportunity", -1);
  await page.mouse.move(y.x + 40, y.y + 260);
  for (let i = 1; i <= 20; i += 1) {
    await page.mouse.move(y.x + 40, y.y + 260 - i * 20);
    await page.waitForTimeout(16);
  }
  await expect(hero).toHaveAttribute("data-zero-g", "active");
  await expect(page.locator(".contact-hero h1")).toHaveCSS("opacity", "0");
  const floating = Number(await layer.getAttribute("data-floating"));
  expect(floating).toBeGreaterThan(0);
  expect(floating).toBeLessThanOrEqual(6);
  // The email row is never hidden or drawn on the canvas.
  await expect(page.locator(".contact-email-row")).toHaveCSS("opacity", "1");

  // Away from the heading, they linger, then glide home: the real heading is back and the canvas is 1x1.
  const box = (await hero.boundingBox())!;
  await page.mouse.move(box.x + box.width - 20, box.y + box.height - 20);
  await expect(hero).not.toHaveAttribute("data-zero-g", /.*/, { timeout: 6000 });
  await expect(layer).toHaveAttribute("data-floating", "0");
  await expect(page.locator(".contact-hero h1")).toHaveCSS("opacity", "1");
  await expect(page.locator(".zero-g-canvas")).toHaveJSProperty("width", 1);

  // The email still copies.
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator(".contact-email-copy").click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("@");
});

test("Contact hero: a sideways finger drag floats the letters, vertical swipes still scroll, reduced motion is off", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "touch");
  await page.goto("/contact");
  await zeroGravityReady(page);
  const heading = page.locator(".contact-hero h1");
  await expect(heading).toHaveCSS("touch-action", "pan-y");

  const start = await headingLetter(page, "opportunity", 2);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  await touch("touchStart", start.x, start.y);
  for (let i = 1; i <= 12; i += 1) {
    await touch("touchMove", start.x + i * 14, start.y);
    await page.waitForTimeout(16);
  }
  await expect(page.locator(".contact-hero")).toHaveAttribute("data-zero-g", "active");
  expect(Number(await page.locator(".zero-g-layer").getAttribute("data-floating"))).toBeGreaterThan(0);
  await touch("touchEnd", 0, 0);
  await expect(page.locator(".contact-hero")).not.toHaveAttribute("data-zero-g", /.*/, { timeout: 6000 });

  const reduced = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  const reducedPage = await reduced.newPage();
  await reducedPage.goto("/contact");
  await reducedPage.waitForTimeout(1500);
  await expect(reducedPage.locator(".zero-g-layer")).toBeHidden();
  const box = (await reducedPage.locator(".contact-hero h1").boundingBox())!;
  await reducedPage.mouse.move(box.x + 20, box.y + 20);
  await reducedPage.mouse.move(box.x + 200, box.y + 40, { steps: 8 });
  await reducedPage.waitForTimeout(300);
  await expect(reducedPage.locator(".contact-hero")).not.toHaveAttribute("data-zero-g", /.*/);
  await reduced.close();
});

test("About hero: the held black hole follows the cursor, and the letters burst from where it is", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile-chromium", "mouse drag; the finger drag was checked by hand");
  await page.goto("/about");
  await gravityReady(page);
  const hero = page.locator(".page-intro");
  const box = (await hero.boundingBox())!;
  // Where the letters are drawn: the centre of the inked canvas pixels (CSS px, relative to the hero).
  const inkCentre = () =>
    page.locator(".gravity-canvas").evaluate((canvas: HTMLCanvasElement) => {
      const context = canvas.getContext("2d")!;
      const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
      const scale = canvas.width / canvas.getBoundingClientRect().width;
      let x = 0;
      let y = 0;
      let n = 0;
      for (let row = 0; row < height; row += 6) {
        for (let col = 0; col < width; col += 6) {
          if (data[(row * width + col) * 4 + 3] > 32) {
            x += col;
            y += row;
            n += 1;
          }
        }
      }
      return { x: x / n / scale, y: y / n / scale };
    });

  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
  await page.mouse.down();
  await expect(page.locator(".gravity-layer")).toHaveAttribute("data-phase", "full", { timeout: 6000 });
  const before = await inkCentre();
  expect(Math.abs(before.x - box.width * 0.3)).toBeLessThan(box.width * 0.08);
  // Dragged right while held, the ring glides after the cursor (smoothed) and stays round it.
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.4, { steps: 20 });
  await page.waitForTimeout(900);
  const after = await inkCentre();
  expect(Math.abs(after.x - box.width * 0.7)).toBeLessThan(box.width * 0.08);
  expect(Math.abs(after.y - box.height * 0.4)).toBeLessThan(box.height * 0.12);
  await page.mouse.up();
  await expect(page.locator(".gravity-layer")).toHaveAttribute("data-phase", /burst|returning/);
  await expect(hero).not.toHaveAttribute("data-gravity", /.*/, { timeout: 8000 });
});

test("phone viewer: the tab count opens a tab overview whose cards switch and close screens", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "the tab count shows on phones only");
  await page.goto("/projects/tourly-yours");
  const frame = page.locator(".case-slide[data-active] .case-shot-frame");
  await frame.scrollIntoViewIfNeeded();
  await frame.click();
  const gallery = page.locator(".case-gallery-dialog");
  const count = gallery.locator(".bw-count");
  await expect(count).toHaveText("10");
  // "2 / 10" under the carousel stays on one line.
  expect(await page.locator(".case-carousel-count").evaluate((el) => getComputedStyle(el).whiteSpace)).toBe("nowrap");

  await count.click();
  const overview = gallery.locator(".bw-overview");
  await expect(overview.locator(".bw-card")).toHaveCount(10);
  await expect(overview.locator('.bw-card[data-active] .bw-card-open')).toHaveAttribute("aria-label", /^Screen 1 of 10:/);
  // Escape leaves the overview, not the viewer.
  await page.keyboard.press("Escape");
  await expect(overview).toHaveCount(0);
  await expect(gallery).toHaveAttribute("open", "");

  await count.click();
  await overview.locator('[data-card="1"] .bw-card-close').click();
  await expect(overview.locator(".bw-card")).toHaveCount(9);
  await expect(count).toHaveText("9");
  await overview.locator('[data-card="2"] .bw-card-open').click();
  await expect(overview).toHaveCount(0);
  await expect(gallery.locator('.bw-tab[aria-current="page"]')).toHaveAttribute("aria-label", /^Screen 3 of 10:/);
  // Back skips the closed screen.
  await gallery.locator(".bw-back").click();
  await expect(gallery.locator('.bw-tab[aria-current="page"]')).toHaveAttribute("aria-label", /^Screen 1 of 10:/);
  // Reload brings every tab back.
  await gallery.locator(".bw-reload").click();
  await expect(count).toHaveText("10");
});
