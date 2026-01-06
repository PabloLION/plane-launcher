import { chromium } from "@playwright/test";
import { expect, test } from "@playwright/test";

/**
 * Integration tests for Playwright browser launch
 *
 * These tests verify that browsers can be launched with various configurations.
 * They test Playwright's browser automation, not our application code directly.
 *
 * Note: Under Playwright automation, navigator.webdriver is always true and
 * navigator.plugins is typically empty in both headed and headless modes.
 * These tests primarily verify that:
 * - Headless browsers can launch and run JavaScript
 * - Headed browsers can launch when display is available
 * - The slowMo option works as expected
 * - WebGL is available in headed mode
 *
 * Prerequisites:
 * - Display capabilities for headed tests (skipped in CI or without display)
 */

test.describe("Playwright browser launch configurations", () => {
  // Increase timeout for browser launch tests
  test.setTimeout(30000);

  // Helper to check if display is available (works on macOS and Linux)
  const hasDisplay = (): boolean => {
    // macOS uses Quartz, not X11, so DISPLAY is not set
    if (process.platform === "darwin") return true;
    // Linux/other: check for X11 DISPLAY
    return Boolean(process.env.DISPLAY);
  };

  test("headless browser can launch and run JavaScript", async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      const context = await browser.newContext();
      const page = await context.newPage();

      // Verify browser can execute JavaScript and access navigator
      const browserInfo = await page.evaluate(() => {
        return {
          webdriver: navigator.webdriver,
          plugins: navigator.plugins.length,
          languages: navigator.languages.length > 0,
        };
      });

      // Under Playwright automation, webdriver is always true
      expect(browserInfo.webdriver).toBe(true);
      // Plugins are typically empty under automation
      expect(browserInfo.plugins).toBe(0);
    } finally {
      await browser.close();
    }
  });

  test("headed browser launches with slowMo when specified", async () => {
    // Skip this test in CI where display might not be available
    test.skip(
      process.env.CI === "true" || !hasDisplay(),
      "Skipping headed test in CI or without display",
    );

    const startTime = Date.now();
    const slowMoMs = 100;

    const browser = await chromium.launch({
      headless: false,
      slowMo: slowMoMs,
    });

    try {
      const context = await browser.newContext();
      const page = await context.newPage();

      // Perform a few actions that should be slowed down
      await page.goto("about:blank");
      await page.evaluate(() => document.title);
      await page.evaluate(() => window.location.href);

      const elapsed = Date.now() - startTime;

      // With slowMo, actions should take at least some time
      // (3 actions * 100ms slowMo = 300ms minimum)
      // Using a lower threshold to account for timing variations
      expect(elapsed).toBeGreaterThan(200);
    } finally {
      await browser.close();
    }
  });

  test("headed browser can launch and has WebGL support", async () => {
    // Skip this test in CI where display might not be available
    test.skip(
      process.env.CI === "true" || !hasDisplay(),
      "Skipping headed test in CI or without display",
    );

    const browser = await chromium.launch({ headless: false });
    try {
      const context = await browser.newContext();
      const page = await context.newPage();

      const browserInfo = await page.evaluate(() => {
        return {
          webdriver: navigator.webdriver,
          // WebGL is more reliably available in headed mode
          hasWebGL: !!document.createElement("canvas").getContext("webgl"),
        };
      });

      // Under Playwright automation, webdriver is always true
      expect(browserInfo.webdriver).toBe(true);
      // WebGL should be available in headed mode
      expect(browserInfo.hasWebGL).toBe(true);
    } finally {
      await browser.close();
    }
  });

  test("browser without slowMo completes actions quickly", async () => {
    const startTime = Date.now();

    const browser = await chromium.launch({
      headless: true,
      slowMo: 0, // Explicitly no slowMo
    });

    try {
      const context = await browser.newContext();
      const page = await context.newPage();

      // Perform same actions as slowMo test for comparison
      await page.goto("about:blank");
      await page.evaluate(() => document.title);
      await page.evaluate(() => window.location.href);

      const elapsed = Date.now() - startTime;

      // Without slowMo, these actions should be fast
      expect(elapsed).toBeLessThan(5000);
    } finally {
      await browser.close();
    }
  });
});
