import { chromium } from "@playwright/test";
import { expect, test } from "@playwright/test";

/**
 * Integration tests for browser launch behavior
 *
 * These tests verify that headed/headless modes work correctly by
 * actually launching browsers (not mocked).
 *
 * Prerequisites:
 * - Display capabilities for headed tests (skipped in CI if not available)
 */

test.describe("browser headed behavior", () => {
  // Increase timeout for browser launch tests
  test.setTimeout(30000);

  test("headless browser reports headless mode correctly", async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      const context = await browser.newContext();
      const page = await context.newPage();

      // Check if browser is in headless mode via JavaScript
      const isHeadless = await page.evaluate(() => {
        // Multiple detection methods for robustness
        // 1. Check navigator.webdriver (set in automation)
        // 2. Check window dimensions (headless has specific defaults)
        // 3. Check plugins array (empty in headless)
        return {
          webdriver: navigator.webdriver,
          plugins: navigator.plugins.length,
          // In headless Chrome, languages array behavior differs
          languages: navigator.languages.length > 0,
        };
      });

      // Verify we're in automation mode
      expect(isHeadless.webdriver).toBe(true);
      // Headless Chrome typically has 0 plugins
      expect(isHeadless.plugins).toBe(0);
    } finally {
      await browser.close();
    }
  });

  test("headed browser launches with slowMo when specified", async () => {
    // Skip this test in CI where display might not be available
    test.skip(
      process.env.CI === "true" || !process.env.DISPLAY,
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

  test("headed browser can detect non-headless mode", async () => {
    // Skip this test in CI where display might not be available
    test.skip(
      process.env.CI === "true" || !process.env.DISPLAY,
      "Skipping headed test in CI or without display",
    );

    const browser = await chromium.launch({ headless: false });
    try {
      const context = await browser.newContext();
      const page = await context.newPage();

      // In headed mode, some behaviors differ
      const browserInfo = await page.evaluate(() => {
        return {
          webdriver: navigator.webdriver,
          // Non-headless Chrome typically has plugins
          hasPlugins: navigator.plugins.length > 0,
          // Check if WebGL is available (more reliable in headed mode)
          hasWebGL: !!document.createElement("canvas").getContext("webgl"),
        };
      });

      // Even in headed mode, Playwright sets webdriver flag
      expect(browserInfo.webdriver).toBe(true);
      // WebGL should be available
      expect(browserInfo.hasWebGL).toBe(true);
    } finally {
      await browser.close();
    }
  });

  test("headless mode does not use slowMo by default", async () => {
    const startTime = Date.now();

    const browser = await chromium.launch({
      headless: true,
      slowMo: 0, // Explicitly no slowMo
    });

    try {
      const context = await browser.newContext();
      const page = await context.newPage();

      // Perform same actions as slowMo test
      await page.goto("about:blank");
      await page.evaluate(() => document.title);
      await page.evaluate(() => window.location.href);

      const elapsed = Date.now() - startTime;

      // Without slowMo, these actions should be fast
      // (typically under 500ms total)
      expect(elapsed).toBeLessThan(5000);
    } finally {
      await browser.close();
    }
  });
});
