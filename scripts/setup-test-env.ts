#!/usr/bin/env tsx
/**
 * Test Environment Setup Script
 *
 * This script sets up the Plane instance for testing:
 * - Completes initial instance setup (god-mode) if fresh
 * - Creates user account if needed
 * - Creates workspace and project
 * - Generates API token and saves to .env.test.local
 *
 * This is NOT a test - it's a prerequisite script that both
 * integration and E2E tests depend on.
 *
 * Usage:
 *   npm run setup:test-env                    # Headless mode (default)
 *   npm run setup:test-env -- --headed        # Show browser window
 *   npm run setup:test-env -- --timestamp     # Add timestamp to workspace slug
 *   HEADED=true tsx scripts/setup-test-env.ts # Env var alternative
 */

import * as fs from "node:fs";
import { type Page, chromium } from "@playwright/test";

// Parse CLI arguments
const args = process.argv.slice(2);
const isHeaded = args.includes("--headed") || process.env.HEADED === "true";
const useTimestamp = args.includes("--timestamp");

/**
 * Generate timestamp string in yyyymmdd-hhmmss format
 */
function generateTimestamp(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const seconds = String(now.getSeconds()).padStart(2, "0");
  return `${year}${month}${day}-${hours}${minutes}${seconds}`;
}

// Configuration
const BASE_URL = process.env.PLANE_URL ?? "http://localhost:9144";
const BASE_WORKSPACE_SLUG = process.env.WORKSPACE_SLUG ?? "smoke-test";
const WORKSPACE_SLUG = useTimestamp
  ? `${BASE_WORKSPACE_SLUG}-${generateTimestamp()}`
  : BASE_WORKSPACE_SLUG;
const API_KEY_FILE = ".env.test.local";

const TEST_ADMIN = {
  firstName: "Smoke Test User",
  lastName: "Admin",
  email: "admin@test.local",
  password: "TestPassword123!",
  company: "Test Company",
};

const TEST_USER = {
  email: "admin@test.local",
  password: "TestPassword123!",
};

/**
 * Handle onboarding flow if present
 */
