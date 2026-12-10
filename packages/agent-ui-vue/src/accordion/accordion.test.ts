import { describe, expect, it } from "vitest";
import { h, nextTick } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./accordion";

type ExampleProps = {
  type?: "single" | "multiple";
  unstyled?: boolean;
  className?: string;
  value?: string[];
};

function Example(props: ExampleProps) {
  return h(
    Accordion,
    {
      type: props.type ?? "single",
      collapsible: true,
      value: props.value,
      unstyled: props.unstyled,
      className: props.className,
    },
    {
      default: () => [
        h(
          AccordionItem,
          {
            value: "one",
            unstyled: props.unstyled,
            className: props.unstyled ? "own-item" : undefined,
          },
          {
            default: () => [
              h(
                AccordionTrigger,
                { unstyled: props.unstyled, className: props.unstyled ? "own-trigger" : undefined },
                {
                  default: () => "First",
                },
              ),
              h(AccordionContent, null, { default: () => "First content" }),
            ],
          },
        ),
        h(
          AccordionItem,
          { value: "two" },
          {
            default: () => [
              h(AccordionTrigger, null, { default: () => "Second" }),
              h(AccordionContent, null, { default: () => "Second content" }),
            ],
          },
        ),
      ],
    },
  );
}

describe("Accordion", () => {
  it("renders the root and item classes and maps type to multiple", () => {
    const mounted = render(Example, { props: { type: "multiple" } });
    const container = mounted.container;
    expect(container.querySelector(".ui-accordion")).not.toBeNull();
    expect(container.querySelector(".ui-accordion__item")).not.toBeNull();
    expect(screen.getByRole("button", { name: "First" }).className).toBe("ui-accordion__trigger");
  });

  it("expands and collapses from the trigger", async () => {
    const user = userEvent.setup();
    render(Example);
    const trigger = screen.getByRole("button", { name: "First" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    await nextTick();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    await user.click(trigger);
    await nextTick();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("keeps the caller's class and drops ui- classes when unstyled", () => {
    render(Example, { props: { unstyled: true, className: "own-root" } });
    expect(document.querySelector(".own-root")?.className).toBe("own-root");
    expect(screen.getByRole("button", { name: "First" }).className).toBe("own-trigger");
  });

  it("opens the panel when the controlled value changes", async () => {
    const mounted = render(Example, { props: { value: ["one"] } });
    expect(screen.getByRole("button", { name: "First" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    await mounted.rerender({ value: ["two"] });
    await nextTick();
    expect(screen.getByRole("button", { name: "Second" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });
});
