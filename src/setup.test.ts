import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildDefaultConfig } from "./config.js";

// Use vi.hoisted to create mocks that are hoisted with vi.mock
const {
  mockFill,
  mockClick,
  mockWaitFor,
  mockTextContent,
  mockCount,
  mockFirst,
  mockGoto,
  mockWaitForLoadState,
  mockLocatorFn,
  mockUrl,
  mockClose,
  mockLaunch,
  mockLocator,
  mockPage,
  mockContext,
  mockBrowser,
} = vi.hoisted(() => {
  const mockFill = vi.fn();
  const mockClick = vi.fn();
  const mockWaitFor = vi.fn();
  const mockTextContent = vi.fn();
  const mockCount = vi.fn();
  const mockFirst = vi.fn();
  const mockGoto = vi.fn();
  const mockWaitForLoadState = vi.fn();
  const mockLocatorFn = vi.fn();
  const mockUrl = vi.fn();
  const mockClose = vi.fn();
  const mockLaunch = vi.fn();

  const mockLocator = {
    fill: mockFill,
    click: mockClick,
    waitFor: mockWaitFor,
    textContent: mockTextContent,
    count: mockCount,
    first: mockFirst,
  };

  const mockPage = {
    goto: mockGoto,
    waitForLoadState: mockWaitForLoadState,
    locator: mockLocatorFn,
    url: mockUrl,
  };

  const mockContext = {
    newPage: vi.fn(),
  };

  const mockBrowser = {
    newContext: vi.fn(),
    close: mockClose,
  };

  return {
    mockFill,
    mockClick,
    mockWaitFor,
    mockTextContent,
    mockCount,
    mockFirst,
    mockGoto,
    mockWaitForLoadState,
    mockLocatorFn,
    mockUrl,
    mockClose,
    mockLaunch,
    mockLocator,
    mockPage,
    mockContext,
    mockBrowser,
  };
});

vi.mock("@playwright/test", () => ({
  chromium: {
    launch: mockLaunch,
  },
}));

import {
  generateAgentEmail,
  generateWorkspaceSlug,
  getAgentPassword,
  runAdminSetup,
  runBrowserOnboarding,
  runOnboarding,
} from "./setup.js";

describe("generateWorkspaceSlug", () => {
  it("generates slug from folder name and hash", () => {
    const slug = generateWorkspaceSlug("/Users/test/my-project");

    expect(slug).toMatch(/^my-project-[a-f0-9]{4}$/);
  });

  it("handles special characters in folder name", () => {
    const slug = generateWorkspaceSlug("/Users/test/My_Project.Name");

    expect(slug).toMatch(/^my-project-name-[a-f0-9]{4}$/);
  });

  it("handles spaces in folder name", () => {
    const slug = generateWorkspaceSlug("/Users/test/My Project");

    expect(slug).toMatch(/^my-project-[a-f0-9]{4}$/);
  });

  it("generates consistent hash for same path", () => {
    const slug1 = generateWorkspaceSlug("/Users/test/project");
    const slug2 = generateWorkspaceSlug("/Users/test/project");

    expect(slug1).toBe(slug2);
  });

  it("generates different hash for different paths", () => {
    const slug1 = generateWorkspaceSlug("/Users/test/project-a");
    const slug2 = generateWorkspaceSlug("/Users/test/project-b");

    expect(slug1).not.toBe(slug2);
  });

  it("same folder name in different locations gets different hash", () => {
    const slug1 = generateWorkspaceSlug("/Users/alice/project");
    const slug2 = generateWorkspaceSlug("/Users/bob/project");

    // Same base name but different hash due to different full path
    expect(slug1.slice(0, -5)).toBe(slug2.slice(0, -5)); // "project-" part
    expect(slug1.slice(-4)).not.toBe(slug2.slice(-4)); // hash part differs
  });

  it("handles folder name with leading/trailing dashes", () => {
    const slug = generateWorkspaceSlug("/Users/test/--my-project--");

    expect(slug).toMatch(/^my-project-[a-f0-9]{4}$/);
  });

  it("handles folder name with multiple consecutive special chars", () => {
    const slug = generateWorkspaceSlug("/Users/test/my___project...name");

    expect(slug).toMatch(/^my-project-name-[a-f0-9]{4}$/);
  });
});

describe("generateAgentEmail", () => {
  it("generates email from workspace slug", () => {
    const email = generateAgentEmail("my-project-a1b2");
    expect(email).toBe("agent-my-project-a1b2@plane.local");
  });

  it("handles complex workspace slugs", () => {
    const email = generateAgentEmail("complex-project-name-1234");
    expect(email).toBe("agent-complex-project-name-1234@plane.local");
  });
});

