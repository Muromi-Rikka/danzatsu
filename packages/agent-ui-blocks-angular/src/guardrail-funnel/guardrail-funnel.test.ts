import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuardrailFunnel, type GuardrailStage } from "./guardrail-funnel";

const stages: GuardrailStage[] = [
  { id: "requests", label: "Requests", passed: 18240 },
  { id: "input", label: "Input check", hint: "Prompt injection", passed: 16636, blocked: 1604 },
  { id: "pii", label: "PII redacted", passed: 16636, changed: 2931 },
  {
    id: "tool",
    label: "Tool call allowed",
    hint: "Allowlist",
    passed: 15724,
    blocked: 912,
    verb: "denied",
    examples: [
      {
        id: "ex",
        text: "refunds.create(amount: 1240_00)",
        match: "amount: 1240_00",
        rule: "Over the €500 limit",
        at: "40s ago",
        code: true,
        action: "Allow once",
      },
    ],
  },
  { id: "delivered", label: "Delivered", passed: 15236 },
];

const live: ComponentFixture<GuardrailFunnel>[] = [];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<GuardrailFunnel> {
  const fixture = TestBed.createComponent(GuardrailFunnel);
  fixture.componentRef.setInput("stages", stages);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  live.push(fixture);
  return fixture;
}

function host(fixture: ComponentFixture<GuardrailFunnel>): HTMLElement {
  return fixture.nativeElement;
}

function options(fixture: ComponentFixture<GuardrailFunnel>): HTMLElement[] {
  return Array.from(host(fixture).querySelectorAll<HTMLElement>('[role="option"]'));
}

function option(fixture: ComponentFixture<GuardrailFunnel>, label: string): HTMLElement {
  const found = options(fixture).find((entry) => entry.getAttribute("aria-label")?.includes(label));
  if (!found) throw new Error(`option ${label} is missing`);
  return found;
}

function region(fixture: ComponentFixture<GuardrailFunnel>): HTMLElement | null {
  return host(fixture).querySelector<HTMLElement>('[role="region"]');
}

function button(fixture: ComponentFixture<GuardrailFunnel>, text: string): HTMLButtonElement {
  const found = Array.from(host(fixture).querySelectorAll<HTMLButtonElement>("button")).find(
    (element) => element.textContent?.includes(text),
  );
  if (!found) throw new Error(`button ${text} is missing`);
  return found;
}

afterEach(() => {
  while (live.length) {
    const fixture = live.pop();
    fixture?.destroy();
  }
  document.body.replaceChildren();
});

