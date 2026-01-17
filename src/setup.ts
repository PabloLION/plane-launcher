import { createHash } from "node:crypto";
import { basename } from "node:path";

import {
  type Browser,
  type Locator,
  type Page,
  chromium,
} from "@playwright/test";

import { info, warn } from "./logger.js";
import type { ResolvedLauncherConfig } from "./types.js";

/**
 * Selector definition with primary and fallback options.
 * Selectors are tried in order until one matches.
 */
interface SelectorDef {
  /** Human-readable name for logging */
  name: string;
  /** Ordered list of selectors to try (first match wins) */
  selectors: string[];
}

/**
 * Try multiple selectors in order, return first match.
 * Logs warning if fallback selector is used.
 */
async function findElement(page: Page, def: SelectorDef): Promise<Locator> {
  for (let i = 0; i < def.selectors.length; i++) {
    const selector = def.selectors[i];
    const locator = page.locator(selector);
    const count = await locator.count();

    if (count > 0) {
      if (i > 0) {
        warn(
          `Primary selector for "${def.name}" failed, using fallback #${i + 1}. ` +
            `Plane UI may have changed. Primary: "${def.selectors[0]}", Used: "${selector}"`,
        );
      }
      return locator.first();
    }
  }

  // No selector matched - throw with helpful message
  throw new Error(
    `Element "${def.name}" not found. Tried selectors: ${def.selectors.join(", ")}. Plane UI may have changed significantly.`,
  );
}

/**
 * Selector definitions for all UI elements.
 * Primary selectors use stable patterns (data-testid, name, role).
 * Fallbacks use text-based patterns as last resort.
 */
const SELECTORS = {
  emailInput: {
    name: "email input",
    selectors: ['input[name="email"]', 'input[type="email"]', "#email"],
  },
  passwordInput: {
    name: "password input",
    selectors: [
      'input[name="password"]',
      'input[type="password"]',
      "#password",
    ],
  },
  confirmPasswordInput: {
    name: "confirm password input",
    selectors: [
      'input[name="confirm_password"]',
      'input[name="confirmPassword"]',
      "#confirm_password",
    ],
  },
  submitButton: {
    name: "submit button",
    selectors: ['button[type="submit"]', "button:has-text('Submit')"],
  },
  errorMessage: {
    name: "error message",
    selectors: [
      '[data-testid="error-message"]',
      '[role="alert"]',
      ".error-message",
      ".error",
    ],
  },
  workspaceNameInput: {
    name: "workspace name input",
    selectors: [
      'input[name="name"]',
      'input[placeholder*="name" i]',
      "#workspace-name",
    ],
  },
  workspaceSlugInput: {
    name: "workspace slug input",
    selectors: [
      'input[name="slug"]',
      'input[placeholder*="slug" i]',
      "#workspace-slug",
    ],
  },
  createApiTokenButton: {
    name: "create API token button",
    selectors: [
      '[data-testid="create-api-token-button"]',
      'button[aria-label*="create" i][aria-label*="token" i]',
      "button:has-text('Create API Token')",
      "button:has-text('Add API Token')",
      "button:has-text('New Token')",
    ],
  },
  tokenNameInput: {
    name: "token name input",
    selectors: [
      '[data-testid="token-name-input"]',
      'input[name="token_name"]',
      'input[name="tokenName"]',
      'input[placeholder*="token" i]',
      'input[placeholder*="name" i]',
    ],
  },
  createTokenSubmitButton: {
    name: "create token submit button",
    selectors: [
      '[data-testid="create-token-submit"]',
      'button[type="submit"]:has-text("Create")',
      "button:has-text('Create')",
      "button:has-text('Generate')",
    ],
  },
  apiTokenValue: {
    name: "API token value",
    selectors: [
      '[data-testid="api-token-value"]',
      '[data-testid="token-value"]',
      ".api-token-value",
      "code",
    ],
  },
} as const satisfies Record<string, SelectorDef>;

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

export interface AdminSetupOptions {
  frontendUrl: string;
  adminEmail?: string;
  adminPassword?: string;
  headless?: boolean;
}

const DEFAULT_AGENT_PASSWORD = "PlaneAgent123!";
const DEFAULT_ADMIN_EMAIL = "admin@plane.local";
const DEFAULT_ADMIN_PASSWORD = "PlaneAdmin123!";

/**
 * Generate agent email from workspace slug.
 * Format: agent-{workspace-slug}@plane.local
 * This ensures each workspace has a unique agent account.
 */
