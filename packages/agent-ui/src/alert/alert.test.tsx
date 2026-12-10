import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Alert, AlertDescription, AlertTitle } from "./alert";

describe("Alert", () => {
  it("renders a default alert with its parts", () => {
    render(
      <Alert>
        <AlertTitle>Heads up</AlertTitle>
        <AlertDescription>Something changed.</AlertDescription>
      </Alert>,
    );
    const alert = screen.getByRole("alert");
    expect(alert.className).toBe("ui-alert");
    expect(alert.getAttribute("data-variant")).toBe("default");
    expect(screen.getByText("Heads up").className).toBe("ui-alert__title");
    expect(screen.getByText("Something changed.").className).toBe("ui-alert__description");
  });

  it("renders the destructive variant", () => {
    render(
      <Alert variant="destructive" className="own">
        <AlertDescription>Failed.</AlertDescription>
      </Alert>,
    );
    const alert = screen.getByRole("alert");
    expect(alert.className).toBe("ui-alert own");
    expect(alert.getAttribute("data-variant")).toBe("destructive");
  });

  it("drops every ui- class when unstyled", () => {
    render(
      <Alert unstyled className="own">
        <AlertTitle unstyled className="own-title">
          Heads up
        </AlertTitle>
      </Alert>,
    );
    const alert = screen.getByRole("alert");
    expect(alert.className).toBe("own");
    expect(alert.hasAttribute("data-variant")).toBe(false);
    expect(screen.getByText("Heads up").className).toBe("own-title");
  });
});
