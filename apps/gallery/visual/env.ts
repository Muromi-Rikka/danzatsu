/**
 * Single source of the Playwright visual constants.
 *
 * `playwright.config.ts` and `capture.ts` both import from here so the base URL, the
 * frozen clock, the snapshot root and the framework mapping never drift apart.
 */

export const BASE = process.env.VISUAL_BASE_URL ?? "http://127.0.0.1:4174";

/**
 * The Vitest suites froze this instant, and the demo copy (relative dates, "2 minutes
 * ago" labels) is authored against it. Reusing it keeps the new baselines comparable
 * with the old captures during the migration audit.
 */
export const FROZEN_NOW = 1_790_000_000_000;

/** One directory for every project: React writes it, Solid/Angular/Vue compare against it. */
export const SNAPSHOT_ROOT = process.env.VISUAL_SNAPSHOT_ROOT ?? "{testDir}/__screenshots__/react";

/** `.gallery__frame` width on the bare route; fixed so heights are the only variable. */
export const FRAME_WIDTH = 760;

export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const FRAMEWORKS = ["react", "solid", "angular", "vue"] as const;
export type Framework = (typeof FRAMEWORKS)[number];

export const FRAMEWORK_BY_PROJECT = {
  react: "react",
  solid: "solid",
  angular: "angular",
  vue: "vue",
} as const satisfies Record<string, Framework>;

export function frameworkFor(projectName: string): Framework {
  const match = Object.entries(FRAMEWORK_BY_PROJECT).find(([name]) => name === projectName);
  if (!match) throw new Error(`unknown visual project "${projectName}"`);
  return match[1];
}

/**
 * Demos that advance by re-arming a timer after every render. React arms the follow-up from
 * its scheduler (a real macrotask) while Solid/Angular/Vue re-arm synchronously, so the same
 * virtual instant holds a different number of steps in each framework — measured: five beats
 * against twenty. Those cases compare the stage box instead of pixels.
 */
export const TIMED_CASES: readonly string[] = [
  "response-stream/a-steer-and-a-queued-message",
  "run-controls/chat-only",
  "run-controls/lost-connection",
  "agent-handoff/move-a-task-down-the-relay",
  "agent-handoff/restore-an-item-that-got-lost",
  "agent-cursors/an-agent-typing-a-suggestion",
];

/**
 * Per-slug pixel budget, in place of the global `maxDiffPixelRatio`.
 *
 * `agent-cursors` draws cursor labels and arrows at a position measured from a character
 * rectangle. React mounts before the web font settles, so it records the fallback-metric box
 * (17 px tall, 1 px higher) while the other hosts wait for `document.fonts.ready` and record
 * the settled box — a sub-pixel disagreement in the overlay layer, invisible in the copy.
 * The ratio stays far below the area a missing or mis-placed label would cover, so the
 * comparison still fails on a real regression.
 */
export const PIXEL_TOLERANCE: Record<string, number> = { "agent-cursors": 0.02 };

/**
 * `bun run deploy` only proves the route mounts and renders; pixel truth lives in the
 * Linux container (CI or `bun run visual:container`), never in a local deploy.
 */
export const SMOKE_SLUGS: readonly string[] = [
  "button",
  "card",
  "input",
  "dialog",
  "tabs",
  "tooltip",
  "agent-monitor",
  "thinking-loader",
];
