import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { AgentFindings, type Finding, type FindingAgent } from "./agent-findings";
import { renderWithProps } from "../test-utils";

const NOW = Date.UTC(2026, 4, 12, 12);

const AGENTS: FindingAgent[] = [
  { id: "sec", name: "Security agent", step: "Reading auth.ts", done: 3, total: 8 },
  { id: "tests", name: "Test agent", step: "Running suite", done: 8, total: 8 },
];

const FINDINGS: Finding[] = [
  {
    id: "f1",
    agentId: "sec",
    title: "Token refresh has no lock",
    severity: "critical",
    location: "src/lib/auth.ts",
    at: NOW - 120_000,
  },
  {
    id: "f2",
    agentId: "tests",
    title: "Retry test flakes on slow CI",
    severity: "warning",
    location: "tests/auth.test.ts",
    at: NOW - 60_000,
  },
  {
    id: "f3",
    agentId: "sec",
    title: "Add a test for expiring sessions",
    severity: "note",
    at: NOW - 10_000,
  },
];

describe("AgentFindings", () => {
  it("lists agents with their progress and status", () => {
    render(() => <AgentFindings agents={AGENTS} findings={FINDINGS} now={NOW} />);

    expect(screen.getByRole("group", { name: "Verification" })).toBeInTheDocument();
    expect(document.querySelector(".ui-afc__progress")?.textContent).toBe("11 of 16 checks");
    expect(screen.getByText("3/8")).toBeInTheDocument();
    expect(screen.getByText("Reading auth.ts")).toBeInTheDocument();

    const running = screen.getByRole("button", { name: /Reading auth\.ts/ });
    expect(running).toHaveAttribute("data-status", "running");
    expect(screen.getByRole("button", { name: /All checks done/ })).toHaveAttribute(
      "data-status",
      "done",
    );
  });

  it("counts criticals and warnings in the bar and per agent", () => {
    render(() => <AgentFindings agents={AGENTS} findings={FINDINGS} now={NOW} />);

    expect(screen.getByLabelText("1 critical, 1 warning")).toBeInTheDocument();
    expect(screen.getByLabelText("1 critical, 0 warnings")).toBeInTheDocument();
    const zero = screen
      .getByRole("button", { name: /All checks done/ })
      .querySelector("[data-zero]");
    expect(zero).not.toBeNull();
  });

  it("shows the newest findings first with a severity word for screen readers", () => {
    render(() => <AgentFindings agents={AGENTS} findings={FINDINGS} now={NOW} />);

    const items = screen.getAllByRole("button", { name: /^(Critical|Warning|Note):/ });
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveAccessibleName(/^Note: ?Add a test for expiring sessions/);
    expect(items[1]).toHaveAccessibleName(/^Warning: ?Retry test flakes/);
    expect(items[2]).toHaveAccessibleName(/^Critical: ?Token refresh has no lock/);
    expect(items[2]).toHaveAccessibleName(/2m/);
  });

  it("filters to one agent, dims the rest and clears from the chip", async () => {
    const user = userEvent.setup();
    render(() => <AgentFindings agents={AGENTS} findings={FINDINGS} now={NOW} />);

    const toggle = screen.getByRole("button", { name: /Reading auth\.ts/ });
    await user.click(toggle);
    flush();

    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle.className).toContain("ui-afc__agent");
    expect(screen.getByRole("button", { name: /All checks done/ })).toHaveAttribute("data-dim", "");
    expect(screen.queryByText("Retry test flakes on slow CI")).not.toBeInTheDocument();
    expect(screen.getByText("Token refresh has no lock")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Show all agents (now only Security agent)" }),
    );
    flush();
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Retry test flakes on slow CI")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /now only Security agent/ }),
    ).not.toBeInTheDocument();
  });

  it("toggles an agent with Enter and with Space, and opens a finding with Enter", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(() => <AgentFindings agents={AGENTS} findings={FINDINGS} now={NOW} onOpen={onOpen} />);

    await user.tab();
    const first = screen.getByRole("button", { name: /Reading auth\.ts/ });
    expect(first).toHaveFocus();
    await user.keyboard("{Enter}");
    flush();
    expect(first).toHaveAttribute("aria-pressed", "true");
    await user.keyboard(" ");
    flush();
    expect(first).toHaveAttribute("aria-pressed", "false");

    const finding = screen.getByRole("button", { name: /^Critical:/ });
    finding.focus();
    await user.keyboard("{Enter}");
    flush();
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "f1" }));

    await user.keyboard(" ");
    flush();
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it("opens a finding by click", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(() => <AgentFindings agents={AGENTS} findings={FINDINGS} now={NOW} onOpen={onOpen} />);

    await user.click(screen.getByRole("button", { name: /^Critical:/ }));
    flush();
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "f1" }));
  });

  it("keeps one visible row plus the next one on its way out", () => {
    const { container, rerender } = renderWithProps((p) => <AgentFindings {...p()} />, {
      agents: AGENTS,
      findings: FINDINGS.slice(0, 2),
      now: NOW,
      rows: 1,
    });

    expect(screen.getAllByRole("button", { name: /^(Critical|Warning|Note):/ })).toHaveLength(1);
    expect(container.querySelectorAll(".ui-afc__finding")).toHaveLength(2);
    const feed = container.querySelector<HTMLElement>(".ui-afc__feed")!;
    expect(feed.style.getPropertyValue("--ui-afc-shown")).toBe("1");
    expect(container.querySelector(".ui-afc__slot[data-out]")).not.toBeNull();

    rerender({ agents: AGENTS, findings: FINDINGS, now: NOW, rows: 1 });
    expect(screen.getAllByRole("button", { name: /^(Critical|Warning|Note):/ })).toHaveLength(1);
    expect(container.querySelectorAll(".ui-afc__finding")).toHaveLength(2);
    expect(container.querySelector(".ui-afc__slot[data-out]")).not.toBeNull();
  });

  it("stacks slots by their row and pins the measured column widths", () => {
    const { container } = render(() => (
      <AgentFindings agents={AGENTS} findings={FINDINGS} now={NOW} />
    ));

    const slots = container.querySelectorAll<HTMLElement>(".ui-afc__slot");
    expect(slots[1]?.style.transform).toBe("translateY(40px)");
    const root = container.querySelector<HTMLElement>(".ui-afc")!;
    expect(root.style.getPropertyValue("--ui-afc-rows")).toBe("4");
    expect(root.style.getPropertyValue("--ui-afc-count-w")).toBe("3ch");
    expect(root.style.getPropertyValue("--ui-afc-found-w")).toBe("calc(38px + 2ch)");
  });

  it("says when nothing was found, and when a filter has nothing", async () => {
    const user = userEvent.setup();
    const { container, rerender } = renderWithProps((p) => <AgentFindings {...p()} />, {
      agents: AGENTS,
      findings: [] as Finding[],
      now: NOW,
    });

    expect(screen.getByText("Nothing found yet")).toBeInTheDocument();
    expect(container.querySelector(".ui-afc__empty")).not.toBeNull();
    expect(screen.getAllByLabelText("0 critical, 0 warnings")).toHaveLength(3);

    rerender({ agents: AGENTS, findings: FINDINGS.slice(1, 2), now: NOW });
    await user.click(screen.getByRole("button", { name: /Reading auth\.ts/ }));
    flush();
    expect(container.querySelector(".ui-afc__none")).toBeNull();
    expect(screen.getByText("Nothing found yet")).toBeInTheDocument();
  });
});
