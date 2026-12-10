import { expect, type Page } from "@playwright/test";
import { BASE, FRAME_WIDTH, FROZEN_NOW, type Framework, type Theme } from "./env";

declare global {
  interface Window {
    vrtNow?: () => number;
    vrtAdvance?: (milliseconds: number) => Promise<void>;
    vrtTrace?: VrtTrace;
    vrtMountReal?: () => number | null;
  }
}

export type StageInput = {
  slug: string;
  caseId?: string;
  framework: Framework;
  theme: Theme;
};

/** `VISUAL_TRACE=1` records the clock offsets of one run; it is never written by default. */
const TRACE_ON = process.env.VISUAL_TRACE === "1";

export type VrtTrace = {
  mountReal: number | null;
  mutations: { t: number; n: number; text: number }[];
  events: { type: "schedule" | "fire"; t: number; delay?: number; period?: number }[];
};

export type TraceReport = VrtTrace & {
  mountAt: number;
  readyAt: number;
  captureAt: number;
};

/**
 * Virtual milliseconds from the example's own mount to the capture. Measured from mount,
 * not from "ready" and not from page start: the adapters add their own boot timers, and a
 * demo that starts ticking during boot has already run a framework-specific number of ticks
 * by the time it paints. 450 ms lands 30 ms after the seventh tick of a 60 ms demo clock,
 * clear of the boundary every framework shares.
 *
 * Counting from page start instead was tried and reverted: it evened out the demos that finish
 * early, but moved the ones that re-arm their timer after each render onto a fresh boundary,
 * and the failure count went up (51 → 57) rather than down.
 */
const DEMO_MS = 450;
/**
 * Virtual milliseconds the adapter's own boot may spend (its `setTimeout(100)` after the
 * first frame). Past this the clock stops moving while the harness waits for `ready`: the
 * adapters also wait on `document.fonts`, which takes real time, and pumping the clock for
 * that wait used to hand the demo several extra seconds in some runs.
 */
const BOOT_MS = 250;
/** React's scheduler arms a fixed 300 ms deadline once `performance.now()` is frozen. */
const SCHEDULER_MS = 300;
const CHUNK_MS = 25;

/**
 * The bare route of the gallery, pinned to one width, one theme, motion off, one framework.
 * `w` fixes the frame width so the only variable is content height.
 */
export function stageUrl({ slug, caseId, framework, theme }: StageInput): string {
  const url = new URL("/", BASE);
  url.searchParams.set("bare", "1");
  url.searchParams.set("c", slug);
  if (caseId) url.searchParams.set("example", caseId);
  url.searchParams.set("w", String(FRAME_WIDTH));
  url.searchParams.set("theme", theme);
  url.searchParams.set("motion", "off");
  url.searchParams.set("fw", framework);
  return url.toString();
}

/**
 * Freezes `Date` and replaces the timers with a queue that only moves when the harness
 * says so. `requestAnimationFrame` stays native on purpose: Angular measures layout in a
 * real frame, and a faked rAF would stall its `:host` sizing.
 *
 * Nothing here advances on its own, so a screenshot always sees the same simulated
 * instant no matter how fast the machine is.
 */
