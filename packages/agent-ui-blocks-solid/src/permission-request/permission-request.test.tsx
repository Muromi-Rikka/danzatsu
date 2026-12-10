import { flush } from "solid-js";
import { render, screen, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PermissionRequest, type PermissionRequestProps } from "./permission-request";
import { renderWithProps } from "../test-utils";

const preview = [
  { id: "a", label: "src/checkout/cart.ts", meta: "+12 −4" },
  { id: "b", label: "tests/checkout.spec.ts", meta: "+31 −2" },
  { id: "c", label: "Deploys to production after the merge" },
  { id: "d", label: "Notifies #launch" },
];

const NOW = 1_700_000_000_000;

function request(overrides: Partial<PermissionRequestProps> = {}) {
  return (
    <PermissionRequest
      agent={{ name: "Coder", model: "GPT-6 Sol" }}
      action="push to main"
      target="acme/web"
      risk="risky"
      reason="The fix for the flaky checkout test passed review and all 214 checks."
      preview={preview}
      previewLimit={3}
      {...overrides}
    />
  );
}

function requestProps(overrides: Partial<PermissionRequestProps> = {}): PermissionRequestProps {
  return {
    agent: { name: "Coder", model: "GPT-6 Sol" },
    action: "push to main",
    target: "acme/web",
    risk: "risky",
    reason: "The fix for the flaky checkout test passed review and all 214 checks.",
    preview,
    previewLimit: 3,
    ...overrides,
  };
}

