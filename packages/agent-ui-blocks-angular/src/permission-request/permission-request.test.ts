import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  PermissionRequest,
  type PermissionDecision,
  type PermissionPreview,
} from "./permission-request";

const PREVIEW: PermissionPreview[] = [
  { id: "a", label: "src/checkout/cart.ts", meta: "+12 −4" },
  { id: "b", label: "tests/checkout.spec.ts", meta: "+31 −2" },
  { id: "c", label: "Deploys to production after the merge" },
  { id: "d", label: "Notifies #launch" },
];

const NOW = 1_700_000_000_000;

function create(inputs: Record<string, unknown> = {}): ComponentFixture<PermissionRequest> {
  const fixture = TestBed.createComponent(PermissionRequest);
  fixture.componentRef.setInput("agent", { name: "Coder", model: "GPT-6 Sol" });
  fixture.componentRef.setInput("action", "push to main");
  fixture.componentRef.setInput("target", "acme/web");
  fixture.componentRef.setInput("risk", "risky");
  fixture.componentRef.setInput(
    "reason",
    "The fix for the flaky checkout test passed review and all 214 checks.",
  );
  fixture.componentRef.setInput("preview", PREVIEW);
  fixture.componentRef.setInput("previewLimit", 3);
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function button(root: HTMLElement, text: string): HTMLElement | undefined {
  return [...root.querySelectorAll("button")].find((item) =>
    (item.textContent ?? "").trim().includes(text),
  );
}

describe("PermissionRequest", () => {
  it("asks as a dialog with the reason, preview and three scopes", () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const card = root.querySelector(".ui-prc__card")!;

    expect(card).toHaveAttribute("role", "dialog");
    expect(card.textContent).toMatch(/Coder\s+wants to\s+push to main/);
    expect(root.querySelector(".ui-prc__preview")).toBeTruthy();
    expect(root.textContent).toContain(
      "The fix for the flaky checkout test passed review and all 214 checks.",
    );
    expect(root.textContent).toContain("Risky");
    expect(root.querySelector('[data-scope="once"]')).toHaveAttribute("aria-checked", "true");
    expect(button(root, "Allow once")).toBeTruthy();
    expect(root.querySelector(".ui-prc__count")?.textContent).toContain("4");
    expect(root.querySelectorAll(".ui-prc__item")).toHaveLength(3);
    expect(root.querySelector(".ui-prc")).toHaveAttribute("data-state", "pending");
  });

  it("staggers the preview rows", () => {
    const fixture = create({ previewLimit: 2 });
    const root = fixture.nativeElement as HTMLElement;
    const rows = [...root.querySelectorAll<HTMLElement>(".ui-prc__item")];
    expect(rows.map((row) => row.style.animationDelay)).toEqual(["0ms", "40ms"]);
  });

  it("expands the rest of the preview and collapses it again", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    await user.click(button(root, "1 more")!);
    fixture.detectChanges();

    expect(root.querySelector(".ui-prc__preview")).toHaveAttribute("data-open");
    expect(root.textContent).toContain("Notifies #launch");

    await user.click(button(root, "Show less")!);
    fixture.detectChanges();

    expect(root.querySelector(".ui-prc__preview")).not.toHaveAttribute("data-open");
    expect(root.textContent).not.toContain("Notifies #launch");
  });

  it("allows once with Enter while the focus is on a scope", async () => {
    const user = userEvent.setup();
    const fixture = create({ now: NOW });
    const root = fixture.nativeElement as HTMLElement;
    const decisions: (PermissionDecision | null)[] = [];
    fixture.componentInstance.onDecisionChange.subscribe((next) => decisions.push(next));

    await user.click(root.querySelector('[data-scope="once"]')!);
    await user.keyboard("{Enter}");
    fixture.detectChanges();

    expect(decisions).toEqual([{ allow: true, scope: "once", at: NOW }]);
    expect(root.querySelector('[role="status"]')?.textContent).toContain("Allowed once");
    expect(button(root, "Change")).toBeTruthy();
  });

  it("grants for an hour with an until stamp and counts down", async () => {
    const user = userEvent.setup();
    const fixture = create({ now: NOW, duration: 60 });
    const root = fixture.nativeElement as HTMLElement;
    const decisions: (PermissionDecision | null)[] = [];
    fixture.componentInstance.onDecisionChange.subscribe((next) => decisions.push(next));

    await user.click(root.querySelector('[data-scope="timed"]')!);
    await user.click(button(root, "Allow for 1 hour")!);
    fixture.detectChanges();

    expect(decisions).toEqual([{ allow: true, scope: "timed", at: NOW, until: NOW + 3_600_000 }]);
    expect(root.querySelector('[role="status"]')?.textContent).toContain("Allowed for 1 hour");
    expect(root.textContent).toMatch(/1 h left · until/);
    expect(root.querySelector<HTMLElement>(".ui-prc__drain > span")?.style.transform).toBe(
      "scaleX(1)",
    );
  });

  it("names the button after the chosen scope", async () => {
    const user = userEvent.setup();
    const fixture = create({ now: NOW, duration: 90 });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-scope="timed"]')?.textContent).toContain("90 min");
    await user.click(root.querySelector('[data-scope="timed"]')!);
    fixture.detectChanges();
    expect(button(root, "Allow for 90 min")).toBeTruthy();
  });

  it("denies with Escape from inside the card", async () => {
    const user = userEvent.setup();
    const fixture = create({ now: NOW });
    const root = fixture.nativeElement as HTMLElement;
    const decisions: (PermissionDecision | null)[] = [];
    fixture.componentInstance.onDecisionChange.subscribe((next) => decisions.push(next));

    await user.click(root.querySelector('[data-scope="always"]')!);
    await user.keyboard("{Escape}");
    fixture.detectChanges();

    expect(decisions).toEqual([{ allow: false, scope: "always", at: NOW }]);
    expect(root.querySelector('[role="status"]')?.textContent).toContain("Denied");
  });

  it("picks how long with the arrow keys and keeps one tab stop", async () => {
    const user = userEvent.setup();
    const fixture = create({ now: NOW });
    const root = fixture.nativeElement as HTMLElement;

    const once = root.querySelector<HTMLElement>('[data-scope="once"]')!;
    await user.click(once);
    await user.keyboard("{ArrowRight}");

    const hour = root.querySelector<HTMLElement>('[data-scope="timed"]')!;
    expect(hour).toHaveAttribute("aria-checked", "true");
    expect(hour).toHaveAttribute("tabindex", "0");
    expect(hour).toHaveFocus();
    expect(once).toHaveAttribute("tabindex", "-1");

    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(root.querySelector('[data-scope="always"]')).toHaveAttribute("aria-checked", "true");
  });

  it("never offers always for a destructive action and explains why", () => {
    const fixture = create({ risk: "destructive" });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector(".ui-prc")).toHaveAttribute("data-risk", "destructive");
    expect(root.querySelector('[data-scope="always"]')).toBeNull();
    expect(root.textContent).toMatch(/can.t be allowed for always/);
    expect(root.querySelector(".ui-prc__risk")?.textContent).toContain("Destructive");
  });

  it("hides the switch when only one scope is offered", () => {
    const fixture = create({ scopes: ["once"] });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector(".ui-prc__scopes")).toBeNull();
    expect(button(root, "Allow once")).toBeTruthy();
  });

  it("revokes a controlled decision and returns to the question", async () => {
    const user = userEvent.setup();
    const fixture = create({
      decision: { allow: true, scope: "once", at: NOW },
      now: NOW,
    });
    const root = fixture.nativeElement as HTMLElement;
    const decisions: (PermissionDecision | null)[] = [];
    fixture.componentInstance.onDecisionChange.subscribe((next) => decisions.push(next));

    await user.click(button(root, "Change")!);
    expect(decisions).toEqual([null]);

    fixture.componentRef.setInput("decision", null);
    fixture.detectChanges();
    expect(root.querySelector(".ui-prc__card")).toHaveAttribute("role", "dialog");
  });

  it("marks an elapsed timed grant as expired", () => {
    const fixture = create({
      decision: { allow: true, scope: "timed", at: NOW - 3_600_000, until: NOW },
      now: NOW,
    });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector(".ui-prc__result")).toHaveAttribute("data-kind", "expired");
    expect(root.querySelector(".ui-prc")).toHaveAttribute("data-state", "expired");
    expect(root.querySelector('[role="status"]')?.textContent).toContain("Access expired");
    expect(root.textContent).toContain("Coder will ask again");
    expect(button(root, "Ask again")).toBeTruthy();
  });

  it("ticks the time left without a fixed clock and expires when it runs out", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    try {
      const fixture = create({
        decision: { allow: true, scope: "timed", at: NOW, until: NOW + 3_600_000 },
      });
      const root = fixture.nativeElement as HTMLElement;

      expect(root.textContent).toMatch(/1 h left · until/);

      vi.advanceTimersByTime(120_000);
      fixture.detectChanges();
      expect(root.textContent).toMatch(/58 min left · until/);

      vi.advanceTimersByTime(3_600_000);
      fixture.detectChanges();
      expect(root.querySelector('[role="status"]')?.textContent).toContain("Access expired");
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back to initials and a logo mark for the avatar", () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const avatar = () => root.querySelector<HTMLElement>(".ui-prc__avatar")!;

    expect(avatar().textContent).toContain("C");
    expect(avatar()).not.toHaveAttribute("data-logo");

    fixture.componentRef.setInput("agent", {
      name: "Coder",
      avatar: "https://example.com/coder.png",
    });
    fixture.detectChanges();
    expect(avatar()).toHaveAttribute("data-logo");
    expect(avatar().querySelector("img")).toBeTruthy();
  });
});
