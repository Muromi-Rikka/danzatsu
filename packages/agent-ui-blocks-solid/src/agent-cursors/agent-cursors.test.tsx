/* oxlint-disable typescript/no-unnecessary-type-assertion */

import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  acceptSuggestion,
  AgentCursors,
  type CursorAgent,
  type CursorBlock,
  type CursorSuggestion,
} from "./agent-cursors";

const blocks: CursorBlock[] = [
  { id: "title", kind: "title" as const, text: "Launch brief" },
  { id: "why", kind: "paragraph" as const, text: "Revenue per seat rises by 38%." },
  { id: "code", kind: "code" as const, text: "atlas migrate --dry-run" },
  {
    id: "owners",
    kind: "table" as const,
    rows: [
      [
        { id: "h0", text: "Area" },
        { id: "h1", text: "Owner" },
      ],
      [
        { id: "c0", text: "Meters", tone: "blue" },
        { id: "c1", text: "Platform" },
      ],
    ],
  },
];

const suggestions: CursorSuggestion[] = [
  {
    id: "s-1",
    agent: "researcher",
    block: "why",
    at: 8,
    insert: " year over year",
    note: "Say which year.",
  },
  { id: "s-2", agent: "writer", block: "why", at: 20, remove: 2 },
];

const agents: CursorAgent[] = [
  { id: "researcher", name: "Researcher", cost: 0.14 },
  { id: "writer", name: "Writer" },
];

const base = {
  agents,
  blocks,
  suggestions,
  cursors: { researcher: { block: "why", at: 8, select: 4, doing: "Checking" } },
  comments: [{ id: "c-1", agent: "writer", block: "why", at: 0, text: "Which year?" }],
  tabs: [
    { id: "brief", label: "Brief" },
    { id: "notes", label: "Notes" },
  ],
  tab: "brief",
  title: "Launch brief",
};