describe("PermissionRequest", () => {
  it("asks as a dialog with the reason, preview and three scopes", () => {
    const { container } = render(() => request());
    flush();

    expect(screen.getByRole("dialog", { name: "Coder wants to push to main" })).toBeVisible();
    expect(screen.getByRole("region", { name: /What will happen/ })).toBeVisible();
    expect(
      screen.getByText("The fix for the flaky checkout test passed review and all 214 checks."),
    ).toBeVisible();
    expect(screen.getByText("Risky")).toBeVisible();
    expect(screen.getByRole("radio", { name: "Just once" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("button", { name: /Allow once/ })).toBeVisible();
    expect(container.querySelector(".ui-prc__count")).toHaveTextContent("4");
    expect(container.querySelectorAll(".ui-prc__item")).toHaveLength(3);
    expect(container.querySelector(".ui-prc")).toHaveAttribute("data-state", "pending");
  });

  it("staggers the preview rows", () => {
    const { container } = render(() => request({ previewLimit: 2 }));
    flush();
    const rows = [...container.querySelectorAll<HTMLElement>(".ui-prc__item")];
    expect(rows.map((row) => row.style.animationDelay)).toEqual(["0ms", "40ms"]);
  });

  it("expands the rest of the preview and collapses it again", async () => {
    const user = userEvent.setup();
    const { container } = render(() => request());
    flush();

    await user.click(screen.getByRole("button", { name: "1 more" }));
    flush();

    expect(container.querySelector(".ui-prc__preview")).toHaveAttribute("data-open");
    expect(screen.getByText("Notifies #launch")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Show less" }));
    flush();

    expect(container.querySelector(".ui-prc__preview")).not.toHaveAttribute("data-open");
    expect(screen.queryByText("Notifies #launch")).not.toBeInTheDocument();
  });

  it("allows once with Enter while the focus is on a scope", async () => {
    const user = userEvent.setup();
    const onDecisionChange = vi.fn();
    render(() => request({ onDecisionChange, now: NOW }));
    flush();

    await user.click(screen.getByRole("radio", { name: "Just once" }));
    flush();
    await user.keyboard("{Enter}");
    flush();

    expect(onDecisionChange).toHaveBeenCalledWith({ allow: true, scope: "once", at: NOW });
    expect(screen.getByRole("status")).toHaveTextContent("Allowed once");
    expect(screen.getByRole("button", { name: "Change" })).toBeVisible();
  });

  it("grants for an hour with an until stamp and counts down", async () => {
    const user = userEvent.setup();
    const onDecisionChange = vi.fn();
    const { container } = render(() => request({ onDecisionChange, now: NOW, duration: 60 }));
    flush();

    await user.click(screen.getByRole("radio", { name: "1 hour" }));
    flush();
    await user.click(screen.getByRole("button", { name: /Allow for 1 hour/ }));
    flush();

    expect(onDecisionChange).toHaveBeenCalledWith({
      allow: true,
      scope: "timed",
      at: NOW,
      until: NOW + 3_600_000,
    });
    expect(screen.getByRole("status")).toHaveTextContent("Allowed for 1 hour");
    expect(screen.getByText(/1 h left · until/)).toBeVisible();
    expect(container.querySelector<HTMLElement>(".ui-prc__drain > span")?.style.transform).toBe(
      "scaleX(1)",
    );
  });

  it("names the button after the chosen scope", async () => {
    const user = userEvent.setup();
    render(() => request({ now: NOW, duration: 90 }));
    flush();

    expect(screen.getByRole("radio", { name: "90 min" })).toBeVisible();
    await user.click(screen.getByRole("radio", { name: "90 min" }));
    flush();
    expect(screen.getByRole("button", { name: /Allow for 90 min/ })).toBeVisible();
  });

  it("denies with Escape from inside the card", async () => {
    const user = userEvent.setup();
    const onDecisionChange = vi.fn();
    render(() => request({ onDecisionChange, now: NOW }));
    flush();

    await user.click(screen.getByRole("radio", { name: "Always" }));
    flush();
    await user.keyboard("{Escape}");
    flush();

    expect(onDecisionChange).toHaveBeenCalledWith({ allow: false, scope: "always", at: NOW });
    expect(screen.getByRole("status")).toHaveTextContent("Denied");
  });

  it("picks how long with the arrow keys and keeps one tab stop", async () => {
    const user = userEvent.setup();
    render(() => request({ now: NOW }));
    flush();

    const once = screen.getByRole("radio", { name: "Just once" });
    await user.click(once);
    flush();
    await user.keyboard("{ArrowRight}");
    flush();

    const hour = screen.getByRole("radio", { name: "1 hour" });
    expect(hour).toHaveAttribute("aria-checked", "true");
    expect(hour).toHaveAttribute("tabindex", "0");
    expect(hour).toHaveFocus();
    expect(once).toHaveAttribute("tabindex", "-1");

    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    flush();
    expect(screen.getByRole("radio", { name: "Always" })).toHaveAttribute("aria-checked", "true");
  });

  it("never offers always for a destructive action and explains why", () => {
    const { container } = render(() => request({ risk: "destructive" }));
    flush();

    expect(container.querySelector(".ui-prc")).toHaveAttribute("data-risk", "destructive");
    expect(screen.queryByRole("radio", { name: "Always" })).not.toBeInTheDocument();
    expect(screen.getByText(/can.t be allowed for always/)).toBeVisible();
    expect(container.querySelector(".ui-prc__risk")).toHaveTextContent("Destructive");
  });

  it("hides the switch when only one scope is offered", () => {
    render(() => request({ scopes: ["once"] }));
    flush();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Allow once/ })).toBeVisible();
  });

  it("revokes a controlled decision and returns to the question", async () => {
    const user = userEvent.setup();
    const onDecisionChange = vi.fn();
    const result = renderWithProps(
      (p) => <PermissionRequest {...p()} />,
      requestProps({
        decision: { allow: true, scope: "once", at: NOW },
        onDecisionChange,
        now: NOW,
      }),
    );

    await user.click(screen.getByRole("button", { name: "Change" }));
    flush();

    expect(onDecisionChange).toHaveBeenCalledWith(null);
    result.rerender(
      requestProps({
        decision: null,
        onDecisionChange,
        now: NOW,
      }),
    );
    expect(screen.getByRole("dialog", { name: "Coder wants to push to main" })).toBeVisible();
  });

  it("marks an elapsed timed grant as expired", () => {
    const { container } = render(() =>
      request({
        decision: { allow: true, scope: "timed", at: NOW - 3_600_000, until: NOW },
        now: NOW,
      }),
    );
    flush();

    expect(container.querySelector(".ui-prc__result")).toHaveAttribute("data-kind", "expired");
    expect(container.querySelector(".ui-prc")).toHaveAttribute("data-state", "expired");
    expect(screen.getByRole("status")).toHaveTextContent("Access expired");
    expect(screen.getByText("Coder will ask again")).toBeVisible();
    expect(screen.getByRole("button", { name: "Ask again" })).toBeVisible();
  });

  it("ticks the time left without a fixed clock and expires when it runs out", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    try {
      render(() =>
        request({
          decision: { allow: true, scope: "timed", at: NOW, until: NOW + 3_600_000 },
        }),
      );
      flush();

      expect(screen.getByText(/1 h left · until/)).toBeVisible();

      vi.advanceTimersByTime(120_000);
      flush();
      expect(screen.getByText(/58 min left · until/)).toBeVisible();

      vi.advanceTimersByTime(3_600_000);
      flush();
      expect(screen.getByRole("status")).toHaveTextContent("Access expired");
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back to initials and a logo mark for the avatar", () => {
    const result = renderWithProps((p) => <PermissionRequest {...p()} />, requestProps());
    const avatar = () => {
      const node = document.querySelector<HTMLElement>(".ui-prc__avatar");
      if (!node) throw new Error("Avatar is missing");
      return node;
    };

    expect(avatar()).toHaveTextContent("C");
    expect(avatar()).not.toHaveAttribute("data-logo");

    result.rerender(requestProps({ agent: { name: "Coder", avatar: <svg data-testid="mark" /> } }));
    expect(avatar()).toHaveAttribute("data-logo");
    expect(within(avatar()).getByTestId("mark")).toBeVisible();
  });
});