describe("getAgentPassword", () => {
  const originalEnv = process.env.AGENT_PASSWORD;

  afterEach(() => {
    if (originalEnv !== undefined) {
      process.env.AGENT_PASSWORD = originalEnv;
    } else {
      // biome-ignore lint/performance/noDelete: process.env requires delete, = undefined becomes string "undefined"
      delete process.env.AGENT_PASSWORD;
    }
  });

  it("returns default password when AGENT_PASSWORD not set", () => {
    // biome-ignore lint/performance/noDelete: process.env requires delete, = undefined becomes string "undefined"
    delete process.env.AGENT_PASSWORD;
    const password = getAgentPassword();
    expect(password).toBe("PlaneAgent123!");
  });

  it("returns env var password when AGENT_PASSWORD is set", () => {
    process.env.AGENT_PASSWORD = "CustomSecure123!";
    const password = getAgentPassword();
    expect(password).toBe("CustomSecure123!");
  });
});

describe("runBrowserOnboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset mock implementations
    mockFill.mockResolvedValue(undefined);
    mockClick.mockResolvedValue(undefined);
    mockWaitFor.mockResolvedValue(undefined);
    mockTextContent.mockResolvedValue("mock-api-token-12345");
    mockCount.mockResolvedValue(0); // No error elements by default
    mockFirst.mockReturnValue({ textContent: mockTextContent });
    mockGoto.mockResolvedValue(undefined);
    mockWaitForLoadState.mockResolvedValue(undefined);
    mockLocatorFn.mockReturnValue(mockLocator);
    mockUrl.mockReturnValue("http://localhost:9144/dashboard"); // Navigated away from signup/signin
    mockContext.newPage.mockResolvedValue(mockPage);
    mockBrowser.newContext.mockResolvedValue(mockContext);
    mockClose.mockResolvedValue(undefined);
    mockLaunch.mockResolvedValue(mockBrowser);
  });

  it("launches browser and completes onboarding flow", async () => {
    const result = await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
      },
      "/Users/test/my-project",
    );

    expect(result.workspaceSlug).toMatch(/^my-project-[a-f0-9]{4}$/);
    // Agent email is derived from workspace slug
    expect(result.userEmail).toMatch(
      /^agent-my-project-[a-f0-9]{4}@plane\.local$/,
    );
    expect(result.apiToken).toBe("mock-api-token-12345");
  });

  it("uses custom agent email and password", async () => {
    const result = await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
        agentEmail: "custom@example.com",
        agentPassword: "CustomPass123!",
      },
      "/Users/test/project",
    );

    expect(result.userEmail).toBe("custom@example.com");
  });

  it("respects headless option", async () => {
    await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
        headless: true,
      },
      "/Users/test/project",
    );

    expect(mockLaunch).toHaveBeenCalledWith({
      headless: true,
      slowMo: 0,
    });
  });

  it("uses slowMo when not headless", async () => {
    await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
        headless: false,
      },
      "/Users/test/project",
    );

    expect(mockLaunch).toHaveBeenCalledWith({
      headless: false,
      slowMo: 100,
    });
  });

  it("navigates to correct pages during onboarding", async () => {
    await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
      },
      "/Users/test/project",
    );

    expect(mockGoto).toHaveBeenCalledWith("http://localhost:9144/sign-up");
    expect(mockGoto).toHaveBeenCalledWith(
      "http://localhost:9144/create-workspace",
    );
    // API tokens URL includes workspace slug (project-XXXX format)
    expect(mockGoto).toHaveBeenCalledWith(
      expect.stringMatching(
        /http:\/\/localhost:9144\/project-[a-f0-9]{4}\/settings\/account\/api-tokens\//,
      ),
    );
  });

  it("fills form fields correctly", async () => {
    await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
        agentEmail: "test@example.com",
        agentPassword: "TestPass123!",
      },
      "/Users/test/project",
    );

    // Verify email and password were filled
    expect(mockFill).toHaveBeenCalledWith("test@example.com");
    expect(mockFill).toHaveBeenCalledWith("TestPass123!");
  });

  it("closes browser after successful onboarding", async () => {
    await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
      },
      "/Users/test/project",
    );

    expect(mockClose).toHaveBeenCalled();
  });

  it("closes browser even when onboarding fails", async () => {
    mockGoto.mockRejectedValueOnce(new Error("Navigation failed"));

    await expect(
      runBrowserOnboarding(
        {
          frontendUrl: "http://localhost:9144",
        },
        "/Users/test/project",
      ),
    ).rejects.toThrow("Navigation failed");

    expect(mockClose).toHaveBeenCalled();
  });

  it("handles browser launch failure gracefully", async () => {
    mockLaunch.mockRejectedValueOnce(new Error("Browser launch failed"));

    await expect(
      runBrowserOnboarding(
        {
          frontendUrl: "http://localhost:9144",
        },
        "/Users/test/project",
      ),
    ).rejects.toThrow("Browser launch failed");

    // Browser.close() should NOT be called since browser was never created
    expect(mockClose).not.toHaveBeenCalled();
  });

  it("throws error when API token capture fails", async () => {
    mockTextContent.mockResolvedValueOnce(null);

    await expect(
      runBrowserOnboarding(
        {
          frontendUrl: "http://localhost:9144",
        },
        "/Users/test/project",
      ),
    ).rejects.toThrow("Failed to capture API token");
  });

  it("trims whitespace from captured API token", async () => {
    mockTextContent.mockResolvedValueOnce("  token-with-spaces  ");

    const result = await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
      },
      "/Users/test/project",
    );

    expect(result.apiToken).toBe("token-with-spaces");
  });

  it("falls back to login when signup fails (account exists)", async () => {
    // First URL check returns signup page (signup failed)
    // Second URL check returns dashboard (login succeeded)
    mockUrl
      .mockReturnValueOnce("http://localhost:9144/sign-up")
      .mockReturnValueOnce("http://localhost:9144/dashboard");

    const result = await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
      },
      "/Users/test/project",
    );

    // Should have navigated to both signup and signin
    expect(mockGoto).toHaveBeenCalledWith("http://localhost:9144/sign-up");
    expect(mockGoto).toHaveBeenCalledWith("http://localhost:9144/sign-in");
    expect(result.apiToken).toBe("mock-api-token-12345");
  });

  it("falls back to login when error message indicates existing account", async () => {
    // Error element found with "already exists" message
    mockCount.mockResolvedValueOnce(1); // Error element exists
    mockFirst.mockReturnValue({
      textContent: vi.fn().mockResolvedValue("Email already exists"),
    });
    // After login, URL shows dashboard (success)
    mockUrl.mockReturnValueOnce("http://localhost:9144/dashboard");

    const result = await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
      },
      "/Users/test/project",
    );

    expect(mockGoto).toHaveBeenCalledWith("http://localhost:9144/sign-in");
    expect(result.apiToken).toBe("mock-api-token-12345");
  });

  it("throws error with password config suggestion when both signup and login fail", async () => {
    // Both signup and login fail (URL stays on auth pages)
    mockUrl
      .mockReturnValueOnce("http://localhost:9144/sign-up") // Signup failed
      .mockReturnValueOnce("http://localhost:9144/sign-in"); // Login failed

    await expect(
      runBrowserOnboarding(
        {
          frontendUrl: "http://localhost:9144",
          agentEmail: "test@example.com",
        },
        "/Users/test/project",
      ),
    ).rejects.toThrow(
      "Failed to create or login to agent account (test@example.com)",
    );
  });

  it("error message includes password configuration hint", async () => {
    mockUrl
      .mockReturnValueOnce("http://localhost:9144/sign-up")
      .mockReturnValueOnce("http://localhost:9144/sign-in");

    await expect(
      runBrowserOnboarding(
        {
          frontendUrl: "http://localhost:9144",
        },
        "/Users/test/project",
      ),
    ).rejects.toThrow("set AGENT_PASSWORD environment variable");
  });

  it("skips workspace creation when workspace already exists (partial recovery)", async () => {
    // Reset mock and set up dynamic URL tracking
    mockUrl.mockReset();
    let urlCallCount = 0;
    mockUrl.mockImplementation(() => {
      urlCallCount++;
      if (urlCallCount === 1) return "http://localhost:9144/dashboard"; // Signup succeeded
      // For workspace check, return URL with the actual slug (workspace exists)
      const gotoCallCount = mockGoto.mock.calls.length;
      if (gotoCallCount > 0) {
        const lastGoto = mockGoto.mock.calls[gotoCallCount - 1][0] as string;
        if (
          lastGoto.match(/project-[a-f0-9]{4}$/) &&
          !lastGoto.includes("/create-workspace")
        ) {
          return lastGoto; // Same URL means workspace exists
        }
      }
      return "http://localhost:9144/dashboard";
    });

    const result = await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
      },
      "/Users/test/project",
    );

    const gotoCallArgs = mockGoto.mock.calls.map((call) => call[0] as string);
    // Verify workspace check URL was visited
    expect(
      gotoCallArgs.some((url) => url.match(/\/project-[a-f0-9]{4}$/)),
    ).toBe(true);
    // Verify workspace creation was NOT attempted
    expect(
      gotoCallArgs.find((url) => url.includes("/create-workspace")),
    ).toBeUndefined();
    // Should still generate API token
    expect(result.apiToken).toBe("mock-api-token-12345");
  });

  it("creates workspace when workspace does not exist", async () => {
    // Reset mock and set up dynamic URL tracking
    mockUrl.mockReset();
    let urlCallCount = 0;
    mockUrl.mockImplementation(() => {
      urlCallCount++;
      if (urlCallCount === 1) return "http://localhost:9144/dashboard"; // Signup succeeded
      // For workspace check, return URL indicating redirect to create-workspace
      if (urlCallCount === 2) return "http://localhost:9144/create-workspace";
      return "http://localhost:9144/dashboard";
    });

    const result = await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
      },
      "/Users/test/project",
    );

    // Should navigate to create-workspace page
    const gotoCallArgs = mockGoto.mock.calls.map((call) => call[0] as string);
    expect(
      gotoCallArgs.find((url) => url.includes("/create-workspace")),
    ).toBeDefined();
    expect(result.apiToken).toBe("mock-api-token-12345");
  });

  it("handles full partial recovery: login fallback + existing workspace", async () => {
    // This tests the complete partial recovery scenario:
    // 1. Account exists (signup fails, login succeeds)
    // 2. Workspace exists (skip creation)
    // 3. Generate new token

    // Reset and set up fresh mock for URL tracking
    mockUrl.mockReset();

    // Track calls dynamically
    let urlCallCount = 0;
    mockUrl.mockImplementation(() => {
      urlCallCount++;
      if (urlCallCount === 1) return "http://localhost:9144/sign-up"; // Signup failed
      if (urlCallCount === 2) return "http://localhost:9144/dashboard"; // Login succeeded
      // For workspace check, return URL with the actual slug
      const gotoCallCount = mockGoto.mock.calls.length;
      if (gotoCallCount > 0) {
        const lastGoto = mockGoto.mock.calls[gotoCallCount - 1][0] as string;
        // If checking workspace, return URL that contains the slug (workspace exists)
        if (
          lastGoto.match(/project-[a-f0-9]{4}$/) &&
          !lastGoto.includes("/create-workspace")
        ) {
          return lastGoto; // Same URL means workspace exists
        }
      }
      return "http://localhost:9144/dashboard"; // Default
    });

    const result = await runBrowserOnboarding(
      {
        frontendUrl: "http://localhost:9144",
      },
      "/Users/test/project",
    );

    const gotoCallArgs = mockGoto.mock.calls.map((call) => call[0] as string);

    // Verify login was attempted (signup failed first)
    expect(gotoCallArgs).toContainEqual("http://localhost:9144/sign-in");
    // Verify workspace creation was skipped
    expect(gotoCallArgs).not.toContainEqual(
      "http://localhost:9144/create-workspace",
    );
    // Verify token was still generated
    expect(result.apiToken).toBe("mock-api-token-12345");
  });
});

