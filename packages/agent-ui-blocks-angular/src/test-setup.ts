import "@angular/compiler";
import "@testing-library/jest-dom/vitest";
import { setupTestBed } from "@analogjs/vitest-angular/setup-testbed";
import { afterEach, vi } from "vitest";
import { getTestBed } from "@angular/core/testing";

setupTestBed({ zoneless: true });

class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

vi.stubGlobal("ResizeObserver", StubObserver);
vi.stubGlobal("IntersectionObserver", StubObserver);
vi.stubGlobal("matchMedia", (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
}));
if (typeof Element !== "undefined") {
  Element.prototype.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  // jsdom ships no Web Animations API; ui-sdk presence checks the running
  // animations to decide when an exit finishes.
  if (typeof Element.prototype.getAnimations !== "function") {
    Element.prototype.getAnimations = () => [];
  }
}

// jsdom only ships requestAnimationFrame with pretendToBeVisual; the animation
// components need a frame loop that actually advances.
if (typeof globalThis.requestAnimationFrame === "undefined") {
  vi.stubGlobal("requestAnimationFrame", (callback: (time: number) => void) =>
    setTimeout(() => callback(performance.now()), 16),
  );
  vi.stubGlobal("cancelAnimationFrame", (handle: number) => clearTimeout(handle));
}

// jsdom's performance object lacks the entries API that ui-sdk positioning
// reads before measuring an anchor.
if (typeof performance !== "undefined") {
  if (typeof performance.getEntriesByType !== "function") {
    performance.getEntriesByType = () => [];
  }
  if (typeof performance.getEntriesByName !== "function") {
    performance.getEntriesByName = () => [];
  }
}

// jsdom has no top-layer popover support. ui-sdk popups render with the
// `popover` attribute and jsdom's UA style keeps them display:none, so their
// roles would look hidden. Show them and stub the methods the SDK calls.
if (typeof document !== "undefined") {
  const style = document.createElement("style");
  style.textContent = "[popover] { display: block; }";
  document.head.append(style);
}
if (typeof HTMLElement !== "undefined" && !HTMLElement.prototype.showPopover) {
  HTMLElement.prototype.showPopover = () => {};
  HTMLElement.prototype.hidePopover = () => {};
  HTMLElement.prototype.togglePopover = () => false;
}

afterEach(() => {
  getTestBed().resetTestingModule();
  document.body.replaceChildren();
  vi.useRealTimers();
});
