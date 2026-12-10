import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import { Alert, AlertDescription, AlertTitle } from "./alert";

describe("Alert", () => {
  it("renders a default alert with its parts", () => {
    render(() => (
      <Alert>
        <AlertTitle>Heads up</AlertTitle>
        <AlertDescription>Something changed.</AlertDescription>
      </Alert>
    ));
    flush();
    const alert = screen.getByRole("alert");
    expect(alert.className).toBe("ui-alert");
    expect(alert.getAttribute("data-variant")).toBe("default");
    expect(screen.getByText("Heads up").className).toBe("ui-alert__title");
    expect(screen.getByText("Something changed.").className).toBe("ui-alert__description");
  });

  it("renders the destructive variant", () => {
    render(() => (
      <Alert variant="destructive" class="own">
        <AlertDescription>Failed.</AlertDescription>
      </Alert>
    ));
    flush();
    const alert = screen.getByRole("alert");
    expect(alert.className).toBe("ui-alert own");
    expect(alert.getAttribute("data-variant")).toBe("destructive");
  });

  it("drops every ui- class when unstyled", () => {
    render(() => (
      <Alert unstyled class="own">
        <AlertTitle unstyled class="own-title">
          Heads up
        </AlertTitle>
      </Alert>
    ));
    flush();
    const alert = screen.getByRole("alert");
    expect(alert.className).toBe("own");
    expect(alert.hasAttribute("data-variant")).toBe(false);
    expect(screen.getByText("Heads up").className).toBe("own-title");
  });

  it("reacts when the variant changes after render", () => {
    const [variant, setVariant] = createSignal<"default" | "destructive">("default");
    render(() => (
      <Alert variant={variant()}>
        <AlertDescription>Notice.</AlertDescription>
      </Alert>
    ));
    flush();
    const alert = screen.getByRole("alert");
    expect(alert.getAttribute("data-variant")).toBe("default");
    setVariant("destructive");
    flush();
    expect(alert.getAttribute("data-variant")).toBe("destructive");
  });
});
