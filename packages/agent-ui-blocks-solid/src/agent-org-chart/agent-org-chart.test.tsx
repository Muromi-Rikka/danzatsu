/* oxlint-disable typescript/no-unnecessary-type-assertion */

import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { renderWithProps } from "../test-utils";
import { AgentOrgChart, type OrgEscalation, type OrgNode } from "./agent-org-chart";

const nodes: OrgNode[] = [
  { id: "lena", kind: "person", name: "Lena Hoffmann", role: "Operations lead" },
  { id: "noah", kind: "person", name: "Noah Bennett", role: "Support lead", parent: "lena" },
  {
    id: "triage",
    kind: "agent",
    name: "Triage",
    model: "Haiku 4.5",
    status: "working",
    parent: "noah",
    task: "Sorting 38 new tickets",
    tools: [{ name: "Linear" }, { name: "Slack" }, { name: "Notion" }, { name: "Figma" }],
  },
  {
    id: "refunds",
    kind: "agent",
    name: "Refunds",
    model: "Sonnet 4.5",
    status: "idle",
    parent: "noah",
  },
];

describe("AgentOrgChart", () => {
  it("renders the chart as a tree with levels, roles, models and tool names", () => {
    const { container } = render(() => <AgentOrgChart nodes={nodes} title="Operations" />);
    flush();

    expect(screen.getByRole("tree", { name: "Operations" })).toBeInTheDocument();
    const lena = screen.getByRole("treeitem", { name: /Lena Hoffmann/ });
    expect(lena).toHaveAttribute("aria-level", "1");
    expect(lena).toHaveAttribute("aria-expanded", "true");
    expect(lena).toHaveAccessibleName(/Operations lead/);
    expect(lena).toHaveAccessibleName(/leads 1/);

    const triage = screen.getByRole("treeitem", { name: /Triage/ });
    expect(triage).toHaveAttribute("aria-level", "3");
    expect(triage).toHaveAccessibleName(/Haiku 4.5/);
    expect(triage).toHaveAccessibleName(/Working/);
    expect(triage).toHaveAccessibleName(/uses Linear, Slack, Notion, Figma/);

    expect(container.textContent).toContain("2 people");
    expect(container.textContent).toContain("1/2 working");
    expect(screen.getByText("+1")).toBeInTheDocument();
  });

  it("renders how many agents each person owns", () => {
    render(() => <AgentOrgChart nodes={nodes} />);
    flush();
    expect(screen.getByText("Owns 2 agents")).toBeInTheDocument();
    expect(screen.getByText("Leads 1 person")).toBeInTheDocument();
  });

  it("moves between cards with the arrow keys, Home and End", async () => {
    const user = userEvent.setup();
    render(() => <AgentOrgChart nodes={nodes} />);
    flush();

    const lena = screen.getByRole("treeitem", { name: /Lena Hoffmann/ });
    lena.focus();
    await user.keyboard("{ArrowDown}");
    flush();
    expect(screen.getByRole("treeitem", { name: /Noah Bennett/ })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    flush();
    expect(screen.getByRole("treeitem", { name: /Triage/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    flush();
    expect(screen.getByRole("treeitem", { name: /Refunds/ })).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    flush();
    expect(screen.getByRole("treeitem", { name: /Triage/ })).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    flush();
    expect(screen.getByRole("treeitem", { name: /Noah Bennett/ })).toHaveFocus();
    await user.keyboard("{End}");
    flush();
    expect(screen.getByRole("treeitem", { name: /Refunds/ })).toHaveFocus();
    await user.keyboard("{Home}");
    flush();
    expect(screen.getByRole("treeitem", { name: /Lena Hoffmann/ })).toHaveFocus();
  });

  it("opens the details with Enter, focuses Approve and closes with Escape", async () => {
    const user = userEvent.setup();
    render(() => (
      <AgentOrgChart
        nodes={nodes}
        escalations={[{ id: "e1", from: "triage", label: "Refund 200 tickets?" }]}
        onApprove={() => {}}
      />
    ));
    flush();

    const noah = screen.getByRole("treeitem", { name: /Noah Bennett/ });
    noah.focus();
    await user.keyboard("{Enter}");
    flush();
    expect(screen.getByRole("dialog", { name: "Noah Bennett – details" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Approve" })).toHaveFocus());

    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(noah).toHaveFocus();
  });

  it("closes the details on a second Enter", async () => {
    const user = userEvent.setup();
    render(() => <AgentOrgChart nodes={nodes} />);
    flush();

    const triage = screen.getByRole("treeitem", { name: /Triage/ });
    triage.focus();
    await user.keyboard("{Enter}");
    flush();
    expect(screen.getByRole("dialog", { name: "Triage – details" })).toBeInTheDocument();
    await user.keyboard("{Enter}");
    flush();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("answers an escalation once, from the owner's card", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const onReply = vi.fn();
    render(() => (
      <AgentOrgChart
        nodes={nodes}
        escalations={[{ id: "e1", from: "triage", label: "Refund 200 tickets?" }]}
        onApprove={onApprove}
        onReply={onReply}
      />
    ));
    flush();

    expect(screen.getByText("Triage asks")).toBeInTheDocument();
    const noah = screen.getByRole("treeitem", { name: /Noah Bennett/ });
    expect(noah).toHaveAttribute("data-ask");
    expect(noah).toHaveAccessibleName(/1 request waiting/);
    const triage = screen.getByRole("treeitem", { name: /Triage/ });
    expect(triage).not.toHaveAttribute("data-ask");

    await user.click(screen.getByRole("treeitem", { name: /Noah Bennett/ }));
    flush();
    expect(screen.getByText("Refund 200 tickets?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Approve" }));
    flush();
    expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ id: "e1" }));
    await user.click(screen.getByRole("button", { name: "Reply" }));
    flush();
    expect(onReply).toHaveBeenCalledWith(expect.objectContaining({ id: "e1" }));
  });

  it("shows owner, current task and the pending ask in the details", async () => {
    const user = userEvent.setup();
    render(() => (
      <AgentOrgChart
        nodes={nodes}
        escalations={[{ id: "e1", from: "triage", label: "Refund 200 tickets?" }]}
      />
    ));
    flush();

    await user.click(screen.getByRole("treeitem", { name: /Triage/ }));
    flush();
    const dialog = screen.getByRole("dialog", { name: "Triage – details" });
    expect(dialog.textContent).toContain("Owner");
    expect(dialog.textContent).toContain("Noah Bennett");
    expect(dialog.textContent).toContain("Sorting 38 new tickets");
    expect(dialog.textContent).toContain("Noah Bennett – Refund 200 tickets?");
    expect(dialog.textContent).toContain("Uses");
  });

  it("announces a new escalation in the live region", async () => {
    const { rerender } = renderWithProps(
      (sample) => <AgentOrgChart nodes={nodes} escalations={sample().escalations} />,
      {} as { escalations?: OrgEscalation[] },
    );
    flush();
    expect(screen.getByRole("status")).toHaveTextContent("");

    rerender({ escalations: [{ id: "e2", from: "triage", label: "Ship the refund?" }] });
    flush();
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Triage asks Noah Bennett: Ship the refund?",
      ),
    );
  });

  it("turns an agent with a pending request to waiting", () => {
    const { container } = render(() => (
      <AgentOrgChart
        nodes={nodes}
        escalations={[{ id: "e1", from: "refunds", label: "Refund this order?" }]}
      />
    ));
    flush();
    const refunds = screen.getByRole("treeitem", { name: /Refunds/ });
    expect(refunds).toHaveAccessibleName(/Waiting/);
    expect(container.querySelector(".ui-aocc__status[data-status='waiting']")).toBeTruthy();
    expect(container.querySelector(".ui-aocc__badge")?.textContent).toBe("1 waiting");
    expect(container.textContent).toContain("1/2 working");
  });

  it("removes a resolved request without halting the reactive system", async () => {
    const user = userEvent.setup();
    const { rerender } = renderWithProps(
      (sample) => <AgentOrgChart nodes={nodes} escalations={sample().escalations} />,
      { escalations: [{ id: "e1", from: "triage", label: "Refund 200 tickets?" }] } as {
        escalations?: OrgEscalation[];
      },
    );
    flush();
    const noah = screen.getByRole("treeitem", { name: /Noah Bennett/ });
    expect(noah).toHaveAttribute("data-ask");

    rerender({ escalations: [] });
    flush();
    expect(screen.getByRole("treeitem", { name: /Noah Bennett/ })).not.toHaveAttribute("data-ask");

    // A halted reactive system would reject the next update, so this click is the proof.
    await user.click(screen.getByRole("treeitem", { name: /Triage/ }));
    flush();
    expect(screen.getByRole("dialog", { name: "Triage – details" })).toBeInTheDocument();
  });

  it("shows waiting requests with a badge and an empty chart without nodes", () => {
    const { container } = render(() => (
      <AgentOrgChart
        nodes={[
          { id: "refunds", kind: "agent", name: "Refunds", model: "Sonnet 4.5", status: "waiting" },
        ]}
      />
    ));
    flush();
    expect(container.querySelector(".ui-aocc__badge")?.textContent).toBe("1 waiting");
    expect(container.textContent).toContain("0/1 working");

    const empty = render(() => <AgentOrgChart nodes={[]} />);
    flush();
    expect(empty.container.textContent).toContain("No one here yet");
  });
});
