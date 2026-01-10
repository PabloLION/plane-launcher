import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock logger
vi.mock("./logger.js", () => ({
  info: vi.fn(),
  warn: vi.fn(),
}));

// Mock global fetch
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

import {
  checkWorkspaceAccess,
  getWorkspaceBySlug,
  listProjects,
  validateCredentials,
} from "./plane-api.js";

const testConfig = {
  apiKey: "test-api-key",
  backendUrl: "http://localhost:8000",
};

describe("apiRequest timeout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("passes AbortSignal to fetch for timeout support", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ id: "test" }),
    });

    await validateCredentials(testConfig);

    expect(mockFetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it("returns null when request is aborted", async () => {
    mockFetch.mockRejectedValue(new DOMException("Aborted", "AbortError"));

    const result = await validateCredentials(testConfig);

    expect(result).toBe(false);
  });
});

describe("getWorkspaceBySlug", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns workspace when found", async () => {
    const mockWorkspace = {
      id: "ws-123",
      slug: "test-workspace",
      name: "Test Workspace",
    };
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockWorkspace),
    });

    const result = await getWorkspaceBySlug(testConfig, "test-workspace");

    expect(result).toEqual(mockWorkspace);
    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:8000/api/v1/workspaces/test-workspace/",
      expect.objectContaining({
        headers: { "X-API-Key": "test-api-key" },
      }),
    );
  });

  it("returns null when workspace not found", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 404,
    });

    const result = await getWorkspaceBySlug(testConfig, "nonexistent");

    expect(result).toBeNull();
  });

  it("returns null when fetch throws error", async () => {
    mockFetch.mockRejectedValue(new Error("Network error"));

    const result = await getWorkspaceBySlug(testConfig, "test-workspace");

    expect(result).toBeNull();
  });
});

describe("listProjects", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns projects from paginated response", async () => {
    const mockProjects = [
      { id: "p1", identifier: "PRJ1", name: "Project 1", description: "" },
      { id: "p2", identifier: "PRJ2", name: "Project 2", description: "" },
    ];
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ results: mockProjects }),
    });

    const result = await listProjects(testConfig, "test-workspace");

    expect(result).toEqual(mockProjects);
  });

  it("returns projects from direct array response", async () => {
    const mockProjects = [
      { id: "p1", identifier: "PRJ1", name: "Project 1", description: "" },
    ];
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockProjects),
    });

    const result = await listProjects(testConfig, "test-workspace");

    expect(result).toEqual(mockProjects);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("returns empty array when response has no results field and is not an array", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ someOtherField: "value" }),
    });

    const result = await listProjects(testConfig, "test-workspace");

    expect(result).toEqual([]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("returns empty array when request fails", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 404,
    });

    const result = await listProjects(testConfig, "test-workspace");

    expect(result).toEqual([]);
  });

  it("returns empty array when fetch throws", async () => {
    mockFetch.mockRejectedValue(new Error("Network error"));

    const result = await listProjects(testConfig, "test-workspace");

    expect(result).toEqual([]);
  });
});

describe("validateCredentials", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns true when credentials are valid", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ id: "user-123" }),
    });

    const result = await validateCredentials(testConfig);

    expect(result).toBe(true);
    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:8000/api/v1/users/me/",
      expect.objectContaining({
        headers: { "X-API-Key": "test-api-key" },
      }),
    );
  });

  it("returns false when credentials are invalid", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 401,
    });

    const result = await validateCredentials(testConfig);

    expect(result).toBe(false);
  });

  it("returns false when fetch throws", async () => {
    mockFetch.mockRejectedValue(new Error("Network error"));

    const result = await validateCredentials(testConfig);

    expect(result).toBe(false);
  });
});

describe("checkWorkspaceAccess", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns exists: true and workspace when found", async () => {
    const mockWorkspace = {
      id: "ws-123",
      slug: "test-workspace",
      name: "Test Workspace",
    };
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockWorkspace),
    });

    const result = await checkWorkspaceAccess(testConfig, "test-workspace");

    expect(result).toEqual({
      exists: true,
      workspace: mockWorkspace,
    });
  });

  it("returns exists: false and null when not found", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 404,
    });

    const result = await checkWorkspaceAccess(testConfig, "nonexistent");

    expect(result).toEqual({
      exists: false,
      workspace: null,
    });
  });
});
