import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CommitTrail, type TrackCommit } from "./commit-trail";

const NOW = Date.UTC(2026, 4, 12, 12, 0);

const COMMITS: TrackCommit[] = [
  {
    id: "a41c7e2b",
    message: "Bump version in `package.json`",
    author: { name: "Mara Lind" },
    time: NOW - 26 * 60_000,
    tag: "v3.1",
    kind: "release",
    files: 2,
    added: 14,
    removed: 3,
    body: "Bumps the version and closes the 3.1 milestone.",
  },
  {
    id: "9be20f11",
    message: "Merge `invoice-pdf` into `main`",
    author: { name: "Tomás Reyes" },
    time: "2026-05-12T09:10:00Z",
    commits: [
      {
        id: "d7a90c4e",
        message: "Render line items as a PDF table",
        author: { name: "Claude", agent: true },
        added: 286,
        removed: 22,
      },
      {
        id: "53f1b8a0",
        message: "Embed fonts in invoice exports",
        author: { name: "Tomás Reyes" },
        coAuthor: { name: "Claude", agent: true },
        files: 3,
      },
    ],
  },
  {
    id: "e02c6d97",
    message: "Fix rounding in `proration.ts`",
    author: { name: "Kai Brandt" },
    kind: "fix",
    files: 2,
    added: 18,
    removed: 9,
    body: "Round half up, the way invoices do.",
  },
];

const noTime = (commits: TrackCommit[]) =>
  commits.map((commit) => ({ ...commit, time: undefined }));

/** Menu focus moves on the next animation frame, as it does in the React original. */
const nextFrame = () => {
  const { promise, resolve } = Promise.withResolvers<null>();
  requestAnimationFrame(() => resolve(null));
  return promise;
};

