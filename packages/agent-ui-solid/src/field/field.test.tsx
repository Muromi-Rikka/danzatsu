import { describe, expect, it } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "./field";

describe("Field", () => {
  it("renders the field parts with base classes and options", () => {
    const { container } = render(() => (
      <FieldSet>
        <FieldLegend variant="label">Profile</FieldLegend>
        <FieldGroup orientation="horizontal">
          <Field orientation="horizontal">
            <FieldContent>
              <FieldTitle>Name</FieldTitle>
              <FieldDescription>How others see you.</FieldDescription>
            </FieldContent>
          </Field>
        </FieldGroup>
      </FieldSet>
    ));
    flush();
    const set = container.querySelector(".ui-field__set");
    expect(set).not.toBeNull();
    expect(container.querySelector(".ui-field__legend")?.getAttribute("data-variant")).toBe(
      "label",
    );
    expect(container.querySelector(".ui-field__group")?.getAttribute("data-orientation")).toBe(
      "horizontal",
    );
    expect(container.querySelector(".ui-field")?.getAttribute("data-orientation")).toBe(
      "horizontal",
    );
    expect(container.querySelector(".ui-field__content")).not.toBeNull();
    expect(container.querySelector(".ui-field__title")?.textContent).toBe("Name");
    expect(container.querySelector(".ui-field__description")?.textContent).toBe(
      "How others see you.",
    );
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const { container, unmount } = render(() => (
      <Field class="own">
        <FieldLabel class="label">Name</FieldLabel>
      </Field>
    ));
    flush();
    expect(container.querySelector(".ui-field")?.className).toBe("ui-field own");
    expect(container.querySelector(".ui-field__label")?.className).toBe("ui-field__label label");
    unmount();
    const second = render(() => (
      <Field class="own" unstyled>
        <FieldLabel class="label" unstyled>
          Name
        </FieldLabel>
      </Field>
    ));
    flush();
    expect(second.container.querySelector(".own")?.className).toBe("own");
    expect(second.container.querySelector(".label")?.className).toBe("label");
  });

  it("wires the label, description, error and invalid state to the control", async () => {
    const { container } = render(() => (
      <Field invalid>
        <FieldLabel>Email</FieldLabel>
        <input id="email" />
        <FieldDescription>Help text</FieldDescription>
        <FieldError match>Required</FieldError>
      </Field>
    ));
    flush();
    await new Promise((resolve) => setTimeout(resolve, 20));
    flush();
    const input = container.querySelector("input")!;
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const describedBy = (input.getAttribute("aria-describedby") ?? "").split(" ");
    const description = container.querySelector(".ui-field__description");
    const error = container.querySelector(".ui-field__error");
    expect(description?.id).toBeTruthy();
    expect(error?.id).toBeTruthy();
    expect(describedBy).toContain(description!.id);
    expect(describedBy).toContain(error!.id);
    expect(screen.getByText("Required")).toBeTruthy();
  });

  it("renders a separator with and without content", () => {
    const { container } = render(() => (
      <>
        <FieldSeparator />
        <FieldSeparator>or</FieldSeparator>
      </>
    ));
    flush();
    const separators = container.querySelectorAll(".ui-field__separator");
    expect(separators).toHaveLength(2);
    expect(separators[0]!.getAttribute("data-content")).toBe("false");
    expect(separators[1]!.getAttribute("data-content")).toBe("true");
    expect(container.querySelector(".ui-field__separator-content")?.textContent).toBe("or");
  });

  it("disables a field set through the ui-sdk fieldset", () => {
    const { container } = render(() => (
      <FieldSet disabled>
        <Field>Field</Field>
      </FieldSet>
    ));
    flush();
    expect(container.querySelector(".ui-field__set")?.hasAttribute("data-disabled")).toBe(true);
  });
});
