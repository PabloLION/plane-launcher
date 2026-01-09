import { createHash } from "node:crypto";
import { basename } from "node:path";

import { type Browser, type Page, chromium } from "@playwright/test";

import { info, warn } from "./logger.js";
import type { ResolvedLauncherConfig } from "./types.js";

export interface OnboardingCredentials {
  workspaceSlug: string;
  userEmail: string;
  apiToken: string;
}

export interface OnboardingOptions {
  frontendUrl: string;
  agentEmail?: string;
  agentPassword?: string;
  headless?: boolean;
}

const DEFAULT_AGENT_EMAIL = "agent@plane.local";
const DEFAULT_AGENT_PASSWORD = "PlaneAgent123!";

/**
 * Generate a workspace slug from the current working directory.
 *
 * Format: `{folder-name}-{4-char-hash}` (e.g., `my-project-a1b2`)
 *
 * The hash disambiguates folders with the same name in different locations.
 * We use MD5 because:
 * - It's built into Node.js (no external dependencies)
 * - It's faster than SHA-256 (~2x)
 * - Security doesn't matter here (just disambiguation, not cryptographic use)
 * - We only use 4 hex chars anyway, so any hash algorithm suffices
 * - No need to reverse the hash (one-way is fine)
 */
export function generateWorkspaceSlug(cwd: string = process.cwd()): string {
  const folderName = basename(cwd)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const hash = createHash("md5").update(cwd).digest("hex").slice(0, 4);

  return `${folderName}-${hash}`;
}

async function waitForNavigation(page: Page, timeout = 30000): Promise<void> {
  await page.waitForLoadState("networkidle", { timeout });
}

async function createWorkspace(
  page: Page,
  slug: string,
  frontendUrl: string,
): Promise<void> {
  info(`Creating workspace with slug: ${slug}`);

  await page.goto(`${frontendUrl}/create-workspace`);
  await waitForNavigation(page);

  // Fill workspace name (same as slug for simplicity)
  const nameInput = page.locator('input[name="name"]');
  await nameInput.fill(slug);

  // Fill workspace slug
  const slugInput = page.locator('input[name="slug"]');
  await slugInput.fill(slug);

  // Submit the form
  const submitButton = page.locator('button[type="submit"]');
  await submitButton.click();

  await waitForNavigation(page);
  info("Workspace created successfully");
}

async function createUserAccount(
  page: Page,
  email: string,
  password: string,
  frontendUrl: string,
): Promise<void> {
  info(`Creating user account: ${email}`);

  await page.goto(`${frontendUrl}/sign-up`);
  await waitForNavigation(page);

  // Fill email
  const emailInput = page.locator('input[name="email"]');
  await emailInput.fill(email);

  // Fill password
  const passwordInput = page.locator('input[name="password"]');
  await passwordInput.fill(password);

  // Submit
  const submitButton = page.locator('button[type="submit"]');
  await submitButton.click();

  await waitForNavigation(page);
  info("User account created successfully");
}

async function generateApiToken(
  page: Page,
  frontendUrl: string,
  workspaceSlug: string,
): Promise<string> {
  info("Generating API token...");

  // Navigate to workspace API tokens settings page
  await page.goto(
    `${frontendUrl}/${workspaceSlug}/settings/account/api-tokens/`,
  );
  await waitForNavigation(page);

  // Click "Create API Token" button
  const createButton = page.locator('button:has-text("Create API Token")');
  await createButton.click();

  // Fill token name
  const tokenNameInput = page.locator('input[placeholder*="token"]');
  await tokenNameInput.fill("plane-launcher-agent");

  // Submit
  const submitButton = page.locator('button:has-text("Create")');
  await submitButton.click();

  // Wait for token to appear and capture it
  const tokenElement = page.locator('[data-testid="api-token-value"]');
  await tokenElement.waitFor({ timeout: 10000 });

  const token = await tokenElement.textContent();
  if (!token) {
    throw new Error("Failed to capture API token");
  }

  info("API token generated successfully");
  return token.trim();
}

export async function runBrowserOnboarding(
  options: OnboardingOptions,
  cwd: string = process.cwd(),
): Promise<OnboardingCredentials> {
  const {
    frontendUrl,
    agentEmail = DEFAULT_AGENT_EMAIL,
    agentPassword = DEFAULT_AGENT_PASSWORD,
    headless = false,
  } = options;

  const workspaceSlug = generateWorkspaceSlug(cwd);

  info(`Starting browser onboarding for workspace: ${workspaceSlug}`);
  info(`Frontend URL: ${frontendUrl}`);

  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({
      headless,
      slowMo: headless ? 0 : 100,
    });

    const context = await browser.newContext();
    const page = await context.newPage();

    // Step 1: Create user account (needed before workspace)
    await createUserAccount(page, agentEmail, agentPassword, frontendUrl);

    // Step 2: Create workspace
    await createWorkspace(page, workspaceSlug, frontendUrl);

    // Step 3: Generate API token
    const apiToken = await generateApiToken(page, frontendUrl, workspaceSlug);

    info("Browser onboarding completed successfully!");

    return {
      workspaceSlug,
      userEmail: agentEmail,
      apiToken,
    };
  } catch (err) {
    warn(`Browser onboarding failed: ${err}`);
    throw err;
  } /* v8 ignore start - finally block handles browser cleanup when launch fails */ finally {
    if (browser) {
      await browser.close();
    }
  }
  /* v8 ignore stop */
}

export async function runOnboarding(
  config: ResolvedLauncherConfig,
  cwd: string = process.cwd(),
): Promise<OnboardingCredentials> {
  return runBrowserOnboarding(
    {
      frontendUrl: config.frontendUrl,
      headless: !config.headed,
    },
    cwd,
  );
}
