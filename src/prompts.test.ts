import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Hoisted mocks for proper initialization
const { mockQuestion, mockClose } = vi.hoisted(() => {
  return {
    mockQuestion: vi.fn(),
    mockClose: vi.fn(),
  };
});

// Mock readline interface
vi.mock("node:readline", () => ({
  createInterface: vi.fn(() => ({
    question: mockQuestion,
    close: mockClose,
  })),
}));

// Mock logger
vi.mock("./logger.js", () => ({
  info: vi.fn(),
}));

import { closePrompts, confirmPrompt, selectPrompt } from "./prompts.js";

describe("selectPrompt", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns null when options are empty", async () => {
    const result = await selectPrompt("Select one:", []);

    expect(result).toBeNull();
    expect(mockQuestion).not.toHaveBeenCalled();
  });

  it("returns selected option value when valid index entered", async () => {
    mockQuestion.mockImplementation((_, callback) => callback("1"));

    const options = [
      { label: "Option A", value: "a" },
      { label: "Option B", value: "b" },
    ];
    const result = await selectPrompt("Select one:", options);

    expect(result).toBe("a");
  });

  it("returns null when user selects 0 (skip)", async () => {
    mockQuestion.mockImplementation((_, callback) => callback("0"));

    const options = [{ label: "Option A", value: "a" }];
    const result = await selectPrompt("Select one:", options);

    expect(result).toBeNull();
  });

  it("returns null when invalid index entered", async () => {
    mockQuestion.mockImplementation((_, callback) => callback("99"));

    const options = [{ label: "Option A", value: "a" }];
    const result = await selectPrompt("Select one:", options);

    expect(result).toBeNull();
  });

  it("returns null when non-numeric input entered", async () => {
    mockQuestion.mockImplementation((_, callback) => callback("abc"));

    const options = [{ label: "Option A", value: "a" }];
    const result = await selectPrompt("Select one:", options);

    expect(result).toBeNull();
  });

  it("returns null when negative index entered", async () => {
    mockQuestion.mockImplementation((_, callback) => callback("-1"));

    const options = [{ label: "Option A", value: "a" }];
    const result = await selectPrompt("Select one:", options);

    expect(result).toBeNull();
  });
});

describe("confirmPrompt", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns true when user enters y", async () => {
    mockQuestion.mockImplementation((_, callback) => callback("y"));

    const result = await confirmPrompt("Continue?");

    expect(result).toBe(true);
  });

  it("returns true when user enters yes", async () => {
    mockQuestion.mockImplementation((_, callback) => callback("yes"));

    const result = await confirmPrompt("Continue?");

    expect(result).toBe(true);
  });

  it("returns true when user enters Y (uppercase)", async () => {
    mockQuestion.mockImplementation((_, callback) => callback("Y"));

    const result = await confirmPrompt("Continue?");

    expect(result).toBe(true);
  });

  it("returns false when user enters n", async () => {
    mockQuestion.mockImplementation((_, callback) => callback("n"));

    const result = await confirmPrompt("Continue?");

    expect(result).toBe(false);
  });

  it("returns false when user enters anything else", async () => {
    mockQuestion.mockImplementation((_, callback) => callback(""));

    const result = await confirmPrompt("Continue?");

    expect(result).toBe(false);
  });
});

describe("closePrompts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("closes the readline interface", () => {
    closePrompts();

    expect(mockClose).toHaveBeenCalledTimes(1);
  });
});
