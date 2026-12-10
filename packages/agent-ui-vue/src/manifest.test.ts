import { describe, expect, it } from "vitest";
import { AGENT_COMPONENTS } from "./manifest";

describe("AGENT_COMPONENTS", () => {
  it("lists all 47 agent primitives", () => {
    expect(AGENT_COMPONENTS).toHaveLength(47);
  });

  it("has unique slugs and export names", () => {
    const slugs = AGENT_COMPONENTS.map((entry) => entry.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const names = AGENT_COMPONENTS.map((entry) => entry.exportName);
    expect(new Set(names).size).toBe(names.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("summarizes every component in one sentence", () => {
    for (const entry of AGENT_COMPONENTS) {
      expect(entry.summary.length, `${entry.slug} summary`).toBeGreaterThan(0);
      expect(entry.summary.length, `${entry.slug} summary`).toBeLessThanOrEqual(90);
      expect(entry.summary.endsWith("."), `${entry.slug} summary`).toBe(true);
    }
  });

  it("loads a real component from every entry", { timeout: 60_000 }, async () => {
    for (const entry of AGENT_COMPONENTS) {
      const module = await entry.load();
      expect(["function", "object"], `${entry.slug} exports ${entry.exportName}`).toContain(
        typeof module[entry.exportName],
      );
    }
  });
});