export const CLOCK_SHIM = ({ frozen, trace }: { frozen: number; trace: boolean }) => {
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- serialized into the page, cannot be hoisted
  const install = (key: string, value: unknown) => {
    Object.defineProperty(window, key, { value, configurable: true, writable: true });
  };

  const RealDate = Date;
  let virtual = frozen;
  let nextId = 1;
  const timers = new Map<number, { due: number; period: number; run: () => void }>();
  const record: VrtTrace | undefined = trace
    ? { mountReal: null, mutations: [], events: [] }
    : undefined;
  if (record) window.vrtTrace = record;
  // Always tracked: the mutation stamp is the only exact "first paint" the capture can use.
  const mount = { real: null as number | null };

  // React's scheduler derives its deadlines from `performance.now`; tied to virtual time,
  // its 300 ms deadline becomes a constant instead of a machine-speed artefact.
  Object.defineProperty(Performance.prototype, "now", {
    value: () => virtual - frozen,
    configurable: true,
  });

  function FrozenDate(this: unknown, ...args: unknown[]) {
    return Reflect.construct(RealDate, args.length === 0 ? [virtual] : args, RealDate);
  }
  Object.defineProperty(FrozenDate, "now", { value: () => virtual });
  Object.defineProperty(FrozenDate, "parse", { value: RealDate.parse });
  Object.defineProperty(FrozenDate, "UTC", { value: RealDate.UTC });
  install("Date", FrozenDate);

  const schedule = (handler: string | (() => void), delay: number | undefined, period: number) => {
    const id = nextId++;
    const run =
      typeof handler === "function"
        ? () => {
            handler();
          }
        : () => {
            /* string handlers are not used by the demos; keep the queue silent */
          };
    timers.set(id, { due: virtual + Math.max(0, Number(delay) || 0), period, run });
    record?.events.push({
      type: "schedule",
      t: virtual,
      delay: Math.max(0, Number(delay) || 0),
      period,
    });
    return id;
  };

  install("setTimeout", (handler: string | (() => void), delay?: number) =>
    schedule(handler, delay, 0),
  );
  install("setInterval", (handler: string | (() => void), delay?: number) =>
    schedule(handler, delay, Math.max(1, Number(delay) || 1)),
  );
  install("clearTimeout", (id?: number) => {
    if (id) timers.delete(id);
  });
  install("clearInterval", (id?: number) => {
    if (id) timers.delete(id);
  });

  install("vrtNow", () => virtual);

  // Frames stay real (Angular measures layout in one), but their timestamp is virtual: a demo
  // that animates off `rAF(time)` must not read the machine's real clock, or every run draws
  // the animation at a different instant.
  const realRaf = window.requestAnimationFrame.bind(window);
  install("requestAnimationFrame", (callback: (time: number) => void) =>
    realRaf(() => callback(virtual - frozen)),
  );
  install("vrtAdvance", async (milliseconds: number) => {
    const stop = virtual + Math.max(0, milliseconds);
    let guard = 0;
    for (;;) {
      let pickedId = 0;
      let pickedDue = Number.POSITIVE_INFINITY;
      for (const [id, timer] of timers) {
        if (
          timer.due <= stop &&
          (timer.due < pickedDue || (timer.due === pickedDue && id < pickedId))
        ) {
          pickedDue = timer.due;
          pickedId = id;
        }
      }
      const timer = pickedId === 0 ? undefined : timers.get(pickedId);
      if (pickedId === 0 || !timer) break;
      virtual = timer.due;
      record?.events.push({ type: "fire", t: virtual, period: timer.period });
      if (timer.period > 0) timer.due = virtual + timer.period;
      else timers.delete(pickedId);
      timer.run();
      // Let React/Solid flush their microtasks before the next timer runs.
      await Promise.resolve();
      guard += 1;
      if (guard > 5000) break;
    }
    virtual = Math.max(virtual, stop);
  });

  // Diagnostic only: stamps the exact virtual instant the stage first draws, and every later
  // content change, so a run can be analysed beat by beat. The mount stamp is always kept:
  // the 25 ms boot polling cannot see the exact instant, this can.
  const watch = () => {
    const stage = document.querySelector('[data-testid="vrt-stage"]');
    if (!stage) return false;
    const observer = new MutationObserver(() => {
      const frame = document.querySelector('[data-testid="vrt-stage"]');
      if (!frame) return;
      const text = (frame.textContent ?? "").length;
      if (mount.real === null && frame.childElementCount > 0) {
        mount.real = virtual;
        if (record) record.mountReal = virtual;
      }
      if (record && mount.real !== null) {
        record.mutations.push({ t: virtual, n: frame.childElementCount, text });
      }
    });
    // The observer is meant to live exactly as long as the page under capture: the harness
    // reads its stamps from this very page and closes it when the test ends.
    // react-doctor-disable-next-line react-doctor/effect-needs-cleanup
    observer.observe(stage.parentElement ?? document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return true;
  };
  if (!watch()) {
    // The stage is React-rendered, so it is not there at document start: poll until it is.
    const retry = () => {
      if (!watch()) requestAnimationFrame(retry);
    };
    document.addEventListener("DOMContentLoaded", () => requestAnimationFrame(retry), {
      once: true,
    });
  }
  install("vrtMountReal", () => mount.real);
};

async function readNow(page: Page): Promise<number> {
  return page.evaluate(() => window.vrtNow?.() ?? 0);
}

async function advance(page: Page, milliseconds: number): Promise<void> {
  await page.evaluate((value) => window.vrtAdvance?.(value), Math.max(0, milliseconds));
}

async function advanceTo(page: Page, target: number): Promise<void> {
  const current = await readNow(page);
  await advance(page, target - current);
}

async function nextFrame(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
}

async function stageFilled(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const frame = document.querySelector('[data-testid="vrt-stage"]');
    return Boolean(frame?.childElementCount) && !document.querySelector(".gallery__pending");
  });
}

