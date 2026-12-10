import { afterEach, vi } from "vitest";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@danzatsu/agent-ui-core/tokens.css";
import "@danzatsu/agent-ui-core/design-system.css";
import "@danzatsu/site/styles.css";

/**
 * Freezes time for every visual test: demos that derive `Date.now()` values,
 * tick timers or autoplay stay on their initial frame, so screenshots repeat.
 *
 * Runs before the test file, and therefore before any example module is
 * imported, which is what makes the frozen clock apply to module-level values.
 */
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
vi.useFakeTimers({
  now: 1_790_000_000_000,
  toFake: [
    "Date",
    "setTimeout",
    "clearTimeout",
    "setInterval",
    "clearInterval",
    "requestAnimationFrame",
    "cancelAnimationFrame",
  ],
});
document.documentElement.dataset.motion = "off";

afterEach(() => {
  vi.clearAllTimers();
  document.body.replaceChildren();
});