describe("runOnboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFill.mockResolvedValue(undefined);
    mockClick.mockResolvedValue(undefined);
    mockWaitFor.mockResolvedValue(undefined);
    mockTextContent.mockResolvedValue("mock-api-token-12345");
    mockCount.mockResolvedValue(0);
    mockFirst.mockReturnValue({ textContent: mockTextContent });
    mockGoto.mockResolvedValue(undefined);
    mockWaitForLoadState.mockResolvedValue(undefined);
    mockLocatorFn.mockReturnValue(mockLocator);
    mockUrl.mockReturnValue("http://localhost:8080/dashboard");
    mockContext.newPage.mockResolvedValue(mockPage);
    mockBrowser.newContext.mockResolvedValue(mockContext);
    mockClose.mockResolvedValue(undefined);
    mockLaunch.mockResolvedValue(mockBrowser);
  });

  it("calls runBrowserOnboarding with config values", async () => {
    const config = {
      ...buildDefaultConfig(),
      frontendUrl: "http://localhost:8080",
      headed: false,
    };

    const result = await runOnboarding(config, "/Users/test/project");

    expect(result.workspaceSlug).toMatch(/^project-[a-f0-9]{4}$/);
  });

  it("sets headless based on config.headed", async () => {
    const config = {
      ...buildDefaultConfig(),
      frontendUrl: "http://localhost:8080",
      headed: true,
    };

    await runOnboarding(config, "/Users/test/project");

    // headed: true means headless: false
    expect(mockLaunch).toHaveBeenCalledWith({
      headless: false,
      slowMo: 100,
    });
  });

  it("defaults to headless when headed not specified", async () => {
    const config = {
      ...buildDefaultConfig(),
      frontendUrl: "http://localhost:8080",
    };

    await runOnboarding(config, "/Users/test/project");

    // headed: undefined means headless: true (default)
    expect(mockLaunch).toHaveBeenCalledWith({
      headless: true,
      slowMo: 0,
    });
  });
});

