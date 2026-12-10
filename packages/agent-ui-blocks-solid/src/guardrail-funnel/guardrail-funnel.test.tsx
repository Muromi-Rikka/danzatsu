import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { renderWithProps } from "../test-utils";
import { GuardrailFunnel, type GuardrailStage } from ".";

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

const options = () => screen.getAllByRole("option");

describe("GuardrailFunnel", () => {
  it("lists every stage with how much got through and the share still in", () => {
    render(() => <GuardrailFunnel stages={stages} />);
    const list = options();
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
    render(() => <GuardrailFunnel stages={stages} />);
    expect(screen.getByRole("option", { name: /Input check/ }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(screen.getByRole("region", { name: "Caught at Input check" })).toBeDefined();
    expect(screen.getByText("No examples kept for this range")).toBeDefined();
  });

  it("shows what a stage caught as a live region", () => {
    render(() => <GuardrailFunnel stages={stages} defaultStage="tool" onAction={() => {}} />);
    const panel = screen.getByRole("region", { name: "Caught at Tool call allowed" });
    expect(panel.getAttribute("aria-live")).toBe("polite");
    expect(panel.textContent).toContain("Over the €500 limit");
    expect(panel.textContent).toContain("40s ago");
    expect(screen.getByRole("button", { name: "Allow once" })).toBeDefined();
  });

  it("masks a redacted value instead of showing it", () => {
    render(() => (
      <GuardrailFunnel
        stages={[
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
        ]}
      />
    ));
    expect(screen.queryByText(/4242 4242 4242 4242/)).toBeNull();
    expect(screen.getByText("•••• 4242").getAttribute("data-masked")).toBe("");
  });

  it("marks a card done once the resolved label comes back", async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    const view = renderWithProps((props) => <GuardrailFunnel {...props()} />, {
      stages,
      defaultStage: "tool",
      onAction,
    });
    await user.click(screen.getByRole("button", { name: "Allow once" }));
    flush();
    expect(onAction).toHaveBeenCalledWith("tool", "ex");
    expect(screen.getByRole("button", { name: "Allow once" })).toBeDefined();
    view.rerender({
      stages: stages.map((stage) =>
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
      defaultStage: "tool",
      onAction,
    });
    expect(screen.queryByRole("button", { name: "Allow once" })).toBeNull();
    expect(screen.getByText("Allowed by you", { selector: ".ui-gdfc__done span" })).toBeDefined();
  });

  it("picks a stage by click and keeps it", async () => {
    const onStageChange = vi.fn();
    const user = userEvent.setup();
    render(() => <GuardrailFunnel stages={stages} onStageChange={onStageChange} />);
    await user.click(screen.getByRole("option", { name: /Delivered/ }));
    flush();
    expect(onStageChange).toHaveBeenCalledWith("delivered");
    expect(screen.getByRole("region", { name: "Caught at Delivered" })).toBeDefined();
  });

  it("walks the stages with the arrow keys and picks with Enter", async () => {
    const onStageChange = vi.fn();
    const user = userEvent.setup();
    render(() => <GuardrailFunnel stages={stages} onStageChange={onStageChange} />);
    const list = screen.getByRole("listbox", { name: "Guardrail stages" });
    screen.getByRole("option", { name: /Input check/ }).focus();
    flush();

    await user.keyboard("{ArrowDown}");
    flush();
    expect(screen.getByRole("region", { name: "Caught at PII redacted" })).toBeDefined();

    await user.keyboard("{End}");
    flush();
    expect(screen.getByRole("region", { name: "Caught at Delivered" })).toBeDefined();

    await user.keyboard("{Home}");
    flush();
    expect(screen.getByRole("region", { name: "Caught at Requests" })).toBeDefined();

    await user.keyboard("{ArrowDown}{Enter}");
    flush();
    expect(onStageChange).toHaveBeenCalledWith("input");
    expect(list.getAttribute("aria-orientation")).toBe("vertical");
  });

  it("goes back to the picked stage on Escape", async () => {
    const user = userEvent.setup();
    render(() => <GuardrailFunnel stages={stages} defaultStage="tool" />);
    screen.getByRole("option", { name: /Tool call allowed/ }).focus();
    flush();
    await user.keyboard("{ArrowUp}");
    flush();
    expect(screen.getByRole("region", { name: "Caught at PII redacted" })).toBeDefined();
    await user.keyboard("{Escape}");
    flush();
    expect(screen.getByRole("region", { name: "Caught at Tool call allowed" })).toBeDefined();
  });

  it("switches the time range with the arrow keys", async () => {
    const onRangeChange = vi.fn();
    const user = userEvent.setup();
    render(() => (
      <GuardrailFunnel
        stages={stages}
        ranges={["1h", "24h", "7d"]}
        range="24h"
        onRangeChange={onRangeChange}
      />
    ));
    const group = screen.getByRole("radiogroup", { name: "Time range" });
    expect(screen.getByRole("radio", { name: "24h" }).getAttribute("aria-checked")).toBe("true");
    screen.getByRole("radio", { name: "24h" }).focus();
    flush();
    await user.keyboard("{ArrowRight}");
    flush();
    expect(onRangeChange).toHaveBeenLastCalledWith("7d");
    await user.keyboard("{Home}");
    flush();
    expect(onRangeChange).toHaveBeenLastCalledWith("1h");
    expect(group).toBeDefined();
  });

  it("hides the funnel from assistive tech", () => {
    const { container } = render(() => <GuardrailFunnel stages={stages} />);
    const funnel = container.querySelector(".ui-gdfc__funnel");
    expect(funnel?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelectorAll(".ui-gdfc__core")).toHaveLength(5);
    expect(container.querySelector(".ui-gdfc__band")).not.toBeNull();
  });

  it("labels the panel with the stage it shows and keeps three card slots", () => {
    const { container } = render(() => <GuardrailFunnel stages={stages} defaultStage="tool" />);
    const examples = container.querySelector(".ui-gdfc__examples");
    expect(examples?.getAttribute("style")).toContain("156px");
    expect(container.querySelector(".ui-gdfc__panel-hint")?.textContent).toBe("Allowlist");
  });

  it("keeps the stage rows and funnel bands when the counts refresh", () => {
    const { container, rerender } = renderWithProps((p) => <GuardrailFunnel {...p()} />, {
      stages,
      defaultStage: "tool",
    });
    flush();
    const row = container.querySelectorAll(".ui-gdfc__row")[0];
    const group = container.querySelectorAll(".ui-gdfc__stage")[0];
    rerender({
      stages: stages.map((stage) => ({ ...stage, passed: stage.passed + 3 })),
      defaultStage: "tool",
    });
    flush();
    expect(container.querySelectorAll(".ui-gdfc__row")[0]).toBe(row);
    expect(container.querySelectorAll(".ui-gdfc__stage")[0]).toBe(group);
  });

  it("clips the sheen to the bar it runs across", () => {
    const { container } = render(() => <GuardrailFunnel stages={stages} />);
    const groups = [...container.querySelectorAll(".ui-gdfc__stage g")];
    expect(groups).toHaveLength(5);
    for (const group of groups) {
      const clip = group.getAttribute("clip-path");
      expect(clip).toMatch(/^url\(#[^)]+-c\d+\)$/);
      const id = clip?.slice(5, -1);
      expect(container.querySelector(`clipPath#${id}`)).not.toBeNull();
      expect(group.querySelector(".ui-gdfc__sheen")).not.toBeNull();
    }
  });
});
