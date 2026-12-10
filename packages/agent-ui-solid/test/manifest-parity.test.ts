// The metadata lives in @danzatsu/agent-ui-core; this package's manifest only
// adds `load` to each entry.
import { describe, expect, it } from "vitest";
import { PRIMITIVE_COMPONENTS } from "@danzatsu/agent-ui-core/manifest";
import { AGENT_COMPONENTS } from "../src/manifest";

describe("the Solid manifest mirrors the core metadata", () => {
  it("matches the core manifest entry for entry", () => {
    expect(
      AGENT_COMPONENTS.map(({ slug, title, exportName, summary }) => ({
        slug,
        title,
        exportName,
        summary,
      })),
    ).toEqual(
      PRIMITIVE_COMPONENTS.map(({ slug, title, exportName, summary }) => ({
        slug,
        title,
        exportName,
        summary,
      })),
    );
  });
});