export function generateAgentEmail(workspaceSlug: string): string {
  return `agent-${workspaceSlug}@plane.local`;
}

/**
 * Get agent password from AGENT_PASSWORD env var or use default.
 */
export function getAgentPassword(): string {
  return process.env.AGENT_PASSWORD ?? DEFAULT_AGENT_PASSWORD;
}

/** Browser launch options: headless mode uses no slowMo, visible mode uses 100ms */
function buildLaunchOptions(headless: boolean): {
  headless: boolean;
  slowMo: number;
} {
  return { headless, slowMo: headless ? 0 : 100 };
}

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

/** Fill email/password form and submit */
async function submitAuthForm(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  const emailInput = await findElement(page, SELECTORS.emailInput);
  await emailInput.fill(email);

  const passwordInput = await findElement(page, SELECTORS.passwordInput);
  await passwordInput.fill(password);

  const submitButton = await findElement(page, SELECTORS.submitButton);
  await submitButton.click();

  await waitForNavigation(page);
}

/**
 * Check if workspace exists by navigating to it.
 * Returns true if workspace is accessible, false otherwise.
 */
async function checkWorkspaceExistsBrowser(
  page: Page,
  slug: string,
  frontendUrl: string,
): Promise<boolean> {
  info(`Checking if workspace exists: ${slug}`);

  await page.goto(`${frontendUrl}/${slug}`);
  await waitForNavigation(page);

  const currentUrl = page.url();

  // If we're still on the workspace URL (not redirected to 404 or create-workspace),
  // the workspace exists and we have access
  const exists =
    currentUrl.includes(`/${slug}`) &&
    !currentUrl.includes("/create-workspace") &&
    !currentUrl.includes("/404") &&
    !currentUrl.includes("/error");

  info(
    exists
      ? `Found existing workspace: ${slug}`
      : `Workspace not found: ${slug}`,
  );

  return exists;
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
  const nameInput = await findElement(page, SELECTORS.workspaceNameInput);
  await nameInput.fill(slug);

  // Fill workspace slug
  const slugInput = await findElement(page, SELECTORS.workspaceSlugInput);
  await slugInput.fill(slug);

  // Submit the form
  const submitButton = await findElement(page, SELECTORS.submitButton);
  await submitButton.click();

  await waitForNavigation(page);
  info("Workspace created successfully");
}

async function attemptSignup(
  page: Page,
  email: string,
  password: string,
  frontendUrl: string,
): Promise<boolean> {
  await page.goto(`${frontendUrl}/sign-up`);
  await waitForNavigation(page);
  await submitAuthForm(page, email, password);

  // Check for duplicate email error (account already exists)
  // Note: We don't use findElement here because error might not exist (success case)
  let hasError = false;
  let errorText = "";
  for (const selector of SELECTORS.errorMessage.selectors) {
    const errorElement = page.locator(selector);
    const count = await errorElement.count();
    if (count > 0) {
      hasError = true;
      errorText = (await errorElement.first().textContent()) ?? "";
      break;
    }
  }

  if (hasError) {
    if (
      errorText.toLowerCase().includes("already") ||
      errorText.toLowerCase().includes("exist")
    ) {
      return false; // Account exists, need to login
    }
  }

  const currentUrl = page.url();
  return !currentUrl.includes("/sign-up");
}

async function attemptLogin(
  page: Page,
  email: string,
  password: string,
  frontendUrl: string,
): Promise<boolean> {
  await page.goto(`${frontendUrl}/sign-in`);
  await waitForNavigation(page);
  await submitAuthForm(page, email, password);

  const currentUrl = page.url();
  return !currentUrl.includes("/sign-in");
}