async function handleOnboarding(
  page: Page,
  workspaceSlug: string,
): Promise<boolean> {
  const profileHeading = page.getByRole("heading", {
    name: /create your profile/i,
  });
  const nameInput = page.getByPlaceholder(/enter your full name/i);

  const isOnboarding =
    page.url().includes("/onboarding") ||
    (await profileHeading.isVisible().catch(() => false)) ||
    (await nameInput.isVisible().catch(() => false));

  if (!isOnboarding) {
    return false;
  }

  console.log("  Onboarding detected - completing minimal setup");
  console.log(`  Starting URL: ${page.url()}`);

  const maxSteps = 10;
  for (let step = 0; step < maxSteps; step++) {
    console.log(`  Step ${step + 1}: URL = ${page.url()}`);
    // Check if we've completed onboarding
    const stillOnboarding =
      page.url().includes("/onboarding") ||
      (await page
        .getByRole("heading", { name: /create your profile/i })
        .isVisible()
        .catch(() => false)) ||
      (await page
        .getByRole("heading", { name: /what role/i })
        .isVisible()
        .catch(() => false)) ||
      (await page
        .getByRole("heading", { name: /how are you planning/i })
        .isVisible()
        .catch(() => false)) ||
      (await page
        .getByPlaceholder(/enter workspace name/i)
        .isVisible()
        .catch(() => false));

    if (!stillOnboarding) {
      console.log("  Onboarding complete");
      break;
    }

    // Role selection step
    const roleHeading = page.getByRole("heading", { name: /what.*role/i });
    const roleVisible = await roleHeading.isVisible().catch(() => false);
    console.log(`  Role heading visible: ${roleVisible}`);
    if (roleVisible) {
      // Wait for DOM to stabilize
      await page.waitForTimeout(1000);

      const developerBtn = page.getByRole("button", { name: /developer/i });
      try {
        if (await developerBtn.isVisible().catch(() => false)) {
          await developerBtn.click({ timeout: 5000 });
          await page.waitForTimeout(500);
        }
      } catch {
        // If click fails, try again with force
        try {
          await developerBtn.click({ force: true, timeout: 5000 });
        } catch {
          // Continue anyway - maybe role is already selected
        }
      }

      const continueBtn = page.getByRole("button", { name: /continue/i });
      const skipBtn = page.getByRole("button", { name: /skip/i });
      try {
        if (await continueBtn.isEnabled().catch(() => false)) {
          await continueBtn.click({ timeout: 5000 });
        } else if (await skipBtn.isVisible().catch(() => false)) {
          await skipBtn.click({ timeout: 5000 });
        }
      } catch {
        // Try with force
        try {
          await continueBtn.click({ force: true, timeout: 5000 });
        } catch {
          // Continue to next step
        }
      }
      await page
        .waitForLoadState("networkidle", { timeout: 15000 })
        .catch(() => {});
      continue;
    }

    // Profile name step
    const nameField = page.getByPlaceholder(/enter your full name/i);
    const nameVisible = await nameField.isVisible().catch(() => false);
    console.log(`  Name field visible: ${nameVisible}`);
    if (nameVisible) {
      await nameField.clear();
      await nameField.fill("Smoke Test User");
      await page.waitForTimeout(1000);

      const continueBtn = page.getByRole("button", { name: /continue/i });
      const skipBtn = page.getByRole("button", { name: /skip/i });

      if (await continueBtn.isEnabled().catch(() => false)) {
        await continueBtn.click();
        await nameField
          .waitFor({ state: "hidden", timeout: 10000 })
          .catch(() => {});
      } else if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click();
        await nameField
          .waitFor({ state: "hidden", timeout: 10000 })
          .catch(() => {});
      }
      await page
        .waitForLoadState("networkidle", { timeout: 15000 })
        .catch(() => {});
      continue;
    }

    // Goals step - skip
    const goalsHeading = page.getByRole("heading", {
      name: /how are you planning/i,
    });
    const skipBtn = page.getByRole("button", { name: /skip/i });
    if (
      (await goalsHeading.isVisible().catch(() => false)) ||
      (await skipBtn.isVisible().catch(() => false))
    ) {
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click();
        await page
          .waitForLoadState("networkidle", { timeout: 15000 })
          .catch(() => {});
      }
      continue;
    }

    // Workspace creation step
    const workspaceInput = page.getByPlaceholder(/enter workspace name/i);
    const workspaceVisible = await workspaceInput
      .isVisible()
      .catch(() => false);
    console.log(`  Workspace input visible: ${workspaceVisible}`);
    if (workspaceVisible) {
      const currentName = await workspaceInput.inputValue().catch(() => "");
      if (!currentName) {
        await workspaceInput.fill("Smoke Test Workspace");
      }

      const slugInput = page.getByRole("textbox", {
        name: /set your workspace's url/i,
      });
      if (await slugInput.isVisible().catch(() => false)) {
        await slugInput.clear();
        await slugInput.fill(workspaceSlug);
      }

      const justMyselfBtn = page.getByRole("button", { name: /just myself/i });
      if (await justMyselfBtn.isVisible().catch(() => false)) {
        await justMyselfBtn.click();
        await page.waitForTimeout(500);
      }

      const createWorkspaceBtn = page.getByRole("button", {
        name: /create workspace/i,
      });
      if (await createWorkspaceBtn.isVisible().catch(() => false)) {
        if (await createWorkspaceBtn.isEnabled().catch(() => false)) {
          await createWorkspaceBtn.click();
          await workspaceInput
            .waitFor({ state: "hidden", timeout: 30000 })
            .catch(() => {});
        }
      }
      await page
        .waitForLoadState("networkidle", { timeout: 30000 })
        .catch(() => {});
      continue;
    }

    break;
  }

  return true;
}

