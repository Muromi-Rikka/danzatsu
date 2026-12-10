import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import { defineComponent, h, type PropType } from "vue";
import { Progress, ProgressIndicator, ProgressTrack, ProgressValue } from "./progress";

const StyledExample = defineComponent({
  props: {
    unstyled: { type: Boolean, default: false },
    value: { type: Number as PropType<number | null>, default: 40 },
    max: { type: Number, default: 100 },
  },
  setup(props) {
    return () => {
      const variant = { unstyled: props.unstyled };
      return h(
        Progress,
        { value: props.value, max: props.max, className: "own", ...variant },
        {
          default: () => [
            h(ProgressTrack, { className: "track", ...variant }, () =>
              h(ProgressIndicator, { className: "indicator", ...variant }),
            ),
            h(ProgressValue, { className: "value", ...variant }),
          ],
        },
      );
    };
  },
});

describe("Progress", () => {
  it("renders the progressbar with value, track and indicator", () => {
    const mounted = render(Progress, {
      props: { value: 40, max: 100, "aria-label": "Upload" },
      slots: {
        default: () => [h(ProgressTrack, null, () => h(ProgressIndicator)), h(ProgressValue)],
      },
    });
    const container = mounted.container;
    const bar = screen.getByRole("progressbar", { name: "Upload" });
    expect(bar.className).toBe("ui-progress");
    expect(bar.getAttribute("aria-valuenow")).toBe("40");
    expect(bar.getAttribute("aria-valuemax")).toBe("100");
    expect(container.querySelector(".ui-progress__track")).not.toBeNull();
    expect(container.querySelector(".ui-progress__indicator")).not.toBeNull();
    expect(container.querySelector(".ui-progress__value")?.textContent).toBe("40%");
  });

  it("keeps caller classes and drops ui- classes when unstyled", async () => {
    const view = render(StyledExample);
    const container = view.container;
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
    await view.rerender({ unstyled: true, value: 40, max: 100 });
    expect(container.querySelector(".own")?.className).toBe("own");
    expect(container.querySelector(".track")?.className).toBe("track");
    expect(container.querySelector(".indicator")?.className).toBe("indicator");
    expect(container.querySelector(".value")?.className).toBe("value");
  });

  it("marks complete and indeterminate states from ui-sdk", async () => {
    const ValueExample = defineComponent({
      props: {
        value: { type: Number as PropType<number | null>, default: undefined },
        max: { type: Number as PropType<number | undefined>, default: undefined },
      },
      setup(props) {
        return () =>
          h(
            Progress,
            { value: props.value, max: props.max, "aria-label": "Upload" },
            { default: () => h(ProgressTrack, null, () => h(ProgressIndicator)) },
          );
      },
    });
    const view = render(ValueExample, { props: { value: 100, max: 100 } });
    const bar = screen.getByRole("progressbar");
    expect(bar.hasAttribute("data-complete")).toBe(true);
    expect(bar.getAttribute("aria-valuenow")).toBe("100");
    await view.rerender({ value: undefined, max: undefined });
    expect(screen.getByRole("progressbar").hasAttribute("data-indeterminate")).toBe(true);
    expect(screen.getByRole("progressbar").hasAttribute("aria-valuenow")).toBe(false);
  });

  it("renders custom value text instead of the formatted percentage", () => {
    render(Progress, {
      props: { value: 3, max: 10 },
      slots: {
        default: () => [
          h(ProgressTrack, null, () => h(ProgressIndicator)),
          h(ProgressValue, null, () => "3 of 10"),
        ],
      },
    });
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("3");
    expect(document.querySelector(".ui-progress__value")?.textContent).toBe("3 of 10");
  });
});
