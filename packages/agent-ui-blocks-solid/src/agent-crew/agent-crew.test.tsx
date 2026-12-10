/* oxlint-disable typescript/no-unnecessary-type-assertion */

import { flush } from "solid-js";
import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentCrew, type TeamAgent, type TeamProject } from "./agent-crew";
import { renderWithProps } from "../test-utils";

const NOW = 1_000_000;

const team: TeamAgent = {
  id: "lead",
  name: "Lead",
  status: "active",
  activity: "Planning the fix",
  context: 0.18,
  contextLimit: 200_000,
  model: "Claude Opus",
  task: "Fix the checkout crash",
  started: NOW - 60_000,
  tools: [{ name: "Linear" }],
  children: [
    {
      id: "researcher",
      name: "Researcher",
      status: "idle",
      activity: "Waiting for work",
      context: 0.04,
      contextLimit: 200_000,
      tools: [
        { name: "Linear" },
        { name: "Notion" },
        { name: "GitHub" },
        { name: "Vercel" },
        { name: "Figma" },
      ],
      children: [
        {
          id: "web",
          name: "Web search",
          status: "idle",
          activity: "Idle",
          context: 0.02,
          contextLimit: 64_000,
        },
      ],
    },
    {
      id: "coder",
      name: "Coder",
      status: "waiting",
      activity: "Guard empty carts?",
      task: "Guard empty carts before charging",
      last: { from: "Lead", text: "Guard empty carts before charging" },
      children: [],
    },
  ],
};

const projects: TeamProject[] = [
  { id: "checkout", name: "Fix the checkout crash", working: 1 },
  { id: "search", name: "Ship search filters", attention: 2 },
];

function node(container: HTMLElement, name: string): HTMLElement {
  const match = [...container.querySelectorAll<HTMLElement>(".ui-acrc__node")].find((el) =>
    el.getAttribute("aria-label")?.startsWith(`${name}:`),
  );
  if (!match) throw new Error(`No card for ${name}`);
  return match;
}