/**
 * Wait for Plane to be ready
 */
async function waitForPlaneReady(page: Page): Promise<void> {
  console.log("Step 1: Checking Plane health...");

  const maxRetries = 5;
  const retryDelay = 10000;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    await page.goto(BASE_URL);
    await page.waitForLoadState("networkidle", { timeout: 60000 });

    const errorPage = page.getByText(
      "Looks like Plane didn't start up correctly",
    );
    const isErrorPage = await errorPage.isVisible().catch(() => false);

    if (isErrorPage) {
      if (attempt < maxRetries) {
        console.log(
          `  Attempt ${attempt}: Plane not ready, retrying in ${retryDelay / 1000}s...`,
        );
        await page.waitForTimeout(retryDelay);
        continue;
      }
      throw new Error("Plane failed to start after multiple retries");
    }

    console.log("  Plane is accessible");
    return;
  }
}

/**
 * Complete initial instance setup (god-mode)
 */
async function setupInstance(page: Page): Promise<void> {
  console.log("Step 2: Checking instance setup...");

  await page.goto(`${BASE_URL}/god-mode/`);
  await page.waitForLoadState("networkidle", { timeout: 60000 });

  const setupText = page.getByText("Setup your Plane Instance");
  const isSetupPage = await setupText.isVisible().catch(() => false);

  if (!isSetupPage) {
    console.log("  Instance already configured");
    return;
  }

  console.log("  Configuring fresh instance...");

  await page.getByPlaceholder("Wilber").fill(TEST_ADMIN.firstName);
  await page.getByPlaceholder("Wright").fill(TEST_ADMIN.lastName);
  await page.getByPlaceholder("name@company.com").fill(TEST_ADMIN.email);
  await page.getByPlaceholder("Company name").fill(TEST_ADMIN.company);
  await page.getByPlaceholder("New password...").fill(TEST_ADMIN.password);
  await page.getByPlaceholder("Confirm password").fill(TEST_ADMIN.password);

  const continueButton = page.getByRole("button", { name: "Continue" });
  await continueButton.click();

  await page.waitForURL((url) => !url.pathname.includes("god-mode"), {
    timeout: 30000,
  });
  console.log("  Instance setup complete");
}

/**
 * Create or sign in user account
 */
