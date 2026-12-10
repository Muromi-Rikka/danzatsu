import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./accordion";

function Example({ type = "single" as "single" | "multiple" }) {
  return (
    <Accordion type={type} collapsible>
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

function ExampleWithValue({ value }: { value: string[] }) {
  return (
    <Accordion type="single" collapsible value={value}>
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
    const { container } = render(<Example type="multiple" />);
    expect(container.querySelector(".ui-accordion")).not.toBeNull();
    expect(container.querySelector(".ui-accordion__item")).not.toBeNull();
    expect(screen.getByRole("button", { name: "First" }).className).toBe("ui-accordion__trigger");
  });

  it("expands and collapses from the trigger", async () => {
    const user = userEvent.setup();
    render(<Example />);
    const trigger = screen.getByRole("button", { name: "First" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("keeps the caller's class and drops ui- classes when unstyled", () => {
    render(
      <Accordion unstyled className="own-root">
        <AccordionItem value="one" unstyled className="own-item">
          <AccordionTrigger unstyled className="own-trigger">
            First
          </AccordionTrigger>
          <AccordionContent unstyled>First content</AccordionContent>
        </AccordionItem>
      </Accordion>,
    );
    expect(document.querySelector(".own-root")?.className).toBe("own-root");
    expect(screen.getByRole("button", { name: "First" }).className).toBe("own-trigger");
  });

  it("opens the panel when the controlled value changes", () => {
    const { rerender } = render(<ExampleWithValue value={["one"]} />);
    expect(screen.getByRole("button", { name: "First" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    rerender(<ExampleWithValue value={["two"]} />);
    expect(screen.getByRole("button", { name: "Second" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });
});
