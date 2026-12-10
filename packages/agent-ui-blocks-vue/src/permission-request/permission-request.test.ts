import { describe, expect, it, vi } from "vitest";
import { h, nextTick } from "vue";
import { screen, within } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { PermissionRequest, type PermissionRequestProps } from "./permission-request";

const preview = [
  { id: "a", label: "src/checkout/cart.ts", meta: "+12 −4" },
  { id: "b", label: "tests/checkout.spec.ts", meta: "+31 −2" },
  { id: "c", label: "Deploys to production after the merge" },
  { id: "d", label: "Notifies #launch" },
];

const NOW = 1_700_000_000_000;

function request(overrides: Partial<PermissionRequestProps> = {}): Record<string, unknown> {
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
    const mounted = render(PermissionRequest, { props: request() });
    const container = mounted.container;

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
    const mounted = render(PermissionRequest, { props: request({ previewLimit: 2 }) });
    const container = mounted.container;
    const rows = [...container.querySelectorAll<HTMLElement>(".ui-prc__item")];
    expect(rows.map((row) => row.style.animationDelay)).toEqual(["0ms", "40ms"]);
  });

  it("expands the rest of the preview and collapses it again", async () => {
    const user = userEvent.setup();
    const mounted = render(PermissionRequest, { props: request() });
    const container = mounted.container;

    await user.click(screen.getByRole("button", { name: "1 more" }));

    expect(container.querySelector(".ui-prc__preview")).toHaveAttribute("data-open");
    expect(screen.getByText("Notifies #launch")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Show less" }));

    expect(container.querySelector(".ui-prc__preview")).not.toHaveAttribute("data-open");
    expect(screen.queryByText("Notifies #launch")).not.toBeInTheDocument();
  });

  it("allows once with Enter while the focus is on a scope", async () => {
    const user = userEvent.setup();
    const onDecisionChange = vi.fn();
    render(PermissionRequest, { props: request({ onDecisionChange, now: NOW }) });

    await user.click(screen.getByRole("radio", { name: "Just once" }));
    await user.keyboard("{Enter}");

    expect(onDecisionChange).toHaveBeenCalledWith({ allow: true, scope: "once", at: NOW });
    expect(screen.getByRole("status")).toHaveTextContent("Allowed once");
    expect(screen.getByRole("button", { name: "Change" })).toBeVisible();
  });

  it("grants for an hour with an until stamp and counts down", async () => {
    const user = userEvent.setup();
    const onDecisionChange = vi.fn();
    const mounted = render(PermissionRequest, {
      props: request({ onDecisionChange, now: NOW, duration: 60 }),
    });
    const container = mounted.container;

    await user.click(screen.getByRole("radio", { name: "1 hour" }));
    await user.click(screen.getByRole("button", { name: /Allow for 1 hour/ }));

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
    render(PermissionRequest, { props: request({ now: NOW, duration: 90 }) });

    expect(screen.getByRole("radio", { name: "90 min" })).toBeVisible();
    await user.click(screen.getByRole("radio", { name: "90 min" }));
    expect(screen.getByRole("button", { name: /Allow for 90 min/ })).toBeVisible();
  });

  it("denies with Escape from inside the card", async () => {
    const user = userEvent.setup();
    const onDecisionChange = vi.fn();
    render(PermissionRequest, { props: request({ onDecisionChange, now: NOW }) });

    await user.click(screen.getByRole("radio", { name: "Always" }));
    await user.keyboard("{Escape}");

    expect(onDecisionChange).toHaveBeenCalledWith({ allow: false, scope: "always", at: NOW });
    expect(screen.getByRole("status")).toHaveTextContent("Denied");
  });

  it("picks how long with the arrow keys and keeps one tab stop", async () => {
    const user = userEvent.setup();
    render(PermissionRequest, { props: request({ now: NOW }) });

    const once = screen.getByRole("radio", { name: "Just once" });
    await user.click(once);
    await user.keyboard("{ArrowRight}");

    const hour = screen.getByRole("radio", { name: "1 hour" });
    expect(hour).toHaveAttribute("aria-checked", "true");
    expect(hour).toHaveAttribute("tabindex", "0");
    expect(hour).toHaveFocus();
    expect(once).toHaveAttribute("tabindex", "-1");

    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Always" })).toHaveAttribute("aria-checked", "true");
  });

  it("never offers always for a destructive action and explains why", () => {
    const mounted = render(PermissionRequest, { props: request({ risk: "destructive" }) });
    const container = mounted.container;

    expect(container.querySelector(".ui-prc")).toHaveAttribute("data-risk", "destructive");
    expect(screen.queryByRole("radio", { name: "Always" })).not.toBeInTheDocument();
    expect(screen.getByText(/can.t be allowed for always/)).toBeVisible();
    expect(container.querySelector(".ui-prc__risk")).toHaveTextContent("Destructive");
  });

  it("hides the switch when only one scope is offered", () => {
    render(PermissionRequest, { props: request({ scopes: ["once"] }) });
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Allow once/ })).toBeVisible();
  });

  it("revokes a controlled decision and returns to the question", async () => {
    const user = userEvent.setup();
    const onDecisionChange = vi.fn();
    const mounted = render(PermissionRequest, {
      props: request({
        decision: { allow: true, scope: "once", at: NOW },
        onDecisionChange,
        now: NOW,
      }),
    });

    await user.click(screen.getByRole("button", { name: "Change" }));

    expect(onDecisionChange).toHaveBeenCalledWith(null);
    await mounted.rerender(
      request({
        decision: null,
        onDecisionChange,
        now: NOW,
      }),
    );
    expect(screen.getByRole("dialog", { name: "Coder wants to push to main" })).toBeVisible();
  });

  it("marks an elapsed timed grant as expired", () => {
    const mounted = render(PermissionRequest, {
      props: request({
        decision: { allow: true, scope: "timed", at: NOW - 3_600_000, until: NOW },
        now: NOW,
      }),
    });
    const container = mounted.container;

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
      render(PermissionRequest, {
        props: request({
          decision: { allow: true, scope: "timed", at: NOW, until: NOW + 3_600_000 },
        }),
      });

      expect(screen.getByText(/1 h left · until/)).toBeVisible();

      vi.advanceTimersByTime(120_000);
      await nextTick();
      expect(screen.getByText(/58 min left · until/)).toBeVisible();

      vi.advanceTimersByTime(3_600_000);
      await nextTick();
      expect(screen.getByRole("status")).toHaveTextContent("Access expired");
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back to initials and a logo mark for the avatar", async () => {
    const mounted = render(PermissionRequest, { props: request() });
    const container = mounted.container;
    const avatar = () => {
      const node = container.querySelector<HTMLElement>(".ui-prc__avatar");
      if (!node) throw new Error("Avatar is missing");
      return node;
    };

    expect(avatar()).toHaveTextContent("C");
    expect(avatar()).not.toHaveAttribute("data-logo");

    await mounted.rerender(
      request({
        agent: { name: "Coder", avatar: h("svg", { "data-testid": "mark" }) },
      }),
    );
    expect(avatar()).toHaveAttribute("data-logo");
    expect(within(avatar()).getByTestId("mark")).toBeVisible();
  });
});