async function setupAccount(page: Page): Promise<void> {
  console.log("Step 3: Setting up user account...");

  // Navigate to root page (which shows sign-in form)
  await page.goto(BASE_URL);
  await page.waitForLoadState("networkidle", { timeout: 60000 });

  // Wait for page to fully render (email input with placeholder "name@company.com")
  const emailLocator = page.getByPlaceholder("name@company.com");
  try {
    await emailLocator.waitFor({ state: "visible", timeout: 15000 });
    console.log("  Sign-in form loaded");
  } catch {
    // Email input not visible - might already be authenticated or on different page
    await page.waitForTimeout(2000);
  }
  console.log(`  Current URL after navigation: ${page.url()}`);

  // If we're on onboarding, we're already logged in
  if (page.url().includes("/onboarding")) {
    console.log("  Already on onboarding page - authenticated");
    return;
  }

  // If we're in a workspace URL (not redirected), we're logged in
  if (
    !page.url().includes("sign-in") &&
    !page.url().includes("sign-up") &&
    !page.url().includes("next_path") &&
    page.url() !== `${BASE_URL}/`
  ) {
    console.log("  Already authenticated (in workspace)");
    return;
  }

  // Check for email input on current page
  const emailField = page.getByPlaceholder("name@company.com");
  if (!(await emailField.isVisible().catch(() => false))) {
    // Maybe we're on root/landing page, try to find sign-in link
    const signInLink = page.getByRole("link", { name: /sign in/i });
    if (await signInLink.isVisible().catch(() => false)) {
      console.log("  Clicking sign in link...");
      await signInLink.click();
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    }
  }

  // Re-check for email input
  const emailInput = page.getByPlaceholder("name@company.com");
  if (!(await emailInput.isVisible().catch(() => false))) {
    console.log(`  Warning: No email input found. URL: ${page.url()}`);
    return;
  }

  // Handle welcome page if we landed there
  const getStartedButton = page.getByRole("button", { name: /get started/i });
  if (await getStartedButton.isVisible().catch(() => false)) {
    await getStartedButton.click();
    await page.waitForLoadState("networkidle", { timeout: 30000 });
  }

  // Re-check for email input after any navigation
  const emailInputForLogin = page.getByPlaceholder("name@company.com");
  if (!(await emailInputForLogin.isVisible().catch(() => false))) {
    console.log("  No email input found - may need manual intervention");
    return;
  }

  console.log("  Filling in email...");
  await emailInputForLogin.fill(TEST_USER.email);

  const continueBtn = page.getByRole("button", { name: /continue/i });
  if (await continueBtn.isVisible().catch(() => false)) {
    console.log("  Clicking continue...");
    await continueBtn.click();
    await page.waitForLoadState("networkidle", { timeout: 30000 });
    // Wait a bit for password field to appear
    await page.waitForTimeout(2000);
  }

  // Check if we got redirected after clicking continue (already authenticated)
  const currentUrl = page.url();
  const isOnAuthPage =
    currentUrl.includes("sign-in") ||
    currentUrl.includes("sign-up") ||
    currentUrl === `${BASE_URL}/` ||
    currentUrl.includes("next_path");

  if (!isOnAuthPage) {
    console.log("  Redirected after email - already authenticated");
    console.log(`  Current URL: ${currentUrl}`);
    return;
  }

  // Handle password
  // New accounts use "New password..." placeholder
  const newPasswordField = page.getByPlaceholder(/new password/i).first();
  // Existing accounts use "Enter password" placeholder
  const existingPasswordField = page
    .getByPlaceholder(/enter password/i)
    .first();
  // Fallback: generic password placeholder (for future Plane versions)
  const genericPasswordField = page.getByPlaceholder(/password/i).first();

  const isNewAccount = await newPasswordField.isVisible().catch(() => false);
  const isExistingAccount = await existingPasswordField
    .isVisible()
    .catch(() => false);
  const isGenericPassword =
    !isNewAccount &&
    !isExistingAccount &&
    (await genericPasswordField.isVisible().catch(() => false));

  console.log(`  New account password field: ${isNewAccount}`);
  console.log(`  Existing account password field: ${isExistingAccount}`);
  if (isGenericPassword) {
    console.log("  Generic password field detected (fallback)");
  }

  if (isNewAccount) {
    // New account flow
    console.log("  Filling in new password (new account)...");
    await newPasswordField.fill(TEST_USER.password);

    const confirmPasswordField = page.getByRole("textbox", {
      name: /confirm password/i,
    });
    if (await confirmPasswordField.isVisible().catch(() => false)) {
      await confirmPasswordField.fill(TEST_USER.password);
    }

    const createBtn = page.getByRole("button", { name: /create account/i });
    if (await createBtn.isVisible().catch(() => false)) {
      console.log("  Clicking create account...");
      await createBtn.click();
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    }
  } else if (isExistingAccount) {
    // Existing account flow
    console.log("  Filling in password (existing account)...");
    await existingPasswordField.fill(TEST_USER.password);

    const submitBtn = page
      .getByRole("button", { name: /continue|sign in|go to workspace/i })
      .first();
    if (await submitBtn.isVisible().catch(() => false)) {
      console.log("  Clicking sign in...");
      await submitBtn.click();
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    }
  } else if (isGenericPassword) {
    // Fallback: generic password field (for future Plane versions)
    console.log("  Filling in password (generic field)...");
    await genericPasswordField.fill(TEST_USER.password);

    const submitBtn = page
      .getByRole("button", { name: /continue|sign in|go to workspace/i })
      .first();
    if (await submitBtn.isVisible().catch(() => false)) {
      console.log("  Clicking sign in...");
      await submitBtn.click();
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    }
  } else {
    // No password field found - might be on a different page now
    console.log("  Warning: No password field found after email step");
    console.log(`  Current URL: ${page.url()}`);
  }

  try {
    await page.waitForLoadState("networkidle", { timeout: 30000 });
  } catch {
    // Ignore timeout
  }

  // Handle chrome-error redirect
  if (page.url().includes("chrome-error")) {
    await page.goto(BASE_URL);
    await page.waitForLoadState("networkidle", { timeout: 30000 });
  }

  console.log("  Account setup complete");
}

