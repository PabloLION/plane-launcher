import { beforeEach, describe, expect, it, vi } from "vitest";

import { buildDefaultConfig } from "./config.js";

// Use vi.hoisted to create mocks that are hoisted with vi.mock
const {
  mockFill,
  mockClick,
  mockWaitFor,
  mockTextContent,
  mockCount,
  mockGoto,
  mockWaitForLoadState,
  mockLocatorFn,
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
  const mockGoto = vi.fn();
  const mockWaitForLoadState = vi.fn();
  const mockLocatorFn = vi.fn();
  const mockClose = vi.fn();
  const mockLaunch = vi.fn();

  const mockLocator = {
    fill: mockFill,
    click: mockClick,
    waitFor: mockWaitFor,
    textContent: mockTextContent,
    count: mockCount,
  };

  const mockPage = {
    goto: mockGoto,
    waitForLoadState: mockWaitForLoadState,
    locator: mockLocatorFn,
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
    mockGoto,
    mockWaitForLoadState,
    mockLocatorFn,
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
  generateWorkspaceSlug,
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

describe("runBrowserOnboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset mock implementations
    mockFill.mockResolvedValue(undefined);
    mockClick.mockResolvedValue(undefined);
    mockWaitFor.mockResolvedValue(undefined);
    mockTextContent.mockResolvedValue("mock-api-token-12345");
    mockGoto.mockResolvedValue(undefined);
    mockWaitForLoadState.mockResolvedValue(undefined);
    mockLocatorFn.mockReturnValue(mockLocator);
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
    expect(result.userEmail).toBe("agent@plane.local");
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
});

describe("runOnboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFill.mockResolvedValue(undefined);
    mockClick.mockResolvedValue(undefined);
    mockWaitFor.mockResolvedValue(undefined);
    mockTextContent.mockResolvedValue("mock-api-token-12345");
    mockGoto.mockResolvedValue(undefined);
    mockWaitForLoadState.mockResolvedValue(undefined);
    mockLocatorFn.mockReturnValue(mockLocator);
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