async function createUserAccount(
  page: Page,
  email: string,
  password: string,
  frontendUrl: string,
): Promise<void> {
  info(`Creating user account: ${email}`);

  // Try signup first
  const signupSuccess = await attemptSignup(page, email, password, frontendUrl);

  if (signupSuccess) {
    info("User account created successfully");
    return;
  }

  // Signup failed (likely account exists), try login
  info("Account may already exist, attempting login...");
  const loginSuccess = await attemptLogin(page, email, password, frontendUrl);

  if (loginSuccess) {
    info("Logged in to existing account successfully");
    return;
  }

  // Both failed - throw error with config suggestion
  throw new Error(
    `Failed to create or login to agent account (${email}). If the account exists with a different password, set AGENT_PASSWORD environment variable.`,
  );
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
  const createButton = await findElement(page, SELECTORS.createApiTokenButton);
  await createButton.click();

  // Fill token name
  const tokenNameInput = await findElement(page, SELECTORS.tokenNameInput);
  await tokenNameInput.fill("plane-launcher-agent");

  // Submit
  const submitButton = await findElement(
    page,
    SELECTORS.createTokenSubmitButton,
  );
  await submitButton.click();

  // Wait for token to appear and capture it
  // Try each selector until we find the token value
  let token: string | null = null;
  for (const selector of SELECTORS.apiTokenValue.selectors) {
    try {
      const tokenElement = page.locator(selector);
      await tokenElement.waitFor({ timeout: 5000 });
      token = await tokenElement.textContent();
      if (token?.trim()) {
        break;
      }
    } catch {
      // Try next selector
    }
  }

  if (!token) {
    throw new Error(
      `Failed to capture API token. Tried selectors: ${SELECTORS.apiTokenValue.selectors.join(", ")}. Plane UI may have changed.`,
    );
  }

  info("API token generated successfully");
  return token.trim();
}

/**
 * Complete Plane admin setup for fresh instances.
 * This creates the initial admin account and sets is_setup_done=true.
 * Should only be called when is_setup_done=false (fresh instance).
 */
export async function runAdminSetup(options: AdminSetupOptions): Promise<void> {
  const {
    frontendUrl,
    adminEmail = DEFAULT_ADMIN_EMAIL,
    adminPassword = DEFAULT_ADMIN_PASSWORD,
    headless = false,
  } = options;

  info("Starting admin setup for fresh Plane instance...");
  info(`Admin email: ${adminEmail}`);

  let browser: Browser | null = null;

  try {
    browser = await chromium.launch(buildLaunchOptions(headless));

    const context = await browser.newContext();
    const page = await context.newPage();

    // Navigate to frontend - fresh instance redirects to god-mode setup
    await page.goto(frontendUrl);
    await waitForNavigation(page);

    // Wait for and fill the admin email field
    const emailInput = await findElement(page, SELECTORS.emailInput);
    await emailInput.fill(adminEmail);

    // Fill password
    const passwordInput = await findElement(page, SELECTORS.passwordInput);
    await passwordInput.fill(adminPassword);

    // Look for confirm password field (if exists in setup flow)
    // Note: We don't use findElement here because the field might not exist
    let confirmFound = false;
    for (const selector of SELECTORS.confirmPasswordInput.selectors) {
      const confirmPasswordInput = page.locator(selector);
      if ((await confirmPasswordInput.count()) > 0) {
        await confirmPasswordInput.fill(adminPassword);
        confirmFound = true;
        break;
      }
    }
    if (!confirmFound) {
      info("No confirm password field found (may not be required)");
    }

    // Submit the form
    const submitButton = await findElement(page, SELECTORS.submitButton);
    await submitButton.click();

    await waitForNavigation(page);
    info("Admin setup completed successfully!");
  } catch (err) {
    warn(`Admin setup failed: ${err}`);
    throw err;
  } /* v8 ignore start - finally block handles browser cleanup when launch fails */ finally {
    if (browser) {
      await browser.close();
    }
  }
  /* v8 ignore stop */
}

export async function runBrowserOnboarding(
  options: OnboardingOptions,
  cwd: string = process.cwd(),
): Promise<OnboardingCredentials> {
  const { frontendUrl, headless = false } = options;

  const workspaceSlug = generateWorkspaceSlug(cwd);

  // Agent email derived from workspace slug, password from env var or default
  const agentEmail = options.agentEmail ?? generateAgentEmail(workspaceSlug);
  const agentPassword = options.agentPassword ?? getAgentPassword();

  info(`Starting browser onboarding for workspace: ${workspaceSlug}`);
  info(`Frontend URL: ${frontendUrl}`);

  let browser: Browser | null = null;

  try {
    browser = await chromium.launch(buildLaunchOptions(headless));

    const context = await browser.newContext();
    const page = await context.newPage();

    // Step 1: Create or login to user account
    await createUserAccount(page, agentEmail, agentPassword, frontendUrl);

    // Step 2: Check if workspace already exists (partial recovery scenario)
    const workspaceExists = await checkWorkspaceExistsBrowser(
      page,
      workspaceSlug,
      frontendUrl,
    );

    // Step 3: Create workspace if needed
    if (!workspaceExists) {
      await createWorkspace(page, workspaceSlug, frontendUrl);
    }

    // Step 4: Generate API token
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
