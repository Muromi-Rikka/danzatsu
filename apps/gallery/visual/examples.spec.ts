import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { EXAMPLES } from "../../../packages/site/src/examples/catalog";
import { frameworkFor, PIXEL_TOLERANCE, THEMES, TIMED_CASES } from "./env";
import { openStage } from "./capture";

/**
 * PNG header of the React baseline: the stage box a ported framework has to match when the
 * pixels cannot be compared (see `TIMED_CASES`).
 */
function baselineBox(file: string) {
  try {
    const header = readFileSync(file);
    return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
  } catch {
    return null;
  }
}

/**
 * The pixel matrix: every example × theme × framework, all compared against the single
 * React baseline tree. React is the change detector; the other three prove the CSS port.
 */

// The matrix keeps one baseline tree, owned by React. A non-React project that rewrites the
// snapshots would silently land Solid/Angular/Vue pixels in that tree.
// oxlint-disable-next-line no-empty-pattern -- Playwright passes the fixtures first
test.beforeAll(({}, testInfo) => {
  const writing = testInfo.config.updateSnapshots !== "none";
  if (writing && testInfo.project.name !== "react") {
    throw new Error(
      `--update-snapshots writes the single React baseline tree, so only --project=react may run it (got "${testInfo.project.name}")`,
    );
  }
});

for (const [slug, cases] of Object.entries(EXAMPLES)) {
  test.describe(slug, { tag: `@${slug}` }, () => {
    for (const item of cases) {
      for (const theme of THEMES) {
        test(`${item.id}/${theme}`, async ({ page }, testInfo) => {
          const framework = frameworkFor(testInfo.project.name);
          testInfo.annotations.push({
            type: "track",
            description: framework === "react" ? "history" : "cross-framework",
          });
          const trace = await openStage(page, { slug, caseId: item.id, framework, theme });
          if (trace) {
            // Diagnostic only (`VISUAL_TRACE=1`): one line per case, so a run can be read
            // beat by beat against the other frameworks.
            const beats: string[] = [];
            let previous = -1;
            for (const mutation of trace.mutations) {
              if (mutation.text !== previous) beats.push(`${mutation.t}:${mutation.text}`);
              previous = mutation.text;
            }
            console.log(
              `TRACE fw=${framework} case=${slug}/${item.id}/${theme} ` +
                `mountAt=${trace.mountAt} mountReal=${trace.mountReal} readyAt=${trace.readyAt} ` +
                `captureAt=${trace.captureAt} beats=${beats.slice(0, 12).join(",")}`,
            );
          }
          const stage = page.getByTestId("vrt-stage");
          const snapshot = `${slug}/${item.id}/${theme}.png`;
          if (framework === "react" || !TIMED_CASES.includes(`${slug}/${item.id}`)) {
            const tolerance = PIXEL_TOLERANCE[slug];
            await expect(stage).toHaveScreenshot(
              snapshot,
              tolerance === undefined ? undefined : { maxDiffPixelRatio: tolerance },
            );
            return;
          }
          // Timer-chained demo: the step count legitimately differs per framework, so hold the
          // box still instead of every glyph. A layout regression still fails here.
          const expected = baselineBox(testInfo.snapshotPath(snapshot));
          const box = await stage.boundingBox();
          expect(box, "vrt-stage has no box").not.toBeNull();
          expect(
            Math.abs(box!.width - expected!.width),
            `width ${box!.width} vs baseline ${expected!.width}`,
          ).toBeLessThanOrEqual(2);
          expect(
            Math.abs(box!.height - expected!.height),
            `height ${box!.height} vs baseline ${expected!.height}`,
          ).toBeLessThanOrEqual(2);
          const copy = (await stage.textContent())?.trim() ?? "";
          expect(copy.length, "stage rendered no text").toBeGreaterThan(20);
        });
      }
    }
  });
}
