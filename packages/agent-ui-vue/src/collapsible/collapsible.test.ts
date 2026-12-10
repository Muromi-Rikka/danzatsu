import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { h } from "vue";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible";

describe("Collapsible", () => {
  it("renders classes and toggles open state", async () => {
    const user = userEvent.setup();
    const mounted = render(Collapsible, {
      slots: {
        default: () => [
          h(CollapsibleTrigger, null, () => "Details"),
          h(CollapsibleContent, null, () => "Hidden content"),
        ],
      },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-collapsible")).not.toBeNull();
    const trigger = screen.getByRole("button", { name: "Details" });
    expect(trigger.className).toBe("ui-collapsible__trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector(".ui-collapsible__content")).not.toBeNull();
  });

  it("drops ui- classes when unstyled", () => {
    render(Collapsible, {
      props: { unstyled: true, className: "own-root" },
      slots: {
        default: () => [
          h(CollapsibleTrigger, { unstyled: true, className: "own-trigger" }, () => "Details"),
          h(CollapsibleContent, { unstyled: true }, () => "Hidden content"),
        ],
      },
    });
    expect(document.querySelector(".own-root")?.className).toBe("own-root");
    expect(screen.getByRole("button", { name: "Details" }).className).toBe("own-trigger");
  });
});
