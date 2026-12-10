import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import { h } from "vue";
import { Alert, AlertDescription, AlertTitle } from "./alert";

describe("Alert", () => {
  it("renders a default alert with its parts", () => {
    render(Alert, {
      slots: {
        default: () => [
          h(AlertTitle, null, () => "Heads up"),
          h(AlertDescription, null, () => "Something changed."),
        ],
      },
    });
    const alert = screen.getByRole("alert");
    expect(alert.className).toBe("ui-alert");
    expect(alert.getAttribute("data-variant")).toBe("default");
    expect(screen.getByText("Heads up").className).toBe("ui-alert__title");
    expect(screen.getByText("Something changed.").className).toBe("ui-alert__description");
  });

  it("renders the destructive variant", () => {
    render(Alert, {
      props: { variant: "destructive", className: "own" },
      slots: {
        default: () => h(AlertDescription, null, () => "Failed."),
      },
    });
    const alert = screen.getByRole("alert");
    expect(alert.className).toBe("ui-alert own");
    expect(alert.getAttribute("data-variant")).toBe("destructive");
  });

  it("drops every ui- class when unstyled", () => {
    render(Alert, {
      props: { unstyled: true, className: "own" },
      slots: {
        default: () => h(AlertTitle, { unstyled: true, className: "own-title" }, () => "Heads up"),
      },
    });
    const alert = screen.getByRole("alert");
    expect(alert.className).toBe("own");
    expect(alert.hasAttribute("data-variant")).toBe(false);
    expect(screen.getByText("Heads up").className).toBe("own-title");
  });
});
