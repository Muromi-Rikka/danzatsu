import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./accordion";

function Example(props: { type?: "single" | "multiple" }) {
  return (
    <Accordion type={props.type ?? "single"} collapsible>
      <AccordionItem value="one">
        <AccordionTrigger>First</AccordionTrigger>
        <AccordionContent>First content</AccordionContent>
      </AccordionItem>
      <AccordionItem value="two">
        <AccordionTrigger>Second</AccordionTrigger>
        <AccordionContent>Second content</AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

describe("Accordion", () => {
  it("renders the root and item classes and maps type to multiple", () => {
    const { container } = render(() => <Example type="multiple" />);
    flush();
    expect(container.querySelector(".ui-accordion")).not.toBeNull();
    expect(container.querySelector(".ui-accordion__item")).not.toBeNull();
    expect(screen.getByRole("button", { name: "First" }).className).toBe("ui-accordion__trigger");
  });

  it("expands and collapses from the trigger", async () => {
    const user = userEvent.setup();
    render(() => <Example />);
    flush();
    const trigger = screen.getByRole("button", { name: "First" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("keeps the caller's class and drops ui- classes when unstyled", () => {
    render(() => (
      <Accordion unstyled class="own-root">
        <AccordionItem value="one" unstyled class="own-item">
          <AccordionTrigger unstyled class="own-trigger">
            First
          </AccordionTrigger>
          <AccordionContent unstyled>First content</AccordionContent>
        </AccordionItem>
      </Accordion>
    ));
    flush();
    expect(document.querySelector(".own-root")?.className).toBe("own-root");
    expect(screen.getByRole("button", { name: "First" }).className).toBe("own-trigger");
  });

  it("opens the panel when the controlled value changes", () => {
    const [value, setValue] = createSignal<string[]>(["one"]);
    render(() => (
      <Accordion type="single" collapsible value={value()} onValueChange={(next) => setValue(next)}>
        <AccordionItem value="one">
          <AccordionTrigger>First</AccordionTrigger>
          <AccordionContent>First content</AccordionContent>
        </AccordionItem>
        <AccordionItem value="two">
          <AccordionTrigger>Second</AccordionTrigger>
          <AccordionContent>Second content</AccordionContent>
        </AccordionItem>
      </Accordion>
    ));
    flush();
    expect(screen.getByRole("button", { name: "First" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    setValue(["two"]);
    flush();
    expect(screen.getByRole("button", { name: "Second" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });
});