describe("GuardrailFunnel", () => {
  it("lists every stage with how much got through and the share still in", () => {
    const fixture = mount();
    const list = options(fixture);
    expect(list).toHaveLength(5);
    expect(list[0]!.getAttribute("aria-label")).toBe(
      "Requests: 18,240 through, 100% of all requests",
    );
    expect(list[1]!.getAttribute("aria-label")).toBe(
      "Input check, Prompt injection: 16,636 through, 1,604 blocked (8.8%), 91.2% of all requests",
    );
    expect(list[3]!.textContent).toContain("Tool call allowed");
    expect(list[3]!.textContent).toContain("912 denied");
    expect(list[3]!.textContent).toContain("15,724");
  });

  it("opens the first stage that caught something", () => {
    const fixture = mount();
    expect(option(fixture, "Input check").getAttribute("aria-selected")).toBe("true");
    expect(region(fixture)?.getAttribute("aria-label")).toBe("Caught at Input check");
    expect(host(fixture).textContent).toContain("No examples kept for this range");
  });

  it("shows what a stage caught as a live region", () => {
    const fixture = mount({ defaultStage: "tool" });
    fixture.componentInstance.onAction.subscribe(vi.fn());
    const panel = region(fixture)!;
    expect(panel.getAttribute("aria-label")).toBe("Caught at Tool call allowed");
    expect(panel.getAttribute("aria-live")).toBe("polite");
    expect(panel.textContent).toContain("Over the €500 limit");
    expect(panel.textContent).toContain("40s ago");
    expect(button(fixture, "Allow once")).toBeDefined();
  });

  it("masks a redacted value instead of showing it", () => {
    const fixture = mount({
      stages: [
        {
          id: "pii",
          label: "PII redacted",
          passed: 100,
          changed: 3,
          examples: [
            {
              id: "card",
              text: "card 4242 4242 4242 4242",
              match: "4242 4242 4242 4242",
              replace: "•••• 4242",
              code: true,
            },
          ],
        },
      ],
    });
    expect(host(fixture).textContent).not.toContain("4242 4242 4242 4242");
    expect(host(fixture).querySelector(".ui-gdfc__hit")?.textContent).toBe("•••• 4242");
    expect(host(fixture).querySelector(".ui-gdfc__hit")).toHaveAttribute("data-masked");
  });

  it("marks a card done once the resolved label comes back", async () => {
    const onAction = vi.fn();
    const fixture = mount({ defaultStage: "tool" });
    fixture.componentInstance.onAction.subscribe(onAction);
    const user = userEvent.setup();
    await user.click(button(fixture, "Allow once"));
    expect(onAction).toHaveBeenCalledWith(["tool", "ex"]);
    expect(button(fixture, "Allow once")).toBeDefined();
    fixture.componentRef.setInput(
      "stages",
      stages.map((stage) =>
        stage.id === "tool"
          ? {
              id: stage.id,
              label: stage.label,
              passed: stage.passed,
              blocked: stage.blocked,
              verb: stage.verb,
              examples: [{ id: "ex", text: "refunds.create()", resolved: "Allowed by you" }],
            }
          : stage,
      ),
    );
    fixture.detectChanges();
    expect(host(fixture).textContent).not.toContain("Allow once");
    expect(host(fixture).querySelector(".ui-gdfc__done span")?.textContent).toBe("Allowed by you");
  });

  it("picks a stage by click and keeps it", async () => {
    const onStageChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onStageChange.subscribe(onStageChange);
    const user = userEvent.setup();
    await user.click(option(fixture, "Delivered"));
    fixture.detectChanges();
    expect(onStageChange).toHaveBeenCalledWith("delivered");
    expect(region(fixture)?.getAttribute("aria-label")).toBe("Caught at Delivered");
  });

  it("walks the stages with the arrow keys and picks with Enter", async () => {
    const onStageChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onStageChange.subscribe(onStageChange);
    const user = userEvent.setup();
    const list = host(fixture).querySelector('[role="listbox"]')!;
    expect(list.getAttribute("aria-label")).toBe("Guardrail stages");
    option(fixture, "Input check").focus();

    await user.keyboard("{ArrowDown}");
    expect(region(fixture)?.getAttribute("aria-label")).toBe("Caught at PII redacted");

    await user.keyboard("{End}");
    expect(region(fixture)?.getAttribute("aria-label")).toBe("Caught at Delivered");

    await user.keyboard("{Home}");
    expect(region(fixture)?.getAttribute("aria-label")).toBe("Caught at Requests");

    await user.keyboard("{ArrowDown}{Enter}");
    expect(onStageChange).toHaveBeenCalledWith("input");
    expect(list.getAttribute("aria-orientation")).toBe("vertical");
  });

  it("goes back to the picked stage on Escape", async () => {
    const fixture = mount({ defaultStage: "tool" });
    const user = userEvent.setup();
    option(fixture, "Tool call allowed").focus();
    await user.keyboard("{ArrowUp}");
    expect(region(fixture)?.getAttribute("aria-label")).toBe("Caught at PII redacted");
    await user.keyboard("{Escape}");
    expect(region(fixture)?.getAttribute("aria-label")).toBe("Caught at Tool call allowed");
  });

  it("switches the time range with the arrow keys", async () => {
    const onRangeChange = vi.fn();
    const fixture = mount({
      ranges: ["1h", "24h", "7d"],
      range: "24h",
    });
    fixture.componentInstance.onRangeChange.subscribe(onRangeChange);
    const user = userEvent.setup();
    const group = host(fixture).querySelector('[role="radiogroup"][aria-label="Time range"]')!;
    expect(group).toBeDefined();
    const active = button(fixture, "24h");
    expect(active.getAttribute("aria-checked")).toBe("true");
    active.focus();
    await user.keyboard("{ArrowRight}");
    expect(onRangeChange).toHaveBeenLastCalledWith("7d");
    await user.keyboard("{Home}");
    expect(onRangeChange).toHaveBeenLastCalledWith("1h");
  });

  it("hides the funnel from assistive tech", () => {
    const fixture = mount();
    expect(host(fixture).querySelector(".ui-gdfc__funnel")).toHaveAttribute("aria-hidden");
    expect(host(fixture).querySelectorAll(".ui-gdfc__core")).toHaveLength(5);
    expect(host(fixture).querySelector(".ui-gdfc__band")).not.toBeNull();
  });

  it("labels the panel with the stage it shows and keeps three card slots", () => {
    const fixture = mount({ defaultStage: "tool" });
    expect(host(fixture).querySelector(".ui-gdfc__examples")?.getAttribute("style")).toContain(
      "156px",
    );
    expect(host(fixture).querySelector(".ui-gdfc__panel-hint")?.textContent).toBe("Allowlist");
  });

  it("clips the sheen to the bar it runs across", () => {
    const fixture = mount();
    const groups = [...host(fixture).querySelectorAll(".ui-gdfc__stage g")];
    expect(groups).toHaveLength(5);
    for (const group of groups) {
      const clip = group.getAttribute("clip-path");
      expect(clip).toMatch(/^url\(#[^)]+-c\d+\)$/);
      const id = clip?.slice(5, -1);
      expect(host(fixture).querySelector(`clipPath#${id}`)).not.toBeNull();
      expect(group.querySelector(".ui-gdfc__sheen")).not.toBeNull();
    }
  });
});