/**
 * Angular/Solid/Vue mount through an adapter that waits for a real frame and then a
 * `setTimeout(100)` before declaring itself ready; that timer lives in the queue, so the
 * harness walks the clock forward until readiness lands, but only for `BOOT_MS` — the
 * adapters also await real font loading, and that wait must not move the demo's clock.
 */
async function readyWithin(page: Page, framework: Framework): Promise<void> {
  const ready = page.locator(`[data-${framework}="ready"]`).first();
  const deadline = Date.now() + 40_000;
  let advanced = 0;
  while ((await ready.count()) === 0) {
    if (Date.now() > deadline) break;
    if (advanced < BOOT_MS) {
      await advance(page, CHUNK_MS);
      advanced += CHUNK_MS;
    }
    await nextFrame(page);
  }
  const missing = page.locator(`[data-${framework}="missing"]`).first();
  if ((await missing.count()) > 0) {
    throw new Error(`${framework} mount reported "missing" for this example`);
  }
  // The adapters only report readiness after their real `document.fonts.ready` settles; a
  // fully parallel run starves the font loader for seconds, so this window is load-bearing.
  await ready.waitFor({ state: "attached", timeout: 20_000 });
}

/**
 * React's lazy chunk resolves behind a zero-delay timer. Only zero-delay timers are
 * released here, so the demo's own timers stay parked while the chunk lands.
 */
async function reactReady(page: Page): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (!(await stageFilled(page))) {
    if (Date.now() > deadline) throw new Error("react stage stayed empty");
    await advance(page, 0);
    await nextFrame(page);
  }
}

/** Opens the bare route and leaves the stage on a settled, deterministic frame. */
export async function openStage(page: Page, input: StageInput): Promise<TraceReport | undefined> {
  await page.addInitScript(CLOCK_SHIM, { frozen: FROZEN_NOW, trace: TRACE_ON });
  await page.goto(stageUrl(input), { waitUntil: "domcontentloaded" });

  const stage = page.getByTestId("vrt-stage");
  await stage.waitFor({ state: "attached", timeout: 30_000 });

  let readyAt: number;
  if (input.framework === "react") {
    // Release React's scheduler deadline, let the lazy chunk land, then give the demo the
    // same post-mount window the other frameworks get.
    await advance(page, SCHEDULER_MS);
    await reactReady(page);
    readyAt = await readNow(page);
  } else {
    const host = page.locator(`[data-${input.framework}]`).first();
    await host.waitFor({ state: "attached", timeout: 30_000 });
    await readyWithin(page, input.framework);
    readyAt = await readNow(page);
  }
  // The exact first paint comes from the page (mutation stamp); the boot polling can only
  // see it at 25 ms granularity, and that half-beat is enough to shift a demo by one tick.
  const mountReal = await page.evaluate(() => window.vrtMountReal?.() ?? null);
  const mountAt = mountReal ?? readyAt;
  await advanceTo(page, mountAt + DEMO_MS);

  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
  });
  await advance(page, 0);
  await nextFrame(page);
  // `toBeEmpty` would fail on a bare `<input>` (no text, no children of its own), so the
  // guard is "the frame holds at least one element".
  const filled = await stage.evaluate((element) => element.childElementCount > 0);
  expect(filled, "vrt-stage rendered no element").toBe(true);

  if (!TRACE_ON) return undefined;
  const trace = await page.evaluate(() => window.vrtTrace);
  if (!trace) return undefined;
  return { ...trace, mountAt, readyAt, captureAt: await readNow(page) };
}
