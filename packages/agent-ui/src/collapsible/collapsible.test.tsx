import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible";

describe("Collapsible", () => {
  it("renders classes and toggles open state", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Collapsible>
        <CollapsibleTrigger>Details</CollapsibleTrigger>
        <CollapsibleContent>Hidden content</CollapsibleContent>
      </Collapsible>,
    );
    expect(container.querySelector(".ui-collapsible")).not.toBeNull();
    const trigger = screen.getByRole("button", { name: "Details" });
    expect(trigger.className).toBe("ui-collapsible__trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector(".ui-collapsible__content")).not.toBeNull();
  });

  it("drops ui- classes when unstyled", () => {
    render(
      <Collapsible unstyled className="own-root">
        <CollapsibleTrigger unstyled className="own-trigger">
          Details
        </CollapsibleTrigger>
        <CollapsibleContent unstyled>Hidden content</CollapsibleContent>
      </Collapsible>,
    );
    expect(document.querySelector(".own-root")?.className).toBe("own-root");
    expect(screen.getByRole("button", { name: "Details" }).className).toBe("own-trigger");
  });
});
