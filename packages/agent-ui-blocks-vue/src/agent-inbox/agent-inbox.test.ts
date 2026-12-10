import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { fireEvent, screen, waitFor, within } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { AgentInbox, type AgentTask } from "./agent-inbox";

const tasks: AgentTask[] = [
  {
    id: "migrate",
    title: "Migrate users table",
    description: "Split users into accounts and profiles.",
    agent: "Opus 5.5",
    status: "waiting",
    tools: 14,
    sources: 9,
    steps: [{ label: "Dry run on staging – no errors", time: "2m ago" }],
  },
  {
    id: "crm",
    title: "Clean up CRM contacts",
    agent: "Haiku 5.5",
    status: "failed",
    steps: [{ label: "Merge stopped – API rate limit (429)", time: "7m ago" }],
  },
  {
    id: "digest",
    title: "Weekly metrics digest",
    agent: "Haiku 5.5",
    status: "done",
    elapsed: 252_000,
    tools: 8,
    sources: 3,
  },
];

describe("AgentInbox", () => {
  it("groups tasks into needs-you, running and done", () => {
    render(AgentInbox, { props: { tasks } });
    const needs = screen.getByRole("region", { name: "Needs you" });
    expect(within(needs).getByText("Migrate users table")).toBeInTheDocument();
    expect(within(needs).getByText("Clean up CRM contacts")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Running" })).toBeInTheDocument();
    expect(screen.getByText("4m 12s")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Board" })).toHaveAttribute("aria-checked", "true");
  });

  it("keeps a closed card's details inert and opens them in place", async () => {
    const user = userEvent.setup();
    const mounted = render(AgentInbox, { props: { tasks } });
    const container = mounted.container;
    const card = screen.getByRole("button", { name: /Migrate users table/ });
    const fold = container.querySelector(".ui-aic__fold");
    expect(card).toHaveAttribute("aria-expanded", "false");
    expect(fold).toHaveAttribute("inert");

    await user.click(card);
    expect(card).toHaveAttribute("aria-expanded", "true");
    expect(fold).not.toHaveAttribute("inert");
    expect(fold).toHaveAttribute("data-open");
    expect(container.querySelector(".ui-aic__card[data-open]")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument();
    expect(screen.getByText("Opus 5.5")).toBeInTheDocument();
    expect(screen.getByText("Dry run on staging – no errors")).toBeInTheDocument();
  });

  it("opens a card with the keyboard", async () => {
    const user = userEvent.setup();
    render(AgentInbox, { props: { tasks } });
    const card = screen.getByRole("button", { name: /Migrate users table/ });
    card.focus();
    await user.keyboard("{Enter}");
    expect(card).toHaveAttribute("aria-expanded", "true");
    await user.keyboard(" ");
    expect(card).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the open card on Escape and puts focus back on it", async () => {
    const user = userEvent.setup();
    render(AgentInbox, { props: { tasks } });
    const card = screen.getByRole("button", { name: /Migrate users table/ });
    await user.click(card);
    expect(card).toHaveAttribute("aria-expanded", "true");

    await user.keyboard("{Escape}");
    expect(card).toHaveAttribute("aria-expanded", "false");
    expect(card).toHaveFocus();
  });

  it("approves a waiting card through the handler", async () => {
    const onApprove = vi.fn();
    const user = userEvent.setup();
    render(AgentInbox, { props: { tasks, onApprove } });
    const card = screen.getByRole("button", { name: /Migrate users table/ });
    await user.click(card);
    await user.click(screen.getByRole("button", { name: "Approve" }));
    expect(onApprove).toHaveBeenCalledWith(tasks[0]);
    expect(card).toHaveAttribute("aria-expanded", "true");
  });

  it("moves an approved task to running without a handler", async () => {
    const user = userEvent.setup();
    render(AgentInbox, { props: { tasks } });
    await user.click(screen.getByRole("button", { name: /Migrate users table/ }));
    await user.click(screen.getByRole("button", { name: "Approve" }));
    const running = screen.getByRole("region", { name: "Running" });
    await waitFor(() => {
      expect(within(running).getByText("Migrate users table")).toBeInTheDocument();
    });
    expect(screen.getByText("You approved – continuing")).toBeInTheDocument();
  });

  it("shows the new state in place, then moves the card after the settle window", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    vi.useFakeTimers();
    try {
      const mounted = render(AgentInbox, { props: { tasks } });
      const container = mounted.container;
      await fireEvent.click(screen.getByRole("button", { name: /Migrate users table/ }));
      await fireEvent.click(screen.getByRole("button", { name: "Approve" }));
      await nextTick();

      const card = container.querySelector<HTMLElement>('[data-id="migrate"]');
      expect(card).toHaveAttribute("data-status", "running");
      expect(
        within(screen.getByRole("region", { name: "Needs you" })).getByText("Migrate users table"),
      ).toBeInTheDocument();

      vi.advanceTimersByTime(500);
      await nextTick();
      expect(
        within(screen.getByRole("region", { name: "Needs you" })).getByText("Migrate users table"),
      ).toBeInTheDocument();

      vi.advanceTimersByTime(400);
      await nextTick();
      expect(container.querySelector<HTMLElement>('[data-id="migrate"]')).toHaveAttribute(
        "data-status",
        "running",
      );
      expect(
        within(screen.getByRole("region", { name: "Running" })).getByText("Migrate users table"),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it("turns a waiting card failed when rejected without a handler", async () => {
    const user = userEvent.setup();
    const mounted = render(AgentInbox, { props: { tasks } });
    const container = mounted.container;
    await user.click(screen.getByRole("button", { name: /Migrate users table/ }));
    await user.click(screen.getByRole("button", { name: "Reject" }));
    const card = container.querySelector<HTMLElement>('[data-id="migrate"]');
    expect(card).toHaveAttribute("data-status", "failed");
    expect(within(card!).getByText("Failed")).toBeInTheDocument();
    expect(within(card!).getByText("You rejected the request")).toBeInTheDocument();
    expect(card!.querySelector(".ui-aic__state")).toHaveAttribute("data-bare");
  });

  it("retries a failed card and starts its clock over", async () => {
    const user = userEvent.setup();
    const mounted = render(AgentInbox, { props: { tasks } });
    const container = mounted.container;
    await user.click(screen.getByRole("button", { name: /Clean up CRM contacts/ }));
    await user.click(screen.getByRole("button", { name: "Retry" }));
    const card = container.querySelector<HTMLElement>('[data-id="crm"]');
    expect(card).toHaveAttribute("data-status", "running");
    expect(within(card!).getByText("0s")).toBeInTheDocument();
    expect(within(card!).getByText("Retrying")).toBeInTheDocument();
  });

  it("shows only the last four steps in the fold", async () => {
    const user = userEvent.setup();
    const long: AgentTask = {
      ...tasks[0]!,
      steps: ["One", "Two", "Three", "Four", "Five", "Six"].map((label) => ({ label })),
    };
    const mounted = render(AgentInbox, { props: { tasks: [long] } });
    const container = mounted.container;
    await user.click(screen.getByRole("button", { name: /Migrate users table/ }));
    expect(screen.queryByText("One")).not.toBeInTheDocument();
    expect(screen.queryByText("Two")).not.toBeInTheDocument();
    expect(screen.getByText("Three")).toBeInTheDocument();
    expect(screen.getByText("Six")).toBeInTheDocument();
    expect(container.querySelector(".ui-aic__steps li:last-child")).toHaveAttribute("data-last");
  });

  it("fills an empty lane with the default note", () => {
    const mounted = render(AgentInbox, { props: { tasks: [tasks[0]!] } });
    const container = mounted.container;
    expect(screen.getAllByText("Nothing here")).toHaveLength(2);
    expect(container.querySelectorAll(".ui-aic__empty")).toHaveLength(2);
  });

  it("renders only the requested lanes", () => {
    render(AgentInbox, { props: { tasks, lanes: ["running"] } });
    expect(screen.queryByRole("region", { name: "Needs you" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Running" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Done" })).not.toBeInTheDocument();
  });

  it("dims every card except the highlighted one", () => {
    const mounted = render(AgentInbox, { props: { tasks, highlight: "migrate" } });
    const container = mounted.container;
    expect(container.querySelector('[data-id="migrate"]')).not.toHaveAttribute("data-faded");
    expect(container.querySelector('[data-id="crm"]')).toHaveAttribute("data-faded");
    expect(container.querySelector('[data-id="digest"]')).toHaveAttribute("data-faded");
  });

  it("hides the layout switch when the view is controlled without a handler", () => {
    const mounted = render(AgentInbox, { props: { tasks, view: "list" } });
    const container = mounted.container;
    expect(container.querySelector(".ui-aic")?.getAttribute("data-view")).toBe("list");
    expect(screen.queryByRole("radio", { name: "Board" })).not.toBeInTheDocument();
  });

  it("shows a bare Done when a finished card has no elapsed time", () => {
    const mounted = render(AgentInbox, {
      props: { tasks: [{ ...tasks[2]!, elapsed: undefined }] },
    });
    const container = mounted.container;
    const card = container.querySelector<HTMLElement>('[data-id="digest"]');
    expect(within(card!).getByText("Done")).toBeInTheDocument();
    expect(within(card!).queryByText("Done in")).not.toBeInTheDocument();
    expect(card!.querySelector(".ui-aic__state")).toHaveAttribute("data-bare");
  });

  it("compacts large source and tool counts but keeps the full number in the tooltip", () => {
    const mounted = render(AgentInbox, {
      props: { tasks: [{ ...tasks[0]!, sources: 1312, tools: 42 }] },
    });
    const container = mounted.container;
    const card = container.querySelector<HTMLElement>('[data-id="migrate"]');
    expect(within(card!).getByText("1.3K")).toBeInTheDocument();
    expect(within(card!).getByText("42")).toBeInTheDocument();
    expect(within(card!).getByTitle("Sources read: 1,312")).toBeInTheDocument();
    expect(within(card!).getByTitle("Tool calls: 42")).toBeInTheDocument();
  });

  it("keeps duplicate ids apart and opens them independently", async () => {
    const first = tasks[0]!;
    const second = { ...tasks[0]!, title: "Second task", description: undefined };
    const mounted = render(AgentInbox, { props: { tasks: [first, second] } });
    const container = mounted.container;
    const cards = container.querySelectorAll<HTMLElement>('[data-id="migrate"]');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByText("Migrate users table")).toBeInTheDocument();
    expect(within(cards[1]!).getByText("Second task")).toBeInTheDocument();

    await fireEvent.click(cards[1]!.querySelector(".ui-aic__card-main")!);
    await nextTick();
    expect(cards[1]!.querySelector(".ui-aic__card-main")).toHaveAttribute("aria-expanded", "true");
    expect(cards[0]!.querySelector(".ui-aic__card-main")).toHaveAttribute("aria-expanded", "false");
  });

  it("says one task needs you with the singular verb", () => {
    const mounted = render(AgentInbox, { props: { tasks: [tasks[0]!] } });
    const container = mounted.container;
    expect(container.querySelector(".ui-aic__sr")?.textContent).toBe("1 needs you, 0 running");
  });

  it("shows an open button for running and done tasks only when onOpen is given", async () => {
    const onOpen = vi.fn();
    const user = userEvent.setup();
    render(AgentInbox, { props: { tasks, onOpen } });
    await user.click(screen.getByRole("button", { name: /Weekly metrics digest/ }));
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(onOpen).toHaveBeenCalledWith(tasks[2]);
  });

  it("omits the open button without an onOpen handler", () => {
    render(AgentInbox, { props: { tasks } });
    expect(screen.queryByText("Open")).not.toBeInTheDocument();
  });

  it("switches to the list layout", async () => {
    const onViewChange = vi.fn();
    const user = userEvent.setup();
    const mounted = render(AgentInbox, { props: { tasks, onViewChange } });
    const container = mounted.container;
    await user.click(screen.getByRole("radio", { name: "List" }));
    expect(onViewChange).toHaveBeenCalledWith("list");
    expect(container.querySelector(".ui-aic")?.getAttribute("data-view")).toBe("list");
  });

  it("marks empty lanes and the last step of a timeline", async () => {
    const user = userEvent.setup();
    const mounted = render(AgentInbox, {
      props: { tasks: [tasks[0]!, { ...tasks[0]!, id: "migrate-2", title: "Second task" }] },
    });
    const container = mounted.container;
    expect(container.querySelectorAll(".ui-aic__empty").length).toBe(2);

    await user.click(screen.getByRole("button", { name: /Migrate users table/ }));
    const last = container.querySelector('[data-id="migrate"] .ui-aic__steps li:last-child');
    expect(last).toHaveAttribute("data-last");
  });

  it("marks a failed state as bare and a clocked state as not", () => {
    const mounted = render(AgentInbox, { props: { tasks } });
    const container = mounted.container;
    const failed = container.querySelector('[data-id="crm"] .ui-aic__state');
    expect(failed).toHaveAttribute("data-bare");
  });
});