describe("AgentCrew", () => {
  it("renders the crew as a tree with a summary", () => {
    render(() => <AgentCrew root={team} />);
    flush();

    expect(screen.getByRole("treeitem", { name: "Lead" })).toBeInTheDocument();
    expect(screen.getByRole("treeitem", { name: "Researcher" })).toBeInTheDocument();
    expect(screen.getByRole("treeitem", { name: "Web search" })).toBeInTheDocument();
    expect(screen.getByRole("treeitem", { name: "Coder" })).toBeInTheDocument();
    expect(screen.getByText("1 working")).toBeInTheDocument();
    expect(screen.getByText("4 agents")).toBeInTheDocument();
    expect(screen.getByText("1 needs you")).toBeInTheDocument();
  });

  it("names each card with its status, activity and context", () => {
    const { container } = render(() => <AgentCrew root={team} />);
    flush();

    expect(node(container, "Lead")).toHaveAttribute(
      "aria-label",
      "Lead: Working, Planning the fix, context 18%",
    );
    expect(node(container, "Web search")).toHaveAttribute(
      "aria-label",
      "Web search: Idle, Idle, context 2%",
    );
    expect(node(container, "Lead")).toHaveAttribute("aria-haspopup", "dialog");
  });

  it("opens the details dialog from the keyboard and closes it with Escape", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <AgentCrew root={team} />);
    flush();

    const card = node(container, "Lead");
    card.focus();
    await user.keyboard("{Enter}");
    flush();

    const dialog = container.ownerDocument.querySelector<HTMLElement>(".ui-acrc__panel");
    expect(dialog).not.toBeNull();
    expect(dialog).toHaveAttribute("role", "dialog");
    expect(dialog).toHaveAttribute("aria-label", "Lead – details");
    expect(dialog).toHaveTextContent("Fix the checkout crash");
    expect(card).toHaveAttribute("aria-expanded", "true");

    await user.keyboard("{Escape}");
    flush();
    expect(container.querySelector(".ui-acrc__panel")).toBeNull();
    expect(card).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(card);
  });

  it("steers an agent from its details dialog and announces it", async () => {
    const user = userEvent.setup();
    const onSteer = vi.fn();
    const { container } = render(() => <AgentCrew root={team} onSteer={onSteer} />);
    flush();

    await user.click(node(container, "Lead"));
    flush();
    await user.click(screen.getByRole("button", { name: "Pause" }));
    flush();

    expect(onSteer).toHaveBeenCalledWith(
      expect.objectContaining({ id: "lead" }),
      "pause",
      undefined,
    );
    expect(container.querySelector(".ui-acrc__sr")).toHaveTextContent("Paused Lead");
  });

  it("sends a message to the open agent", async () => {
    const user = userEvent.setup();
    const onSteer = vi.fn();
    const { container } = render(() => <AgentCrew root={team} onSteer={onSteer} />);
    flush();

    await user.click(node(container, "Coder"));
    flush();
    await user.click(screen.getByRole("button", { name: "Message" }));
    flush();
    await user.type(screen.getByLabelText("Message to Coder"), "Guard empty carts{Enter}");
    flush();

    expect(onSteer).toHaveBeenCalledWith(
      expect.objectContaining({ id: "coder" }),
      "message",
      "Guard empty carts",
    );
    expect(container.querySelector(".ui-acrc__sr")).toHaveTextContent(
      "Sent to Coder: Guard empty carts",
    );
  });

  it("walks the cards with the arrow keys, Home and End", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <AgentCrew root={team} />);
    flush();

    const lead = node(container, "Lead");
    const researcher = node(container, "Researcher");
    const web = node(container, "Web search");
    const coder = node(container, "Coder");

    lead.focus();
    await user.keyboard("{ArrowDown}");
    flush();
    expect(document.activeElement).toBe(researcher);
    await user.keyboard("{ArrowDown}");
    flush();
    expect(document.activeElement).toBe(web);
    await user.keyboard("{End}");
    flush();
    expect(document.activeElement).toBe(coder);
    await user.keyboard("{Home}");
    flush();
    expect(document.activeElement).toBe(lead);
    expect(lead).toHaveAttribute("tabindex", "0");
    expect(coder).toHaveAttribute("tabindex", "-1");
  });

  it("switches projects from the listbox", async () => {
    const user = userEvent.setup();
    const onProjectChange = vi.fn();
    render(() => (
      <AgentCrew
        root={team}
        projects={projects}
        project="checkout"
        onProjectChange={onProjectChange}
      />
    ));
    flush();

    await user.click(screen.getByRole("combobox", { name: /Fix the checkout crash/ }));
    flush();
    expect(screen.getByRole("listbox", { name: "Projects" })).toBeInTheDocument();

    await user.keyboard("{ArrowDown}{Enter}");
    flush();
    expect(onProjectChange).toHaveBeenCalledWith("search");
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  });

  it("lights the hop and announces a new handoff", async () => {
    const { container, rerender } = renderWithProps(
      (props) => <AgentCrew root={team} relays={props().relays} />,
      {} as { relays?: { id: string; from: string; to: string; label?: string }[] },
    );
    flush();
    rerender({ relays: [{ id: "h1", from: "lead", to: "coder", label: "Guard empty carts" }] });

    await waitFor(() =>
      expect(container.querySelector(".ui-acrc__sr")).toHaveTextContent(
        "Lead handed to Coder: Guard empty carts",
      ),
    );
    flush();
    expect(node(container, "Coder").querySelector(".ui-acrc__got")).not.toBeNull();
  });

  it("lights only the card each handoff reaches, at any depth", async () => {
    const { container, rerender } = renderWithProps(
      (props) => <AgentCrew root={team} relays={props().relays} />,
      {} as { relays?: { id: string; from: string; to: string; label?: string }[] },
    );
    flush();

    rerender({ relays: [{ id: "h1", from: "lead", to: "researcher" }] });
    await waitFor(() =>
      expect(container.querySelector(".ui-acrc__sr")).toHaveTextContent(
        "Lead handed to Researcher",
      ),
    );
    flush();
    expect(node(container, "Researcher").querySelector(".ui-acrc__got")).not.toBeNull();
    expect(node(container, "Web search").querySelector(".ui-acrc__got")).toBeNull();

    rerender({
      relays: [
        { id: "h1", from: "lead", to: "researcher" },
        { id: "h2", from: "researcher", to: "web" },
      ],
    });
    await waitFor(() =>
      expect(node(container, "Web search").querySelector(".ui-acrc__got")).not.toBeNull(),
    );
  });

  it("renders the overflow tool tile and the last handoff line", () => {
    const { container } = render(() => <AgentCrew root={team} />);
    flush();

    expect(container.querySelector(".ui-acrc__tool--more")).toHaveTextContent("+2");
    expect(container.querySelector(".ui-acrc__last")).toHaveTextContent("Guard empty carts");
  });

  it("keeps the controlled project selection", () => {
    render(() => <AgentCrew root={team} projects={projects} project="search" />);
    flush();

    expect(screen.getByRole("combobox", { name: /Ship search filters/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByRole("tree", { name: "Agents" })).toBeInTheDocument();
  });
});
