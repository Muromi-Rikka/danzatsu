import { fireEvent, render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { describe, expect, it } from "vitest";
import { DiffTimeline, type DiffEdit } from "./diff-timeline";

const edits: DiffEdit[] = [
  {
    at: 12,
    file: "components/hero.tsx",
    added: 44,
    removed: 2,
    diff: [
      { kind: "ctx", text: "export function Hero() {" },
      { kind: "del", text: "  return <h1>Old</h1>" },
      { kind: "add", text: "  return <h1>New</h1>" },
    ],
  },
  { at: 30, file: "components/hero.tsx", added: 6, removed: 0 },
  {
    at: 46,
    file: "app/page.tsx",
    added: 12,
    removed: 4,
    diff: [{ kind: "add", text: "import { Hero }" }],
  },
];

const agent = { id: "frontend", name: "Frontend agent" };
const chart = () => screen.getByRole("group", { name: /lines added and removed over time/ });
const tip = () => document.querySelector<HTMLElement>(".ui-dtlc__tip")!;
const rows = () => [...document.querySelectorAll<HTMLElement>(".ui-dtlc__row")];

describe("DiffTimeline", () => {
  it("starts as a waiting card with no rows until an edit arrives", () => {
    render(() => (
      <DiffTimeline agent={agent} context="PR #214" edits={[]} duration={240} live maxRows={7} />
    ));
    flush();

    expect(screen.getByText("Waiting for the first edit…")).toBeInTheDocument();
    expect(document.querySelector(".ui-dtlc__totals")).toHaveTextContent("+0−0across 0 files");
    expect(rows()).toHaveLength(0);
    expect(document.querySelector(".ui-dtlc__none")).toHaveTextContent(
      "Files show up here as the agent edits them",
    );
    expect(document.querySelector(".ui-dtlc__dot")).toHaveAttribute("data-kind", "wait");
    expect(document.querySelector(".ui-dtlc__mark")).toHaveAttribute("data-busy");
  });

  it("lays every touched file on one axis and sums its visible lines", () => {
    render(() => (
      <DiffTimeline agent={agent} context="PR #214" edits={edits} elapsed={60} maxRows={3} />
    ));
    flush();

    expect(document.querySelector(".ui-dtlc__totals")).toHaveTextContent("+62−6across 2 files");
    expect(document.querySelectorAll(".ui-dtlc__path .ui-dtlc__file")).toHaveLength(2);
    expect(rows()).toHaveLength(2);
    expect(document.querySelector(".ui-dtlc__key[data-kind='net'] b")).toHaveTextContent("+56");
    expect(screen.queryByText("Waiting for the first edit…")).toBeNull();
  });

  it("keeps a file row for edits the run has not reached yet", () => {
    render(() => <DiffTimeline agent={agent} edits={edits} elapsed={20} />);
    flush();

    const names = [...document.querySelectorAll(".ui-dtlc__path .ui-dtlc__file")].map(
      (node) => node.textContent,
    );
    expect(names).toEqual(["hero.tsx"]);
    expect(rows()).toHaveLength(2);
    expect(rows()[1]).toHaveAttribute("aria-hidden", "true");
    expect(document.querySelector(".ui-dtlc__count")).toHaveTextContent("+44−2");
    expect(screen.getByText("Done · 1 edit in 0:20")).toBeInTheDocument();
  });

  it("steps through edits with the arrow keys, Home, End and closes with Escape", async () => {
    const user = userEvent.setup();
    render(() => <DiffTimeline agent={agent} edits={edits} elapsed={60} />);
    flush();

    chart().focus();
    await user.keyboard("{ArrowRight}");
    flush();
    expect(tip()).toHaveAttribute("data-open");
    expect(tip()).toHaveTextContent("app/page.tsx");
    expect(tip()).toHaveTextContent("0:46");

    await user.keyboard("{Home}");
    flush();
    expect(tip()).toHaveTextContent("components/hero.tsx");
    expect(tip()).toHaveTextContent("0:12");
    expect(tip()).toHaveTextContent("44");
    expect(tip()).toHaveTextContent("+44");
    expect(tip()).toHaveTextContent("return <h1>New</h1>");

    await user.keyboard("{ArrowRight}");
    flush();
    expect(tip()).toHaveTextContent("0:30");

    await user.keyboard("{End}");
    flush();
    expect(tip()).toHaveTextContent("app/page.tsx");

    await user.keyboard("{Escape}");
    flush();
    expect(tip()).not.toHaveAttribute("data-open");
    expect(tip()).toBeEmptyDOMElement();
  });

  it("announces the file the agent is on while it writes", () => {
    render(() => <DiffTimeline agent={agent} edits={edits} elapsed={31} live />);
    flush();

    const status = document.querySelector(".ui-dtlc__status");
    expect(status).toHaveTextContent("Editing");
    expect(status).toHaveTextContent("components/");
    expect(status).toHaveTextContent("hero.tsx");
    expect(document.querySelector(".ui-dtlc__now")).toBeInTheDocument();
    expect(rows()[1]).not.toHaveAttribute("data-now");
  });

  it("shows a gap message instead of a chart dot when a finished run has no edits", () => {
    render(() => <DiffTimeline agent={agent} edits={[]} maxRows={4} />);
    flush();

    expect(document.querySelector(".ui-dtlc__none")).toHaveTextContent("No files changed");
    expect(document.querySelector(".ui-dtlc__key[data-kind='net'] b")).toHaveTextContent("+0");
    expect(screen.getByText("No edits")).toBeInTheDocument();
    expect(document.querySelector(".ui-dtlc__dot")).toBeNull();
  });

  it("keeps a zero-line edit as a faint bin piece and a binary count", () => {
    render(() => (
      <DiffTimeline
        agent={agent}
        edits={[{ at: 8, file: "README.md", added: 0, removed: 0 }]}
        elapsed={20}
      />
    ));
    flush();

    expect(document.querySelector(".ui-dtlc__piece[data-kind='bin']")).toBeInTheDocument();
    expect(document.querySelector(".ui-dtlc__bin")).toHaveTextContent("binary");
    expect(document.querySelector(".ui-dtlc__count [data-kind='add']")).toBeNull();
  });

  it("scrolls the file list once there are more files than rows", () => {
    const many: DiffEdit[] = Array.from({ length: 4 }, (_, index) => ({
      at: index * 10,
      file: `src/file-${index}.ts`,
      added: index + 1,
      removed: 0,
    }));
    render(() => <DiffTimeline agent={agent} edits={many} elapsed={60} maxRows={2} />);
    flush();

    const scroll = document.querySelector(".ui-dtlc__scroll");
    expect(scroll).toHaveAttribute("data-more");
    expect(scroll).toHaveAttribute("role", "region");
    expect(scroll).toHaveAttribute("aria-label", "Files, 4");
    expect(rows()).toHaveLength(4);
  });

  it("marks a file's edits on the chart baseline while its row is hovered", () => {
    render(() => <DiffTimeline agent={agent} edits={edits} elapsed={60} />);
    flush();

    const row = rows().find((node) => !node.hasAttribute("aria-hidden"));
    if (!row) throw new Error("expected a file row");
    fireEvent.pointerEnter(row);
    flush();
    expect(document.querySelectorAll(".ui-dtlc__pin")).toHaveLength(2);
    expect(row).toHaveAttribute("data-on");
    expect(document.querySelector(".ui-dtlc__files")).toHaveAttribute("data-hover");

    fireEvent.pointerLeave(row);
    flush();
    expect(document.querySelectorAll(".ui-dtlc__pin")).toHaveLength(0);
  });
});
