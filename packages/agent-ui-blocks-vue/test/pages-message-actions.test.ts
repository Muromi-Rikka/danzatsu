import { expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { render } from "../src/test-utils";
import Page from "../pages/message-actions";

it("plays its storyboard after mount and regenerates a second version", async () => {
  vi.useFakeTimers();
  try {
    const { container } = render(Page);
    await nextTick();
    expect(container.querySelector(".mac-demo__answer")?.textContent).toContain("Version 2.4");
    await vi.advanceTimersByTimeAsync(7000);
    await nextTick();
    expect(container.querySelector(".mac-demo__answer")?.textContent).toContain(
      "Shared workspaces arrive",
    );
  } finally {
    vi.useRealTimers();
  }
});