/**
 * Create a new workspace directly via /create-workspace URL
 */
async function createNewWorkspace(
  page: Page,
  workspaceSlug: string,
): Promise<void> {
  console.log(`  Creating workspace: ${workspaceSlug}`);

  await page.goto(`${BASE_URL}/create-workspace/`);
  await page.waitForLoadState("networkidle", { timeout: 30000 });

  // Fill workspace name
  const nameInput = page.getByPlaceholder(/enter workspace name/i);
  if (await nameInput.isVisible().catch(() => false)) {
    await nameInput.fill(`Smoke Test ${workspaceSlug}`);
    await page.waitForTimeout(500);
  }

  // Fill workspace slug
  const slugInput = page.getByRole("textbox", {
    name: /set your workspace's url/i,
  });
  if (await slugInput.isVisible().catch(() => false)) {
    await slugInput.clear();
    await slugInput.fill(workspaceSlug);
    await page.waitForTimeout(500);
  }

  // Select "Just myself" for workspace size
  const justMyselfBtn = page.getByRole("button", { name: /just myself/i });
  if (await justMyselfBtn.isVisible().catch(() => false)) {
    await justMyselfBtn.click();
    await page.waitForTimeout(500);
  }

  // Click create workspace button
  const createBtn = page.getByRole("button", { name: /create workspace/i });
  if (await createBtn.isVisible().catch(() => false)) {
    if (await createBtn.isEnabled().catch(() => false)) {
      await createBtn.click();
      // Wait for navigation to the new workspace
      await page.waitForURL(
        (url) =>
          url.pathname.includes(workspaceSlug) &&
          !url.pathname.includes("create-workspace"),
        { timeout: 30000 },
      );
    }
  }

  await page.waitForLoadState("networkidle", { timeout: 30000 });
  console.log(`  Workspace created: ${workspaceSlug}`);
}

/**
 * Create workspace if needed
 */
