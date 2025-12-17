import { expect, test } from "@playwright/test";

/**
 * Test credentials for the Plane instance setup.
 * These are used only for local E2E testing.
 */
const TEST_ADMIN = {
  firstName: "Test",
  lastName: "Admin",
  email: "admin@test.local",
  company: "Test Company",
  password: "TestPassword123!",
};

test.describe("Plane Instance Setup", () => {
  test("should complete initial instance setup", async ({ page }) => {
    // Navigate to the god-mode setup page (with trailing slash)
    await page.goto("/god-mode/");
    await page.waitForLoadState("networkidle");

    // Check if setup page is visible (skip if instance already configured)
    const setupText = page.getByText("Setup your Plane Instance");
    const isSetupPage = await setupText.isVisible().catch(() => false);

    if (!isSetupPage) {
      // Instance already configured, skip this test
      test.skip(true, "Instance already configured - setup page not available");
      return;
    }

    // Fill in the admin details
    await page.getByPlaceholder("Wilber").fill(TEST_ADMIN.firstName);
    await page.getByPlaceholder("Wright").fill(TEST_ADMIN.lastName);
    await page.getByPlaceholder("name@company.com").fill(TEST_ADMIN.email);
    await page.getByPlaceholder("Company name").fill(TEST_ADMIN.company);

    // Fill in password fields
    await page.getByPlaceholder("New password...").fill(TEST_ADMIN.password);
    await page.getByPlaceholder("Confirm password").fill(TEST_ADMIN.password);

    // The telemetry checkbox is checked by default, leave it as is

    // Wait for Continue button to be enabled (password validation)
    const continueButton = page.getByRole("button", { name: "Continue" });
    await expect(continueButton).toBeEnabled({ timeout: 5000 });

    // Click Continue to submit the form
    await continueButton.click();

    // Wait for navigation away from setup page
    // After setup, should redirect to workspace creation or dashboard
    await expect(page).not.toHaveURL(/god-mode/, { timeout: 30000 });

    // Verify we're no longer on the setup page
    await expect(setupText).not.toBeVisible();
  });

  test("should show validation errors for invalid password", async ({ page }) => {
    await page.goto("/god-mode/");
    await page.waitForLoadState("networkidle");

    // Check if setup page is visible (skip if instance already configured)
    const setupText = page.getByText("Setup your Plane Instance");
    const isSetupPage = await setupText.isVisible().catch(() => false);

    if (!isSetupPage) {
      test.skip(true, "Instance already configured - setup page not available");
      return;
    }

    // Fill in basic details
    await page.getByPlaceholder("Wilber").fill(TEST_ADMIN.firstName);
    await page.getByPlaceholder("Wright").fill(TEST_ADMIN.lastName);
    await page.getByPlaceholder("name@company.com").fill(TEST_ADMIN.email);
    await page.getByPlaceholder("Company name").fill(TEST_ADMIN.company);

    // Fill in weak password (no special char, no number)
    await page.getByPlaceholder("New password...").fill("weakpass");
    await page.getByPlaceholder("Confirm password").fill("weakpass");

    // Continue button should remain disabled due to password requirements
    const continueButton = page.getByRole("button", { name: "Continue" });
    await expect(continueButton).toBeDisabled();
  });
});

test.describe("Plane Health Check", () => {
  test("should have frontend accessible", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
  });

  test("should load a valid Plane page", async ({ page }) => {
    await page.goto("/");

    // Wait for page to fully load (logo disappears or content appears)
    // Plane shows different pages based on state:
    // - Fresh: "Welcome aboard Plane!" with Get Started button
    // - After setup but no workspace: workspace creation
    // - With workspace: dashboard or sign-in
    await page.waitForLoadState("networkidle", { timeout: 30000 });

    // Check for any valid Plane page content
    const validStates = [
      page.getByText("Welcome aboard Plane!"),
      page.getByText("Get started"),
      page.getByText(/workspace/i),
      page.getByText(/sign in/i),
      page.getByText(/log in/i),
      page.getByRole("button", { name: /continue/i }),
    ];

    let foundValidState = false;
    for (const locator of validStates) {
      if (await locator.isVisible().catch(() => false)) {
        foundValidState = true;
        break;
      }
    }

    expect(foundValidState).toBe(true);
  });
});
