import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApprovalCard, type ApprovalDetail } from "./approval-card";

const details: ApprovalDetail[] = [
  { label: "To", value: "Customers – EU (42)" },
  { label: "Subject", value: "What's new in October" },
];

const OUTPUTS = ["onDeny", "onEdit", "onExpire"] as const;

function subscribe(output: unknown, handler: unknown): void {
  if (typeof output !== "object" || output === null || !("subscribe" in output)) return;
  const listen = output.subscribe;
  if (typeof listen === "function") listen.call(output, handler);
}

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<ApprovalCard> {
  const fixture = TestBed.createComponent(ApprovalCard);
  fixture.componentRef.setInput("title", "Send campaign email");
  fixture.componentRef.setInput("description", "October product update · Newsletter");
  fixture.componentRef.setInput("risk", "medium");
  fixture.componentRef.setInput("details", details);
  fixture.componentRef.setInput("label", "Step 4 · gmail.send");
  for (const [key, value] of Object.entries(overrides)) {
    if ((OUTPUTS as readonly string[]).includes(key) && typeof value === "function") {
      subscribe(fixture.componentInstance[key as (typeof OUTPUTS)[number]], value);
    } else {
      fixture.componentRef.setInput(key, value);
    }
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<ApprovalCard>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function text(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, " ").trim() ?? "";
}

function button(fixture: ComponentFixture<ApprovalCard>, className: string): HTMLButtonElement {
  const element = root(fixture).querySelector<HTMLButtonElement>(className);
  if (!element) throw new Error(`missing ${className}`);
  return element;
}

describe("ApprovalCard", () => {
  it("renders the request with details, risk and label", () => {
    const fixture = mount();
    const group = root(fixture).querySelector('[role="group"]');
    expect(group).toHaveAttribute("data-status", "pending");
    expect(group).toHaveAttribute("data-label");
    expect(text(root(fixture).querySelector(".ui-apc__desc"))).toBe(
      "October product update · Newsletter",
    );
    expect(text(root(fixture).querySelector(".ui-apc__details"))).toContain("Customers – EU (42)");
    expect(text(root(fixture).querySelector(".ui-apc__label"))).toBe("Step 4 · gmail.send");
    expect(text(root(fixture).querySelector(".ui-apc__risk"))).toBe("Medium risk");
    expect(button(fixture, ".ui-apc__approve")).toHaveAttribute(
      "aria-keyshortcuts",
      "Meta+Enter Control+Enter",
    );
    expect(button(fixture, ".ui-apc__deny")).toHaveAttribute("aria-keyshortcuts", "Escape");
    expect(root(fixture).querySelector('[role="checkbox"]')).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("approves with the always flag and moves to the resolved row", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const fixture = mount({ onApprove });

    await user.click(root(fixture).querySelector('[role="checkbox"]')!);
    fixture.detectChanges();
    await user.click(button(fixture, ".ui-apc__approve"));
    fixture.detectChanges();

    expect(onApprove).toHaveBeenCalledWith({ always: true });
    expect(root(fixture).querySelector('[role="group"]')).toHaveAttribute(
      "data-status",
      "approved",
    );
    const row = root(fixture).querySelector('[aria-label="Approved: Send campaign email"]');
    expect(row).toHaveAttribute("data-status", "approved");
    expect(row?.querySelector(".ui-apc__mark")).not.toBeNull();
    expect(root(fixture).querySelector(".ui-apc__pending")).toHaveAttribute("data-leaving");
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root(fixture).querySelector(".ui-apc__approve")).toBeNull();
    });
  });

  it("moves focus to the resolved row after a decision", async () => {
    const user = userEvent.setup();
    const fixture = mount();

    await user.click(button(fixture, ".ui-apc__approve"));
    fixture.detectChanges();

    const row = root(fixture).querySelector('[aria-label="Approved: Send campaign email"]');
    await vi.waitFor(() => expect(row).toHaveFocus());
  });

  it("locks the card while the approval promise runs and keeps it pending on rejection", async () => {
    const gate = Promise.withResolvers<void>();
    const onApprove = vi.fn(() => gate.promise);
    const fixture = mount({ onApprove });

    button(fixture, ".ui-apc__approve").click();
    fixture.detectChanges();

    const group = root(fixture).querySelector('[role="group"]');
    expect(group).toHaveAttribute("aria-busy", "true");
    expect(group).toHaveAttribute("data-busy");
    expect(button(fixture, ".ui-apc__approve")).toHaveAttribute("aria-disabled", "true");
    expect(root(fixture).querySelector(".ui-apc__spinner")).not.toBeNull();

    gate.reject(new Error("nope"));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root(fixture).querySelector('[role="group"]')).not.toHaveAttribute("aria-busy");
    });
    expect(root(fixture).querySelector('[role="group"]')).toHaveAttribute("data-status", "pending");
  });

  it("stays locked until the approval promise resolves, then flips to approved", async () => {
    vi.useFakeTimers();
    const onApprove = vi.fn(() => {
      const { promise, resolve } = Promise.withResolvers<void>();
      window.setTimeout(resolve, 700);
      return promise;
    });
    try {
      const fixture = mount({ onApprove });

      button(fixture, ".ui-apc__approve").click();
      fixture.detectChanges();
      expect(root(fixture).querySelector('[role="group"]')).toHaveAttribute("aria-busy", "true");
      expect(button(fixture, ".ui-apc__approve")).toHaveAttribute("aria-disabled", "true");

      await vi.advanceTimersByTimeAsync(700);
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      expect(root(fixture).querySelector('[role="group"]')).toHaveAttribute(
        "data-status",
        "approved",
      );
      expect(root(fixture).querySelector('[role="group"]')).not.toHaveAttribute("aria-busy");
    } finally {
      vi.useRealTimers();
    }
  });

  it("denies with Escape while focus is in the card", async () => {
    const user = userEvent.setup();
    const onDeny = vi.fn();
    const fixture = mount({ onDeny });

    await user.click(root(fixture).querySelector('[role="checkbox"]')!);
    fixture.detectChanges();
    expect(root(fixture).querySelector('[role="group"]')).toHaveAttribute("data-status", "pending");
    await user.keyboard("{Escape}");
    fixture.detectChanges();

    expect(onDeny).toHaveBeenCalledWith({ reason: "user" });
    const row = root(fixture).querySelector('[aria-label="Denied: Send campaign email"]');
    expect(row).toBeVisible();
    expect(row).toHaveAttribute("data-status", "denied");
  });

  it("approves with the meta shortcut from the checkbox", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const fixture = mount({ onApprove });

    await user.click(root(fixture).querySelector('[role="checkbox"]')!);
    fixture.detectChanges();
    await user.keyboard("{Meta>}{Enter}{/Meta}");

    expect(onApprove).toHaveBeenCalledWith({ always: true });
  });

  it("tab order runs checkbox, edit, deny, approve", async () => {
    const user = userEvent.setup();
    const fixture = mount({ onEdit: () => undefined });

    await user.tab();
    expect(root(fixture).querySelector('[role="checkbox"]')).toHaveFocus();

    await user.tab();
    expect(root(fixture).querySelector(".ui-apc__btn--ghost")).toHaveFocus();

    await user.tab();
    expect(button(fixture, ".ui-apc__deny")).toHaveFocus();

    await user.tab();
    expect(button(fixture, ".ui-apc__approve")).toHaveFocus();
  });

  it("expires on its own and denies with the timeout reason", async () => {
    vi.useFakeTimers();
    try {
      const onDeny = vi.fn();
      const onExpire = vi.fn();
      const fixture = mount({ expiresIn: 3, onDeny, onExpire });

      const expires = root(fixture).querySelector(".ui-apc__expires");
      expect(text(expires)).toBe("Expires in 0:03");
      expect(expires).not.toBeNull();

      await vi.advanceTimersByTimeAsync(3100);
      fixture.detectChanges();

      expect(onExpire).toHaveBeenCalledTimes(1);
      expect(onDeny).toHaveBeenCalledWith({ reason: "timeout" });
      expect(
        root(fixture).querySelector('[aria-label="Denied: Send campaign email"]'),
      ).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("turns the countdown amber in the last ten seconds", async () => {
    vi.useFakeTimers();
    try {
      const fixture = mount({ expiresIn: 12 });

      expect(root(fixture).querySelector(".ui-apc__expires")).not.toHaveAttribute("data-low");

      await vi.advanceTimersByTimeAsync(2100);
      fixture.detectChanges();

      expect(text(root(fixture).querySelector(".ui-apc__expires"))).toBe("Expires in 0:10");
      expect(root(fixture).querySelector(".ui-apc__expires")).toHaveAttribute("data-low");
    } finally {
      vi.useRealTimers();
    }
  });

  it("pauses the countdown while focus is inside the card", async () => {
    vi.useFakeTimers();
    try {
      const onDeny = vi.fn();
      const fixture = mount({ expiresIn: 5, onDeny });

      button(fixture, ".ui-apc__approve").focus();
      await vi.advanceTimersByTimeAsync(4000);
      fixture.detectChanges();
      expect(text(root(fixture).querySelector(".ui-apc__expires"))).toBe("Expires in 0:05");

      const active = document.activeElement;
      if (!(active instanceof HTMLElement)) throw new Error("nothing focused");
      active.blur();
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(5100);
      fixture.detectChanges();
      expect(onDeny).toHaveBeenCalledWith({ reason: "timeout" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the edit button before deny and reports the callback", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const fixture = mount({ onEdit });

    const edit = root(fixture).querySelector(".ui-apc__btn--ghost");
    expect(edit).toHaveClass("ui-apc__btn--ghost");
    expect(edit?.parentElement?.querySelector(".ui-apc__deny")).not.toBeNull();

    await user.click(edit!);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("keeps the actions inside the card when asked", () => {
    const fixture = mount({ actions: "card" });
    expect(root(fixture).querySelector('[role="group"]')).toHaveAttribute("data-actions", "card");
    const approve = button(fixture, ".ui-apc__approve");
    expect(approve).toBeVisible();
    expect(approve.closest(".ui-apc__card")).not.toBeNull();
  });

  it("hides the always checkbox and shortcut hints when asked", () => {
    const fixture = mount({ allowAlways: false, shortcuts: false });

    expect(root(fixture).querySelector('[role="checkbox"]')).toBeNull();
    expect(root(fixture).querySelector(".ui-apc__kbd")).toBeNull();
  });

  it("tints the risk badge by level", () => {
    const fixture = mount({ risk: "high" });

    const badge = root(fixture).querySelector(".ui-apc__risk");
    expect(badge).toHaveAttribute("data-risk", "high");
    expect(text(badge)).toBe("High risk");
  });

  it("starts resolved and re-enters pending when the status resets", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const fixture = mount({ defaultStatus: "approved", onApprove });

    expect(
      root(fixture).querySelector('[aria-label="Approved: Send campaign email"]'),
    ).not.toBeNull();
    expect(root(fixture).querySelector(".ui-apc__approve")).toBeNull();

    fixture.componentRef.setInput("status", "pending");
    fixture.detectChanges();
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-apc__pending")).toHaveAttribute("data-entering");

    await user.click(button(fixture, ".ui-apc__approve"));
    fixture.detectChanges();
    expect(onApprove).toHaveBeenCalledWith({ always: false });
  });

  it("names the countdown for screen readers and drops it once decided", async () => {
    const fixture = mount({ expiresIn: 90 });
    const spoken = text(root(fixture).querySelector(".ui-apc__sr[id$='-countdown']"));
    expect(spoken).toBe(
      "Expires in 90 seconds unless approved. The timer pauses while the card is hovered or focused.",
    );
    expect(
      root(fixture).querySelector('[role="group"]')?.getAttribute("aria-describedby"),
    ).toContain("countdown");

    await userEvent.setup().click(button(fixture, ".ui-apc__deny"));
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-apc__expires")).toBeNull();
  });

  it("defaults the countdown id into the description only while pending", () => {
    const fixture = mount();
    expect(
      root(fixture).querySelector('[role="group"]')?.getAttribute("aria-describedby"),
    ).not.toContain("countdown");
  });
});