describe("AgentCursors", () => {
  it("renders the document chrome and the blocks", () => {
    const { container } = render(() => <AgentCursors {...base} />);
    expect(container.querySelector(".ui-acuc")).toBeTruthy();
    expect(screen.getByRole("tablist", { name: "Documents" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Notes" }).getAttribute("aria-selected")).toBe("false");
    expect(screen.getByText("Launch brief", { selector: "h1" })).toBeTruthy();
    const prose = container.querySelector(".ui-acuc__text")?.textContent ?? "";
    expect(prose).toContain("Revenue ");
    expect(prose).toContain("per seat rises by 38%.");
    expect(container.querySelector(".ui-acuc__code")?.textContent).toBe("atlas migrate --dry-run");
    expect(screen.getByRole("table")).toBeTruthy();
    expect(container.querySelector(`[data-tone="blue"]`)?.textContent).toBe("Meters");
  });

  it("marks the followed agent and reports changes", async () => {
    const user = userEvent.setup();
    const onFollowingChange = vi.fn();
    render(() => <AgentCursors {...base} onFollowingChange={onFollowingChange} />);
    const face = screen.getByRole("button", { name: "Researcher, Checking" });
    expect(face.getAttribute("aria-pressed")).toBe("false");
    await user.click(face);
    flush();
    expect(face.getAttribute("aria-pressed")).toBe("true");
    expect(onFollowingChange).toHaveBeenCalledWith("researcher");
    await user.click(face);
    flush();
    expect(onFollowingChange).toHaveBeenLastCalledWith(null);
  });

  it("accepts a suggestion from its inline chip", async () => {
    const user = userEvent.setup();
    const onAccept = vi.fn();
    render(() => <AgentCursors {...base} onAccept={onAccept} />);
    const chip = screen.getByRole("button", {
      name: /Researcher suggests adding: *year over year/,
    });
    await user.click(chip);
    flush();
    const drawer = screen.getByRole("dialog", { name: "Researcher suggestion" });
    expect(drawer.textContent).toContain("Say which year.");
    await user.click(screen.getByRole("button", { name: "Accept" }));
    flush();
    expect(onAccept).toHaveBeenCalledWith(suggestions[0]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens a suggestion with the keyboard and closes it with Escape", async () => {
    const user = userEvent.setup();
    render(() => <AgentCursors {...base} onReject={vi.fn()} />);
    const chip = screen.getByRole("button", {
      name: /Researcher suggests adding: *year over year/,
    });
    chip.focus();
    flush();
    await user.keyboard("{Enter}");
    flush();
    expect(screen.getByRole("dialog", { name: "Researcher suggestion" })).toBeTruthy();
    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(chip);
  });

  it("rejects a suggestion", async () => {
    const user = userEvent.setup();
    const onReject = vi.fn();
    render(() => <AgentCursors {...base} onReject={onReject} />);
    await user.click(
      screen.getByRole("button", { name: /Researcher suggests adding: *year over year/ }),
    );
    flush();
    await user.click(screen.getByRole("button", { name: "Reject" }));
    flush();
    expect(onReject).toHaveBeenCalledWith(suggestions[0]);
  });

  it("accepts every suggestion at once", async () => {
    const user = userEvent.setup();
    const onAcceptAll = vi.fn();
    render(() => <AgentCursors {...base} onAcceptAll={onAcceptAll} />);
    await user.click(screen.getByRole("button", { name: "Accept all" }));
    expect(onAcceptAll).toHaveBeenCalledTimes(1);
  });

  it("switches tabs and resolves a comment", async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();
    const onResolveComment = vi.fn();
    render(() => (
      <AgentCursors {...base} onTabChange={onTabChange} onResolveComment={onResolveComment} />
    ));
    await user.click(screen.getByRole("tab", { name: "Notes" }));
    flush();
    expect(onTabChange).toHaveBeenCalledWith("notes");
    expect(
      screen
        .getByRole("button", { name: "Writer commented: Which year?" })
        .getAttribute("aria-expanded"),
    ).toBe("false");
    await user.click(screen.getByRole("button", { name: "Resolve comment" }));
    flush();
    expect(onResolveComment).toHaveBeenCalledWith(base.comments[0]);
  });

  it("moves between tabs with the arrow keys", async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();
    const { tab: _controlled, ...uncontrolled } = base;
    render(() => <AgentCursors {...uncontrolled} onTabChange={onTabChange} />);
    const doc = screen.getByRole("tab", { name: "Brief" });
    doc.focus();
    await user.keyboard("{ArrowRight}");
    flush();
    expect(onTabChange).toHaveBeenLastCalledWith("notes");
    expect(screen.getByRole("tab", { name: "Notes" }).getAttribute("aria-selected")).toBe("true");
  });

  it("writes a reply to a comment", async () => {
    const user = userEvent.setup();
    const onReply = vi.fn();
    render(() => <AgentCursors {...base} onReply={onReply} />);
    const reply = screen.getByPlaceholderText("Reply…");
    await user.type(reply, "Last year{Enter}");
    flush();
    expect(onReply).toHaveBeenCalledWith(base.comments[0], "Last year");
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("");
  });

  it("applies the height and the fade mask", () => {
    const { container } = render(() => <AgentCursors {...base} height={420} />);
    const root = container.querySelector<HTMLElement>(".ui-acuc");
    expect(root?.hasAttribute("data-fade")).toBe(true);
    expect(root?.style.getPropertyValue("--ui-acuc-height")).toBe("420px");
  });

  it("has no suggestion chrome when there is nothing to review", () => {
    const { container } = render(() => <AgentCursors {...base} suggestions={[]} />);
    expect(screen.queryByRole("button", { name: "Accept all" })).toBeNull();
    expect(container.querySelector(".ui-acuc__ins")).toBeNull();
  });
});

describe("acceptSuggestion", () => {
  it("shifts the suggestions that follow in the same block", () => {
    const next = acceptSuggestion(blocks, suggestions, "s-1");
    expect(next.blocks.find((block) => block.id === "why")?.text).toBe(
      "Revenue  year over yearper seat rises by 38%.",
    );
    expect(next.suggestions).toEqual([{ ...suggestions[1], at: 35 }]);
  });

  it("removes the accepted suggestion and leaves other blocks alone", () => {
    const next = acceptSuggestion(blocks, suggestions, "s-2");
    expect(next.suggestions.map((entry) => entry.id)).toEqual(["s-1"]);
    expect(next.blocks.find((block) => block.id === "why")?.text).toBe(
      "Revenue per seat ris by 38%.",
    );
    expect(next.blocks[0]).toBe(blocks[0]);
  });
});