async function setupWorkspace(page: Page): Promise<void> {
  console.log("Step 4: Setting up workspace...");

  // First try to navigate to workspace directly
  try {
    await page.goto(`${BASE_URL}/${WORKSPACE_SLUG}/`);
    await page.waitForLoadState("networkidle", { timeout: 30000 });
  } catch {
    // Navigation can be interrupted by redirects - that's okay
    // Just wait for the page to settle
    await page.waitForTimeout(2000);
    await page
      .waitForLoadState("networkidle", { timeout: 30000 })
      .catch(() => {});
  }

  // Handle chrome-error if we ended up there
  if (page.url().includes("chrome-error")) {
    console.log("  Handling chrome-error redirect...");
    try {
      await page.goto(BASE_URL);
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    } catch {
      // If navigation is interrupted, wait and check where we are
      await page.waitForTimeout(2000);
      await page
        .waitForLoadState("networkidle", { timeout: 30000 })
        .catch(() => {});
    }
  }

  console.log(`  After workspace navigation: ${page.url()}`);

  // Check for "Workspace not found" error page
  const workspaceNotFound = page.getByRole("heading", {
    name: /workspace not found/i,
  });
  const isWorkspaceNotFound = await workspaceNotFound
    .isVisible()
    .catch(() => false);

  // If redirected back to root OR workspace not found page, create workspace
  if (
    page.url().includes("next_path") ||
    page.url() === `${BASE_URL}/` ||
    isWorkspaceNotFound
  ) {
    console.log("  Workspace not found, creating new workspace...");
    await createNewWorkspace(page, WORKSPACE_SLUG);
  }

  // Navigate to workspace again to verify it exists
  await page.goto(`${BASE_URL}/${WORKSPACE_SLUG}/`);
  await page.waitForLoadState("networkidle", { timeout: 30000 });

  // Handle login if redirected
  const emailInput = page.getByPlaceholder("name@company.com");
  if (await emailInput.isVisible().catch(() => false)) {
    await emailInput.fill(TEST_USER.email);

    const continueBtn = page.getByRole("button", { name: /continue/i });
    if (await continueBtn.isVisible().catch(() => false)) {
      await continueBtn.click();
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    }

    const passwordField = page.getByPlaceholder(/password/i).first();
    if (await passwordField.isVisible().catch(() => false)) {
      await passwordField.fill(TEST_USER.password);

      const submitBtn = page
        .getByRole("button", { name: /continue|sign in|go to workspace/i })
        .first();
      if (await submitBtn.isVisible().catch(() => false)) {
        await submitBtn.click();
        await page.waitForLoadState("networkidle", { timeout: 30000 });
      }
    }

    // Handle chrome-error redirect
    if (page.url().includes("chrome-error")) {
      await page.goto(BASE_URL);
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    }
  }

  // Handle onboarding again if redirected there
  await handleOnboarding(page, WORKSPACE_SLUG);

  // Verify workspace exists (check we're actually IN the workspace, not just redirecting to it)
  const currentUrl = page.url();
  const isInWorkspace =
    currentUrl.includes(`/${WORKSPACE_SLUG}/`) &&
    !currentUrl.includes("sign-in") &&
    !currentUrl.includes("sign-up") &&
    !currentUrl.includes("next_path");

  if (isInWorkspace) {
    console.log(`  Workspace '${WORKSPACE_SLUG}' ready`);
    console.log(`  Current URL: ${currentUrl}`);
  } else {
    console.log(`  Warning: Not in workspace. URL: ${currentUrl}`);
  }
}

/**
 * Create API token and save to file
 */
