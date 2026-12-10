import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Progress, ProgressIndicator, ProgressTrack, ProgressValue } from "./progress";

describe("Progress", () => {
  it("renders the progressbar with value, track and indicator", () => {
    const { container } = render(
      <Progress value={40} max={100} aria-label="Upload">
        <ProgressTrack>
          <ProgressIndicator />
        </ProgressTrack>
        <ProgressValue />
      </Progress>,
    );
    const bar = screen.getByRole("progressbar", { name: "Upload" });
    expect(bar.className).toBe("ui-progress");
    expect(bar.getAttribute("aria-valuenow")).toBe("40");
    expect(bar.getAttribute("aria-valuemax")).toBe("100");
    expect(container.querySelector(".ui-progress__track")).not.toBeNull();
    expect(container.querySelector(".ui-progress__indicator")).not.toBeNull();
    expect(container.querySelector(".ui-progress__value")?.textContent).toBe("40%");
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const { container, rerender } = render(
      <Progress value={40} className="own">
        <ProgressTrack className="track">
          <ProgressIndicator className="indicator" />
        </ProgressTrack>
        <ProgressValue className="value" />
      </Progress>,
    );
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
    rerender(
      <Progress value={40} className="own" unstyled>
        <ProgressTrack className="track" unstyled>
          <ProgressIndicator className="indicator" unstyled />
        </ProgressTrack>
        <ProgressValue className="value" unstyled />
      </Progress>,
    );
    expect(container.querySelector(".own")?.className).toBe("own");
    expect(container.querySelector(".track")?.className).toBe("track");
    expect(container.querySelector(".indicator")?.className).toBe("indicator");
    expect(container.querySelector(".value")?.className).toBe("value");
  });

  it("marks complete and indeterminate states from ui-sdk", () => {
    const { rerender } = render(
      <Progress value={100} max={100} aria-label="Upload">
        <ProgressTrack>
          <ProgressIndicator />
        </ProgressTrack>
      </Progress>,
    );
    const bar = screen.getByRole("progressbar");
    expect(bar.hasAttribute("data-complete")).toBe(true);
    expect(bar.getAttribute("aria-valuenow")).toBe("100");
    rerender(
      <Progress aria-label="Upload">
        <ProgressTrack>
          <ProgressIndicator />
        </ProgressTrack>
      </Progress>,
    );
    expect(screen.getByRole("progressbar").hasAttribute("data-indeterminate")).toBe(true);
    expect(screen.getByRole("progressbar").hasAttribute("aria-valuenow")).toBe(false);
  });

  it("renders custom value text instead of the formatted percentage", () => {
    render(
      <Progress value={3} max={10}>
        <ProgressTrack>
          <ProgressIndicator />
        </ProgressTrack>
        <ProgressValue>3 of 10</ProgressValue>
      </Progress>,
    );
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("3");
    expect(document.querySelector(".ui-progress__value")?.textContent).toBe("3 of 10");
  });
});
