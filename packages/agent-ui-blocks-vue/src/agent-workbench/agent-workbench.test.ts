import { screen, waitFor, within } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  AgentWorkbench,
  type WorkbenchFile,
  type WorkbenchStep,
  type WorkbenchTool,
} from "./agent-workbench";

const tools: WorkbenchTool[] = [
  { id: "mail", name: "Mail", scope: "Read & send", last: "Read 3 threads", when: "2h ago" },
  { id: "cal", name: "Calendar", scope: "Read & book", last: "Moved standup", when: "Mon" },
  { id: "drive", name: "Drive", last: "Found the deck" },
  { id: "crm", name: "CRM" },
  { id: "slack", name: "Slack" },
];

const files: WorkbenchFile[] = [
  { id: "brief", name: "brief.md", meta: "48 KB", details: [{ label: "Pages", value: "6" }] },
  { id: "deck", name: "deck.key" },
];

const steps: WorkbenchStep[] = [
  { id: "s1", label: "Read the brief", at: "user" },
  { id: "s2", label: "Read mail", at: "mail" },
  { id: "s3", label: "Move the standup", at: "cal", running: true },
];

function draw(extra: Record<string, unknown> = {}) {
  return render(AgentWorkbench, {
    props: {
      user: { name: "Lena", message: "Find the board pack" },
      agent: { id: "writer", name: "Writer", subtitle: "Drafts" },
      tools,
      files,
      steps,
      reading: "brief",
      ...extra,
    },
  });
}

const agent = () => screen.getByRole("button", { name: "Writer – details" });

describe("AgentWorkbench", () => {
  it("names the section, keeps a polite work area and says the status in words", () => {
    draw({ title: "Writer at work" });
    expect(screen.getByRole("region", { name: "Writer at work" })).toBeInTheDocument();
    const work = screen.getByRole("list", { name: "What it does" });
    expect(work).toHaveAttribute("aria-live", "polite");
    expect(within(work).getByText("Move the standup")).toBeInTheDocument();
    expect(screen.getByText("Working")).toBeInTheDocument();
  });

  it("keeps three work rows so the card never jumps", () => {
    draw();
    const work = screen.getByRole("list", { name: "What it does" });
    expect(work.children).toHaveLength(3);
  });

  it("says Waiting for a request when there are no steps", () => {
    draw({ steps: [] });
    expect(screen.getByText("Waiting for a request")).toBeInTheDocument();
  });

  it("keeps four tool slots, summing the rest in the last one", () => {
    draw();
    expect(screen.getByText("+2 more tools")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Drive – details" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "CRM – details" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Slack – details" })).not.toBeInTheDocument();
  });

  it("tags the tool it calls and the tools it used", () => {
    draw();
    const call = screen.getByRole("button", { name: "Calendar – details" }).parentElement;
    expect(call && within(call).getByText("Calling")).toBeInTheDocument();
    const used = screen.getByRole("button", { name: "Mail – details" }).parentElement;
    expect(used && within(used).getByText("Used")).toBeInTheDocument();
    const ready = screen.getByRole("button", { name: "Drive – details" }).parentElement;
    expect(ready && within(ready).getByText("Ready")).toBeInTheDocument();
  });

  it("lights the file it reads and leaves the rest plain", () => {
    draw();
    expect(screen.getByRole("button", { name: "brief.md – details" })).toHaveAttribute("data-on");
    expect(screen.getByRole("button", { name: "deck.key – details" })).not.toHaveAttribute(
      "data-on",
    );
  });

  it("opens the agent card and closes it again on its button", async () => {
    const user = userEvent.setup();
    draw();
    await user.click(agent());
    expect(agent()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("region", { name: "Writer details" })).toBeInTheDocument();
    await user.click(agent());
    expect(agent()).toHaveAttribute("aria-expanded", "false");
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Writer details" })).not.toBeInTheDocument(),
    );
  });

  it("opens a tool card from the keyboard and lists what it did for the request", async () => {
    const user = userEvent.setup();
    draw();
    const trigger = screen.getByRole("button", { name: "Mail – details" });
    trigger.focus();
    await user.keyboard("{Enter}");
    const card = screen.getByRole("region", { name: "Mail details" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(within(card).getByText("Read mail")).toBeInTheDocument();
    await user.keyboard(" ");
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Mail details" })).not.toBeInTheDocument(),
    );
  });

  it("opens a file card with its facts", async () => {
    const user = userEvent.setup();
    draw();
    await user.click(screen.getByRole("button", { name: "brief.md – details" }));
    const card = screen.getByRole("region", { name: "brief.md details" });
    expect(within(card).getByText("Pages")).toBeInTheDocument();
    expect(within(card).getByText("6")).toBeInTheDocument();
  });

  it("keeps one info card at a time", async () => {
    const user = userEvent.setup();
    draw();
    await user.click(agent());
    await user.click(screen.getByRole("button", { name: "Drive – details" }));
    expect(screen.queryByRole("region", { name: "Writer details" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Drive details" })).toBeInTheDocument();
  });

  it("closes on Escape and puts focus back on the button", async () => {
    const user = userEvent.setup();
    draw();
    await user.click(agent());
    await user.keyboard("{Escape}");
    expect(agent()).toHaveFocus();
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Writer details" })).not.toBeInTheDocument(),
    );
  });

  it("closes when clicking outside", async () => {
    const user = userEvent.setup();
    draw();
    await user.click(agent());
    await user.click(document.body);
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Writer details" })).not.toBeInTheDocument(),
    );
  });

  it("says Done and stops calling when finished", () => {
    draw({ done: true });
    expect(screen.getByText("Done")).toBeInTheDocument();
    expect(screen.queryByText("Calling")).not.toBeInTheDocument();
    expect(screen.getAllByText("Used")).toHaveLength(2);
  });
});