describe("runAdminSetup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFill.mockResolvedValue(undefined);
    mockClick.mockResolvedValue(undefined);
    mockWaitFor.mockResolvedValue(undefined);
    mockCount.mockResolvedValue(0); // No confirm password field by default
    mockGoto.mockResolvedValue(undefined);
    mockWaitForLoadState.mockResolvedValue(undefined);
    mockLocatorFn.mockReturnValue(mockLocator);
    mockContext.newPage.mockResolvedValue(mockPage);
    mockBrowser.newContext.mockResolvedValue(mockContext);
    mockClose.mockResolvedValue(undefined);
    mockLaunch.mockResolvedValue(mockBrowser);
  });

  it("launches browser and completes admin setup", async () => {
    await runAdminSetup({
      frontendUrl: "http://localhost:9144",
    });

    expect(mockLaunch).toHaveBeenCalled();
    expect(mockGoto).toHaveBeenCalledWith("http://localhost:9144");
    expect(mockClose).toHaveBeenCalled();
  });

  it("uses default admin credentials", async () => {
    await runAdminSetup({
      frontendUrl: "http://localhost:9144",
    });

    expect(mockFill).toHaveBeenCalledWith("admin@plane.local");
    expect(mockFill).toHaveBeenCalledWith("PlaneAdmin123!");
  });

  it("uses custom admin credentials when provided", async () => {
    await runAdminSetup({
      frontendUrl: "http://localhost:9144",
      adminEmail: "custom-admin@example.com",
      adminPassword: "CustomAdmin123!",
    });

    expect(mockFill).toHaveBeenCalledWith("custom-admin@example.com");
    expect(mockFill).toHaveBeenCalledWith("CustomAdmin123!");
  });

  it("fills confirm password when field exists", async () => {
    mockCount.mockResolvedValue(1); // Confirm password field exists

    await runAdminSetup({
      frontendUrl: "http://localhost:9144",
      adminPassword: "TestPass123!",
    });

    // Password should be filled twice (password + confirm)
    expect(mockFill).toHaveBeenCalledWith("TestPass123!");
    // The fill is called 3 times: email, password, confirm password
    expect(mockFill).toHaveBeenCalledTimes(3);
  });

  it("skips confirm password when field does not exist", async () => {
    mockCount.mockResolvedValue(0); // No confirm password field

    await runAdminSetup({
      frontendUrl: "http://localhost:9144",
    });

    // Only email and password filled (2 times)
    expect(mockFill).toHaveBeenCalledTimes(2);
  });

  it("respects headless option", async () => {
    await runAdminSetup({
      frontendUrl: "http://localhost:9144",
      headless: true,
    });

    expect(mockLaunch).toHaveBeenCalledWith({
      headless: true,
      slowMo: 0,
    });
  });

  it("uses slowMo when not headless", async () => {
    await runAdminSetup({
      frontendUrl: "http://localhost:9144",
      headless: false,
    });

    expect(mockLaunch).toHaveBeenCalledWith({
      headless: false,
      slowMo: 100,
    });
  });

  it("closes browser after successful setup", async () => {
    await runAdminSetup({
      frontendUrl: "http://localhost:9144",
    });

    expect(mockClose).toHaveBeenCalled();
  });

  it("closes browser even when setup fails", async () => {
    mockGoto.mockRejectedValueOnce(new Error("Navigation failed"));

    await expect(
      runAdminSetup({
        frontendUrl: "http://localhost:9144",
      }),
    ).rejects.toThrow("Navigation failed");

    expect(mockClose).toHaveBeenCalled();
  });

  it("handles browser launch failure gracefully", async () => {
    mockLaunch.mockRejectedValueOnce(new Error("Browser launch failed"));

    await expect(
      runAdminSetup({
        frontendUrl: "http://localhost:9144",
      }),
    ).rejects.toThrow("Browser launch failed");

    expect(mockClose).not.toHaveBeenCalled();
  });
});