async function setupApiToken(page: Page): Promise<void> {
  console.log("Step 5: Setting up API token...");

  // Check if token already exists
  if (fs.existsSync(API_KEY_FILE)) {
    const content = fs.readFileSync(API_KEY_FILE, "utf-8");
    if (content.includes("PLANE_API_KEY=plane_api_")) {
      console.log("  API token already exists in .env.test.local");
      return;
    }
  }

  // Navigate to API tokens page
  const tokensUrl = `${BASE_URL}/${WORKSPACE_SLUG}/settings/account/api-tokens/`;
  console.log(`  Navigating to: ${tokensUrl}`);
  await page.goto(tokensUrl);
  await page.waitForLoadState("networkidle", { timeout: 30000 });
  console.log(`  Current URL: ${page.url()}`);

  // Handle login redirect if needed
  if (page.url().includes("sign-in") || page.url().includes("sign-up")) {
    console.log("  Redirected to login - authenticating...");
    const emailInputLogin = page.getByPlaceholder("name@company.com");
    if (await emailInputLogin.isVisible().catch(() => false)) {
      await emailInputLogin.fill(TEST_USER.email);
      const continueBtn = page.getByRole("button", { name: /continue/i });
      if (await continueBtn.isVisible().catch(() => false)) {
        await continueBtn.click();
        await page.waitForLoadState("networkidle", { timeout: 30000 });
      }

      const passwordField = page.getByPlaceholder(/password/i).first();
      if (await passwordField.isVisible().catch(() => false)) {
        await passwordField.fill(TEST_USER.password);
        const submitBtn = page
          .getByRole("button", { name: /continue|sign in/i })
          .first();
        if (await submitBtn.isVisible().catch(() => false)) {
          await submitBtn.click();
          await page.waitForLoadState("networkidle", { timeout: 30000 });
        }
      }
    }

    // Handle chrome-error redirect
    if (page.url().includes("chrome-error")) {
      await page.goto(
        `${BASE_URL}/${WORKSPACE_SLUG}/settings/account/api-tokens/`,
      );
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    }

    // If still not on tokens page, navigate again
    if (!page.url().includes("api-tokens")) {
      await page.goto(
        `${BASE_URL}/${WORKSPACE_SLUG}/settings/account/api-tokens/`,
      );
      await page.waitForLoadState("networkidle", { timeout: 30000 });
    }
  }

  // Handle onboarding if redirected
  if (await handleOnboarding(page, WORKSPACE_SLUG)) {
    await page.goto(
      `${BASE_URL}/${WORKSPACE_SLUG}/settings/account/api-tokens/`,
    );
    await page.waitForLoadState("networkidle", { timeout: 30000 });
  }

  // Check if token already exists in UI
  const existingToken = page.getByRole("heading", {
    name: "MCP Integration Test Token",
    level: 5,
  });
  if (await existingToken.isVisible().catch(() => false)) {
    console.log("  Token exists in UI but not saved locally");
    console.log(
      "  Warning: Delete token in Plane UI and re-run to get new key",
    );
    return;
  }

  // Create new token
  const addTokenButton = page
    .getByRole("button", { name: /add.*token/i })
    .first();
  await addTokenButton.click();
  await page.waitForTimeout(1000);

  const titleInput = page.getByRole("textbox", { name: "Title" });
  await titleInput.fill("MCP Integration Test Token");

  const neverExpiresSwitch = page.getByRole("switch");
  await neverExpiresSwitch.click();

  const generateButton = page.getByRole("button", { name: "Generate token" });
  await generateButton.click();

  const keyCreatedHeading = page.getByRole("heading", { name: "Key created" });
  await keyCreatedHeading.waitFor({ timeout: 10000 });

  // Extract token
  const tokenButton = page.getByRole("button", { name: /plane_api_/i });
  const tokenText = await tokenButton.textContent();
  const tokenMatch = tokenText?.match(/plane_api_[a-f0-9]+/);
  const apiToken = tokenMatch?.[0];

  if (!apiToken) {
    throw new Error("Failed to extract API token");
  }

  // Save token to file
  const envContent = `# Generated by setup-test-env.ts - do not commit
PLANE_API_KEY=${apiToken}
PLANE_WORKSPACE_SLUG=${WORKSPACE_SLUG}
PLANE_API_HOST_URL=${BASE_URL}
`;
  fs.writeFileSync(API_KEY_FILE, envContent);
  console.log(`  API token saved to ${API_KEY_FILE}`);

  // Close dialog
  const closeButton = page.getByRole("button", { name: "Close" });
  await closeButton.click();
}

/**
 * Main setup function
 */
async function main(): Promise<void> {
  console.log("=== Plane Test Environment Setup ===\n");
  console.log(`Base URL: ${BASE_URL}`);
  console.log(`Workspace: ${WORKSPACE_SLUG}`);
  console.log(`Mode: ${isHeaded ? "HEADED (browser visible)" : "HEADLESS"}\n`);

  const browser = await chromium.launch({ headless: !isHeaded });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    await waitForPlaneReady(page);
    await setupInstance(page);
    await setupAccount(page);
    await setupWorkspace(page);
    await setupApiToken(page);

    console.log("\n=== Setup Complete ===");
    console.log(`API key saved to: ${API_KEY_FILE}`);
  } catch (error) {
    console.error("\n=== Setup Failed ===");
    console.error(error);
    await page.screenshot({ path: "test-results/setup-error.png" });
    process.exit(1);
  } finally {
    await browser.close();
  }
}

main();
