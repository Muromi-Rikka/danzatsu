import { describe, expect, it } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import { Progress, ProgressIndicator, ProgressTrack, ProgressValue } from "./progress";

describe("Progress", () => {
  it("renders the progressbar with value, track and indicator", () => {
    const { container } = render(() => (
      <Progress value={40} max={100} aria-label="Upload">
        <ProgressTrack>
          <ProgressIndicator />
        </ProgressTrack>
        <ProgressValue />
      </Progress>
    ));
    flush();
    const bar = screen.getByRole("progressbar", { name: "Upload" });
    expect(bar.className).toBe("ui-progress");
    expect(bar.getAttribute("aria-valuenow")).toBe("40");
    expect(bar.getAttribute("aria-valuemax")).toBe("100");
    expect(container.querySelector(".ui-progress__track")).not.toBeNull();
    expect(container.querySelector(".ui-progress__indicator")).not.toBeNull();
    expect(container.querySelector(".ui-progress__value")?.textContent).toBe("40%");
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const { container, unmount } = render(() => (
      <Progress value={40} class="own">
        <ProgressTrack class="track">
          <ProgressIndicator class="indicator" />
        </ProgressTrack>
        <ProgressValue class="value" />
      </Progress>
    ));
    flush();
    expect(container.querySelector(".ui-progress")?.className).toBe("ui-progress own");
    expect(container.querySelector(".ui-progress__track")?.className).toBe(
      "ui-progress__track track",
    );
    expect(container.querySelector(".ui-progress__indicator")?.className).toBe(
      "ui-progress__indicator indicator",
    );
    expect(container.querySelector(".ui-progress__value")?.className).toBe(
      "ui-progress__value value",
    );
    unmount();
    const second = render(() => (
      <Progress value={40} class="own" unstyled>
        <ProgressTrack class="track" unstyled>
          <ProgressIndicator class="indicator" unstyled />
        </ProgressTrack>
        <ProgressValue class="value" unstyled />
      </Progress>
    ));
    flush();
    expect(second.container.querySelector(".own")?.className).toBe("own");
    expect(second.container.querySelector(".track")?.className).toBe("track");
    expect(second.container.querySelector(".indicator")?.className).toBe("indicator");
    expect(second.container.querySelector(".value")?.className).toBe("value");
  });

  it("marks complete and indeterminate states from ui-sdk", () => {
    const { unmount } = render(() => (
      <Progress value={100} max={100} aria-label="Upload">
        <ProgressTrack>
          <ProgressIndicator />
        </ProgressTrack>
      </Progress>
    ));
    flush();
    const bar = screen.getByRole("progressbar");
    expect(bar.hasAttribute("data-complete")).toBe(true);
    expect(bar.getAttribute("aria-valuenow")).toBe("100");
    unmount();
    render(() => (
      <Progress aria-label="Upload">
        <ProgressTrack>
          <ProgressIndicator />
        </ProgressTrack>
      </Progress>
    ));
    flush();
    expect(screen.getByRole("progressbar").hasAttribute("data-indeterminate")).toBe(true);
    expect(screen.getByRole("progressbar").hasAttribute("aria-valuenow")).toBe(false);
  });

  it("renders custom value text instead of the formatted percentage", () => {
    const { container } = render(() => (
      <Progress value={3} max={10}>
        <ProgressTrack>
          <ProgressIndicator />
        </ProgressTrack>
        <ProgressValue>3 of 10</ProgressValue>
      </Progress>
    ));
    flush();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("3");
    expect(container.querySelector(".ui-progress__value")?.textContent).toBe("3 of 10");
  });
});
