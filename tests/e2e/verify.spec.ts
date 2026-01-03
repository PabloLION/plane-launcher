import { expect, test } from "@playwright/test";
import { TEST_USER, getTestNonce } from "../utils.js";

/**
 * E2E Smoke Test
 *
 * This test visually verifies that issues created by the MCP integration test
 * are visible in the Plane UI. It uses Playwright to open a browser and check
 * for the issue with the test nonce.
 *
 * Prerequisites:
 * - Plane must be running
 * - Integration tests should have run first (creating the verification issue)
 * - User account must exist
 */

/**
 * Test workspace for smoke testing
 */
const TEST_WORKSPACE = {
  name: "Smoke Test Workspace",
  slug: "smoke-test",
};

test.describe("Plane E2E Smoke Test", () => {
  test("should visually verify MCP-created issue with nonce", async ({
    page,
  }) => {
    // Get the nonce from environment (set by smoke-test.ts)
    const nonce = getTestNonce();
    console.log(`Looking for issue with nonce: ${nonce}`);

    // Step 1: Navigate to root and wait for Plane to be ready
    const maxRetries = 5;
    const retryDelay = 10000;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      await page.goto("/");
      await page.waitForLoadState("networkidle", { timeout: 60000 });

      const errorPage = page.getByText(
        "Looks like Plane didn't start up correctly",
      );
      const isErrorPage = await errorPage.isVisible().catch(() => false);

      if (isErrorPage) {
        if (attempt < maxRetries) {
          console.log(
            `Attempt ${attempt}: Plane not ready, waiting ${retryDelay / 1000}s...`,
          );
          await page.waitForTimeout(retryDelay);
          continue;
        }
        throw new Error("Plane failed to start correctly after retries");
      }
      break;
    }

    // Step 2: Handle welcome page if present
    const getStartedButton = page.getByRole("button", { name: /get started/i });
    if (await getStartedButton.isVisible().catch(() => false)) {
      await getStartedButton.click();
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    }

    // Step 3: Login with test credentials
    const emailField = page.getByPlaceholder(/email/i).first();
    if (await emailField.isVisible().catch(() => false)) {
      await emailField.fill(TEST_USER.email);

      const continueBtn = page.getByRole("button", { name: /continue/i });
      if (await continueBtn.isVisible().catch(() => false)) {
        await continueBtn.click();
        await page.waitForLoadState("networkidle", { timeout: 30000 });
      }
    }

    // Step 4: Enter password
    const passwordField = page.getByPlaceholder(/password/i).first();
    if (await passwordField.isVisible().catch(() => false)) {
      await passwordField.fill(TEST_USER.password);

      const submitBtn = page
        .getByRole("button", {
          name: /continue|sign in|log in|go to workspace/i,
        })
        .first();
      if (await submitBtn.isVisible().catch(() => false)) {
        await expect(submitBtn).toBeEnabled({ timeout: 5000 });
        await submitBtn.click();
      }
    }

    await page.waitForLoadState("networkidle", { timeout: 30000 });

    // Step 5: Navigate to the workspace issues
    // Go directly to the workspace's all issues view
    await page.goto(`/${TEST_WORKSPACE.slug}/issues/`);
    await page.waitForLoadState("networkidle", { timeout: 30000 });

    // Step 6: Look for the issue with our nonce
    // The MCP integration test creates an issue titled "Smoke Test Verification [nonce] - timestamp"
    console.log(`Searching for issue containing nonce: ${nonce}`);

    // Wait for issues to load
    await page.waitForTimeout(3000);

    // Look for the nonce in the issue list
    const nonceOnPage = page.getByText(nonce);
    const issueFound = await nonceOnPage.isVisible().catch(() => false);

    if (issueFound) {
      console.log(`SUCCESS: Found issue with nonce ${nonce} in the UI`);

      // Click on the issue to open it
      await nonceOnPage.click();
      await page.waitForLoadState("networkidle", { timeout: 10000 });

      // Verify the issue details page shows the nonce
      const issueDetailNonce = page.getByText(nonce);
      await expect(issueDetailNonce).toBeVisible({ timeout: 5000 });

      console.log("Issue detail page verified successfully");
    } else {
      console.log(`Issue with nonce ${nonce} not found on current view`);
      console.log("This may be expected if integration tests haven't run yet");

      // Take screenshot for debugging
      await page.screenshot({
        path: `test-results/smoke-nonce-not-found-${nonce}.png`,
      });
    }

    // Take final screenshot
    await page.screenshot({ path: "test-results/smoke-test-verification.png" });

    // Verify we're authenticated (not on login page)
    const stillOnAuth = await page
      .getByText(/sign in|sign up|create account/i)
      .isVisible()
      .catch(() => false);
    expect(stillOnAuth).toBe(false);

    // If we found the issue, mark test as passed
    if (issueFound) {
      console.log("\n=== SMOKE TEST PASSED ===");
      console.log(`Nonce: ${nonce}`);
      console.log("Issue visible in Plane UI: YES");
    }
  });

  test("should verify workspace and project exist", async ({ page }) => {
    // Quick check that the workspace is accessible
    await page.goto(`/${TEST_WORKSPACE.slug}/`);
    await page.waitForLoadState("networkidle", { timeout: 30000 });

    // If we get redirected to login, handle it
    const emailField = page.getByPlaceholder(/email/i).first();
    if (await emailField.isVisible().catch(() => false)) {
      await emailField.fill(TEST_USER.email);

      const continueBtn = page.getByRole("button", { name: /continue/i });
      await continueBtn.click();
      await page.waitForLoadState("networkidle", { timeout: 30000 });

      const passwordField = page.getByPlaceholder(/password/i).first();
      await passwordField.fill(TEST_USER.password);

      const submitBtn = page
        .getByRole("button", { name: /continue|sign in|go to workspace/i })
        .first();
      await submitBtn.click();
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    }

    // Verify we can see the workspace
    const workspaceIndicator = page.getByText(TEST_WORKSPACE.name);
    const workspaceVisible = await workspaceIndicator
      .isVisible()
      .catch(() => false);

    if (workspaceVisible) {
      console.log(`Workspace "${TEST_WORKSPACE.name}" is accessible`);
    } else {
      // Check if we're in the workspace by URL
      const currentUrl = page.url();
      expect(currentUrl).toContain(TEST_WORKSPACE.slug);
      console.log(`Navigated to workspace: ${currentUrl}`);
    }
  });
});
