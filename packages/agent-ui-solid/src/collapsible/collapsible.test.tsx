import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible";

describe("Collapsible", () => {
  it("renders classes and toggles open state", async () => {
    const user = userEvent.setup();
    const { container } = render(() => (
      <Collapsible>
        <CollapsibleTrigger>Details</CollapsibleTrigger>
        <CollapsibleContent>Hidden content</CollapsibleContent>
      </Collapsible>
    ));
    flush();
    expect(container.querySelector(".ui-collapsible")).not.toBeNull();
    const trigger = screen.getByRole("button", { name: "Details" });
    expect(trigger.className).toBe("ui-collapsible__trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector(".ui-collapsible__content")).not.toBeNull();
  });

  it("drops ui- classes when unstyled", () => {
    render(() => (
      <Collapsible unstyled class="own-root">
        <CollapsibleTrigger unstyled class="own-trigger">
          Details
        </CollapsibleTrigger>
        <CollapsibleContent unstyled>Hidden content</CollapsibleContent>
      </Collapsible>
    ));
    flush();
    expect(document.querySelector(".own-root")?.className).toBe("own-root");
    expect(screen.getByRole("button", { name: "Details" }).className).toBe("own-trigger");
  });

  it("opens when the controlled open prop changes", () => {
    const [open, setOpen] = createSignal(false);
    render(() => (
      <Collapsible open={open()} onOpenChange={setOpen}>
        <CollapsibleTrigger>Details</CollapsibleTrigger>
        <CollapsibleContent>Hidden content</CollapsibleContent>
      </Collapsible>
    ));
    flush();
    expect(screen.getByRole("button", { name: "Details" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
    setOpen(true);
    flush();
    expect(screen.getByRole("button", { name: "Details" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });
});
