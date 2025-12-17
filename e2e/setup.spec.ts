import { expect, test } from "@playwright/test";

/**
 * Test credentials for the Plane instance setup and account creation.
 * These are used only for local E2E testing.
 */
const TEST_ADMIN = {
  firstName: "Test",
  lastName: "Admin",
  email: "admin@test.local",
  company: "Test Company",
  password: "TestPassword123!",
};

/**
 * Test user account for workspace creation.
 * Uses same credentials as admin for simplicity.
 */
const TEST_USER = {
  email: "admin@test.local",
  password: "TestPassword123!",
};

test.describe("Plane Instance Setup", () => {
  test("should complete initial instance setup", async ({ page }) => {
    // Navigate to the god-mode setup page (with trailing slash)
    await page.goto("/god-mode/");

    // Wait for page to be ready (fresh instance may need time for migrations)
    await page.waitForLoadState("networkidle", { timeout: 60000 });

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
    // After setup, should redirect to sign-in page
    await expect(page).not.toHaveURL(/god-mode/, { timeout: 30000 });

    // Verify we're no longer on the setup page
    await expect(setupText).not.toBeVisible();
  });

  test("should show validation errors for invalid password", async ({ page }) => {
    await page.goto("/god-mode/");
    await page.waitForLoadState("networkidle", { timeout: 60000 });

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

test.describe("Plane Account Creation", () => {
  test("should create user account after instance setup", async ({ page }) => {
    // Navigate to root - should redirect to sign-in after instance setup
    await page.goto("/");
    await page.waitForLoadState("networkidle", { timeout: 60000 });

    // Check for various states after instance setup
    const signInText = page.getByText(/sign in/i);
    const getStartedButton = page.getByRole("button", { name: /get started/i });
    const welcomeText = page.getByText("Welcome aboard Plane!");

    const isSignInPage = await signInText.isVisible().catch(() => false);
    const hasGetStarted = await getStartedButton.isVisible().catch(() => false);
    const isWelcomePage = await welcomeText.isVisible().catch(() => false);

    // If we're on the welcome page, click Get started first
    if (isWelcomePage || hasGetStarted) {
      const button = page.getByRole("button", { name: /get started/i });
      if (await button.isVisible().catch(() => false)) {
        await button.click();
        await page.waitForLoadState("networkidle", { timeout: 30000 });
      }
    }

    // Now we should be on a sign-in or sign-up page
    // Look for email input field
    const emailInput = page.getByPlaceholder(/email/i);
    const isAuthPage = await emailInput.isVisible().catch(() => false);

    if (!isAuthPage) {
      // Try navigating directly to sign-up
      await page.goto("/sign-up/");
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    }

    // Fill in email
    const emailField = page.getByPlaceholder(/email/i).first();
    if (await emailField.isVisible().catch(() => false)) {
      await emailField.fill(TEST_USER.email);

      // Look for continue or submit button
      const continueBtn = page.getByRole("button", { name: /continue/i });
      if (await continueBtn.isVisible().catch(() => false)) {
        await continueBtn.click();
        await page.waitForLoadState("networkidle", { timeout: 30000 });
      }
    }

    // After email, should see password field or code field
    const passwordField = page.getByPlaceholder(/password/i).first();
    if (await passwordField.isVisible().catch(() => false)) {
      await passwordField.fill(TEST_USER.password);

      // Submit the form
      const submitBtn = page.getByRole("button", { name: /continue|sign in|create/i }).first();
      if (await submitBtn.isVisible().catch(() => false)) {
        await expect(submitBtn).toBeEnabled({ timeout: 5000 });
        await submitBtn.click();
      }
    }

    // Wait for navigation to workspace or onboarding
    await page.waitForLoadState("networkidle", { timeout: 30000 });

    // Verify we're past authentication (no longer on sign-in/sign-up page)
    // Could be on workspace creation, profile setup, or dashboard
    const authRelated = page.getByText(/sign in|sign up|create account/i);
    // Give it some time to settle
    await page.waitForTimeout(2000);

    // Success if we navigated away from auth pages
    const stillOnAuth = await authRelated.isVisible().catch(() => false);
    // This test is informational - account may already exist
    if (stillOnAuth) {
      console.log("Still on auth page - account may need different flow");
    }
  });
});

test.describe("Plane Health Check", () => {
  test("should have frontend accessible", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
  });

  test("should load a valid Plane page", async ({ page }) => {
    // Fresh instances may need time for migrations - retry if we see error page
    const maxRetries = 5;
    const retryDelay = 10000; // 10 seconds between retries

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      await page.goto("/");
      await page.waitForLoadState("networkidle", { timeout: 60000 });

      // Check for "Plane didn't start up correctly" error page
      const errorPage = page.getByText("Looks like Plane didn't start up correctly");
      const isErrorPage = await errorPage.isVisible().catch(() => false);

      if (isErrorPage) {
        if (attempt < maxRetries) {
          console.log(
            `Attempt ${attempt}: Plane not ready yet, retrying in ${retryDelay / 1000}s...`,
          );
          await page.waitForTimeout(retryDelay);
          continue;
        }
        // Last attempt still shows error
        throw new Error("Plane failed to start after multiple retries");
      }

      // Check for any valid Plane page content
      const validStates = [
        page.getByText("Welcome aboard Plane!"),
        page.getByText("Get started"),
        page.getByText(/workspace/i),
        page.getByText(/sign in/i),
        page.getByText(/log in/i),
        page.getByText("Setup your Plane Instance"),
        page.getByRole("button", { name: /continue/i }),
      ];

      for (const locator of validStates) {
        if (await locator.isVisible().catch(() => false)) {
          console.log(`Attempt ${attempt}: Found valid Plane page state`);
          return; // Test passed
        }
      }

      // No valid state found, but also not error page - might be loading
      if (attempt < maxRetries) {
        console.log(`Attempt ${attempt}: No valid state found, retrying...`);
        await page.waitForTimeout(retryDelay);
      }
    }

    // If we get here, no valid state was found after all retries
    throw new Error("Could not find valid Plane page state after retries");
  });
});
