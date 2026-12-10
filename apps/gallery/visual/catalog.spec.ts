import { expect, test } from "@playwright/test";
import { AGENT_COMPONENTS } from "../../../packages/agent-ui-core/src/manifest";
import { EXAMPLES } from "../../../packages/site/src/examples/catalog";

/**
 * Guards the harness itself: the screenshot matrix is derived from `EXAMPLES`, so a new
 * component or example without a catalog entry would silently never be captured.
 */
const sorted = (values: readonly string[]) => [...values].toSorted();
const unique = (values: readonly string[]) => new Set(values).size === values.length;

test("catalog matches the manifest", () => {
  const slugs = AGENT_COMPONENTS.map((component) => component.slug);
  expect(unique(slugs), "duplicate slugs in the manifest").toBe(true);
  expect(sorted(Object.keys(EXAMPLES)), "catalog slugs drift from the manifest").toEqual(
    sorted(slugs),
  );

  const entries = Object.values(EXAMPLES).flat();
  expect(entries.length, "every slug needs at least one example").toBeGreaterThan(0);

  for (const [slug, cases] of Object.entries(EXAMPLES)) {
    expect(cases.length, `${slug} has no example`).toBeGreaterThan(0);
    expect(unique(cases.map((entry) => entry.id)), `duplicate example ids under ${slug}`).toBe(
      true,
    );
  }

  for (const entry of entries) {
    expect(entry.id, "reserved ids shadow page/state screenshots").not.toMatch(/^(page|state-)/);
  }
});
