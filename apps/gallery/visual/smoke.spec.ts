import { test } from "@playwright/test";
import { EXAMPLES } from "../../../packages/site/src/examples/catalog";
import { frameworkFor, SMOKE_SLUGS, THEMES } from "./env";
import { openStage } from "./capture";

/**
 * Mount-only smoke for `bun run deploy`: it proves the bare route still renders on every
 * framework without touching pixels (deploy runs on the host, where pixels cannot match).
 */
for (const slug of SMOKE_SLUGS) {
  const cases = EXAMPLES[slug] ?? [];
  test.describe(`smoke ${slug}`, () => {
    for (const theme of THEMES) {
      test(`${slug}/${theme}`, async ({ page }, testInfo) => {
        const first = cases[0];
        if (!first) {
          test.skip(true, `no example for ${slug}`);
          return;
        }
        await openStage(page, {
          slug,
          caseId: first.id,
          framework: frameworkFor(testInfo.project.name),
          theme,
        });
      });
    }
  });
}
