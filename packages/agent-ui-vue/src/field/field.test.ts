import { describe, expect, it } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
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

const Separators = defineComponent({
  name: "Separators",
  setup() {
    return () => h("div", [h(FieldSeparator), h(FieldSeparator, null, { default: () => "or" })]);
  },
});

describe("Field", () => {
  it("renders the field parts with base classes and options", () => {
    const mounted = render(FieldSet, {
      slots: {
        default: () => [
          h(FieldLegend, { variant: "label" }, { default: () => "Profile" }),
          h(
            FieldGroup,
            { orientation: "horizontal" },
            {
              default: () => [
                h(
                  Field,
                  { orientation: "horizontal" },
                  {
                    default: () => [
                      h(FieldContent, null, {
                        default: () => [
                          h(FieldTitle, null, { default: () => "Name" }),
                          h(FieldDescription, null, { default: () => "How others see you." }),
                        ],
                      }),
                    ],
                  },
                ),
              ],
            },
          ),
        ],
      },
    });
    const container = mounted.container;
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
    const view = render(Field, {
      props: { className: "own" },
      slots: {
        default: () => [h(FieldLabel, { className: "label" }, { default: () => "Name" })],
      },
    });
    expect(view.container.querySelector(".ui-field")?.className).toBe("ui-field own");
    expect(view.container.querySelector(".ui-field__label")?.className).toBe(
      "ui-field__label label",
    );
    view.unmount();
    const second = render(Field, {
      props: { className: "own", unstyled: true },
      slots: {
        default: () => [
          h(FieldLabel, { className: "label", unstyled: true }, { default: () => "Name" }),
        ],
      },
    });
    expect(second.container.querySelector(".own")?.className).toBe("own");
    expect(second.container.querySelector(".label")?.className).toBe("label");
  });

  it("wires the label, description, error and invalid state to the control", async () => {
    const mounted = render(Field, {
      props: { invalid: true },
      slots: {
        default: () => [
          h(FieldLabel, null, { default: () => "Email" }),
          h("input", { id: "email" }),
          h(FieldDescription, null, { default: () => "Help text" }),
          h(FieldError, { match: true }, { default: () => "Required" }),
        ],
      },
    });
    const container = mounted.container;
    await nextTick();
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
    const mounted = render(Separators);
    const container = mounted.container;
    const separators = container.querySelectorAll(".ui-field__separator");
    expect(separators).toHaveLength(2);
    expect(separators[0]!.getAttribute("data-content")).toBe("false");
    expect(separators[1]!.getAttribute("data-content")).toBe("true");
    expect(container.querySelector(".ui-field__separator-content")?.textContent).toBe("or");
  });

  it("disables a field set through the ui-sdk fieldset", () => {
    const mounted = render(FieldSet, {
      props: { disabled: true },
      slots: {
        default: () => [h(Field, null, { default: () => "Field" })],
      },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-field__set")?.hasAttribute("data-disabled")).toBe(true);
  });
});
