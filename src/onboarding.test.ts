import { describe, expect, it } from "vitest";

import { generateWorkspaceSlug } from "./onboarding.js";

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
});