describe("CommitTrail", () => {
  it("lists commits newest first on the branch's trail", () => {
    render(() => <CommitTrail commits={noTime(COMMITS.slice(0, 1))} branch="main" />);
    flush();

    expect(screen.getByRole("list", { name: "Commits – main" })).toBeInTheDocument();
    expect(screen.getByText("1 commit")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Bump version in package\.json/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByText("Release")).toBeInTheDocument();
    expect(screen.getByText("v3.1")).toBeInTheDocument();
    expect(screen.getByText("package.json")).toBeInTheDocument();
    expect(screen.getByText("– Mara Lind")).toBeInTheDocument();
  });

  it("shows one line per commit, keeping merge branches folded until asked", () => {
    const { container } = render(() => (
      <CommitTrail commits={noTime([COMMITS[1]!])} branch="main" />
    ));
    flush();

    const row = screen.getByRole("button", { name: /Merge invoice-pdf into main/ });
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(", 2 commits")).toBeInTheDocument();
    expect(container.querySelector(".ui-cmtc__subs")).toHaveAttribute("inert");
    expect(container.querySelector(".ui-cmtc__wire")).toBeInTheDocument();
  });

  it("opens a commit for the author, hash and change", async () => {
    const user = userEvent.setup();
    render(() => <CommitTrail commits={noTime([COMMITS[2]!])} branch="main" />);
    flush();

    const row = screen.getByRole("button", { name: /Fix rounding/ });
    await user.click(row);
    flush();

    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Kai Brandt")).toBeInTheDocument();
    expect(screen.getByText("e02c6d9")).toBeInTheDocument();
    expect(screen.getByText("2 files")).toBeInTheDocument();
    expect(screen.getByText("+18")).toBeInTheDocument();
    expect(screen.getByText("−9")).toBeInTheDocument();
    expect(screen.getByText("Round half up, the way invoices do.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy hash" })).toBeInTheDocument();
  });

  it("folds a merge's branch open and its commits read on their own", async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const { container } = render(() => (
      <CommitTrail commits={[COMMITS[1]!]} branch="main" onExpandedChange={onExpandedChange} />
    ));
    flush();

    const row = screen.getByRole("button", { name: /Merge invoice-pdf into main/ });
    const subs = container.querySelector(".ui-cmtc__subs");
    expect(subs).toHaveAttribute("inert");

    await user.click(row);
    flush();

    expect(onExpandedChange).toHaveBeenCalledWith(["9be20f11"]);
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(subs).not.toHaveAttribute("inert");
    expect(subs).toHaveAttribute("data-open", "true");
    expect(screen.getByText("Render line items as a PDF table")).toBeInTheDocument();
  });

  it("opens a branch commit for its own author and diff", async () => {
    const user = userEvent.setup();
    render(() => (
      <CommitTrail commits={[COMMITS[1]!]} branch="main" defaultExpanded={["9be20f11"]} />
    ));
    flush();

    const sub = screen.getByRole("button", { name: /Embed fonts in invoice exports/ });
    await user.click(sub);
    flush();

    expect(sub).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Tomás Reyes")).toBeInTheDocument();
    expect(screen.getByText("with")).toBeInTheDocument();
    expect(screen.getByText("3 files")).toBeInTheDocument();
  });

  it("walks commits with the arrow keys and closes with Escape", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(() => (
      <CommitTrail
        commits={noTime([COMMITS[0]!, COMMITS[2]!])}
        branch="main"
        onOpenChange={onOpenChange}
      />
    ));
    flush();

    await user.tab();
    expect(document.activeElement).toHaveAttribute("data-cmtc-row");

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toHaveTextContent(/Fix rounding/);

    await user.keyboard("{Home}{ArrowDown}{Enter}");
    expect(onOpenChange).toHaveBeenCalledWith("e02c6d97");

    flush();
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenLastCalledWith(null);
  });

  it("folds the merge you are on with Escape", async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    render(() => (
      <CommitTrail
        commits={[COMMITS[1]!]}
        branch="main"
        defaultExpanded={["9be20f11"]}
        onExpandedChange={onExpandedChange}
      />
    ));
    flush();

    await user.tab();
    await user.keyboard("{Escape}");
    expect(onExpandedChange).toHaveBeenCalledWith([]);
  });

  it("switches branches from the menu, by pointer and by keyboard", async () => {
    const user = userEvent.setup();
    const onBranchChange = vi.fn();
    render(() => (
      <CommitTrail
        commits={noTime([COMMITS[0]!])}
        branches={["main", "invoice-pdf"]}
        onBranchChange={onBranchChange}
      />
    ));
    flush();

    const switcher = screen.getByRole("button", { name: "Switch branch: main" });
    await user.click(switcher);
    flush();
    expect(screen.getByRole("menu")).toHaveAttribute("aria-label", "Switch branch");
    await user.click(screen.getByRole("menuitemradio", { name: "invoice-pdf" }));
    flush();

    expect(onBranchChange).toHaveBeenCalledWith("invoice-pdf");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await user.click(switcher);
    flush();
    await nextFrame();
    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(switcher);

    await user.keyboard("{ArrowDown}");
    flush();
    await nextFrame();
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.keyboard("{End}{Enter}");
    flush();
    expect(onBranchChange).toHaveBeenLastCalledWith("invoice-pdf");
  });

  it("shows a pending commit as a running marker, not a button", () => {
    const { container } = render(() => (
      <CommitTrail
        commits={[
          {
            id: "p1",
            message: "Retry failed webhooks",
            author: { name: "Claude", agent: true },
            pending: true,
          },
          {
            id: "p0",
            message: "Add idempotency keys to refunds",
            author: { name: "Ines Okoro" },
            time: NOW - 14 * 60_000,
          },
        ]}
        branch="main"
      />
    ));
    flush();

    expect(screen.queryByRole("button", { name: /Retry failed webhooks/ })).not.toBeInTheDocument();
    expect(screen.getByText("Committing")).toBeInTheDocument();
    expect(container.querySelector(".ui-cmtc__marker[data-kind='running']")).toBeInTheDocument();
    expect(container.querySelector(".ui-cmtc__slice")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("copies a commit hash", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    render(() => (
      <CommitTrail commits={noTime([COMMITS[2]!])} branch="main" defaultOpen="e02c6d97" />
    ));
    flush();

    const copy = screen.getByRole("button", { name: "Copy hash" });
    await user.click(copy);
    await Promise.resolve();
    flush();

    expect(writeText).toHaveBeenCalledWith("e02c6d97");
    expect(copy).toHaveAttribute("data-done", "");
    expect(copy).toHaveAccessibleName("Copied");
  });

  it("marks a trail that runs on as having more commits", () => {
    const { container } = render(() => (
      <CommitTrail commits={noTime(COMMITS.slice(0, 1))} branch="main" hasMore />
    ));
    flush();

    expect(container.querySelector(".ui-cmtc__list")).toHaveAttribute("data-more", "true");
  });

  it("says the trail is empty", () => {
    render(() => <CommitTrail commits={[]} branch="main" />);
    flush();

    expect(screen.getByText("No commits yet")).toBeInTheDocument();
    expect(screen.getByText("0 commits")).toBeInTheDocument();
  });
});
