import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
import { JudgeBracket, type Candidate } from "./judge-bracket";

const CANDIDATES: Candidate[] = [
  { id: "a", name: "Sonnet · warm", meta: "142 words", output: "Subject: Your 14 days start now" },
  { id: "b", name: "GPT-5 · formal", meta: "168 words", output: "Subject: Welcome to your trial" },
  {
    id: "c",
    name: "Gemini · bullets",
    meta: "104 words",
    output: "Subject: 3 steps to your first project",
  },
  {
    id: "d",
    name: "Sonnet · short",
    meta: "96 words",
    output: "Subject: Start your first project",
  },
];

const RESULTS = {
  "0:0": {
    winner: "a",
    scores: [8.1, 7.4] as [number, number],
    reason: "Warmer, and it names the trial length.",
  },
  "0:1": { winner: "d", scores: [7.9, 7.2] as [number, number] },
  "1:0": { winner: "a", scores: [8.4, 8.0] as [number, number], reason: "Shorter and still warm." },
};

describe("JudgeBracket", () => {
  it("describes every match with its round, both contenders and the winner", () => {
    render(JudgeBracket, {
      props: { candidates: CANDIDATES, results: RESULTS, judge: "Claude Opus" },
    });
    expect(
      screen.getByRole("button", {
        name: /Semifinal 1: Sonnet · warm against GPT-5 · formal, Sonnet · warm won/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /Semifinal 2: Gemini · bullets against Sonnet · short, Sonnet · short won/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /Final: Sonnet · warm against Sonnet · short, Sonnet · warm won/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Sonnet · warm wins")).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "4 attempts, judged by Claude Opus" }),
    ).toBeInTheDocument();
  });

  it("opens both answers with scores, reason and the use button on the final", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn<(winner: Candidate) => void>();
    render(JudgeBracket, { props: { candidates: CANDIDATES, results: RESULTS, onPick } });
    await user.click(screen.getByRole("button", { name: /^Final:/ }));
    await nextTick();
    expect(screen.getByText("Shorter and still warm.")).toBeInTheDocument();
    expect(screen.getByText("Subject: Your 14 days start now")).toBeInTheDocument();
    expect(screen.getByText("Subject: Start your first project")).toBeInTheDocument();
    expect(screen.getAllByText("Winner")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Use Sonnet · warm" }));
    expect(onPick).toHaveBeenCalledWith(CANDIDATES[0]);
  });

  it("says a match is being judged and shows the judging badge", () => {
    render(JudgeBracket, {
      props: {
        candidates: CANDIDATES,
        results: { "0:0": { winner: "a" } },
        comparing: "0:1",
        judge: "Claude Opus",
      },
    });
    expect(
      screen.getByRole("button", {
        name: /Semifinal 2: Gemini · bullets against Sonnet · short, being judged/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Judging")).toBeInTheDocument();
    expect(screen.getByText("Claude Opus is comparing…")).toBeInTheDocument();
    expect(screen.getByText("Semifinal 2")).toBeInTheDocument();
    const judged = screen.getByRole("button", { name: /^Semifinal 2:/ });
    expect(judged).toHaveAttribute("data-live");
    expect(judged).toHaveAttribute("aria-pressed", "true");
  });

  it("follows the judging match when the judge moves to the next pair", async () => {
    const mounted = render(JudgeBracket, {
      props: { candidates: CANDIDATES, comparing: "0:0", judge: "Claude Opus" },
    });
    const first = screen.getByRole("button", { name: /^Semifinal 1:/ });
    expect(first).toHaveAttribute("aria-pressed", "true");
    expect(first).toHaveAttribute("data-live");
    expect(screen.getByText("Semifinal 1")).toBeInTheDocument();
    await mounted.rerender({ comparing: "0:1" });
    await nextTick();
    const next = screen.getByRole("button", { name: /^Semifinal 2:/ });
    expect(next).toHaveAttribute("aria-pressed", "true");
    expect(next).toHaveAttribute("data-live");
    expect(first).not.toHaveAttribute("data-live");
    expect(screen.getByText("Semifinal 2")).toBeInTheDocument();
    expect(screen.getByText("Claude Opus is comparing…")).toBeInTheDocument();
  });

  it("moves between matches with the arrow keys and closes the pick with Escape", async () => {
    const user = userEvent.setup();
    const mounted = render(JudgeBracket, {
      props: {
        candidates: CANDIDATES,
        results: { "0:0": RESULTS["0:0"], "0:1": RESULTS["0:1"] },
        comparing: "0:0",
      },
    });
    const container = mounted.container;
    const root = container.querySelector(".ui-jbc");
    const first = screen.getByRole("button", { name: /^Semifinal 1:/ });
    first.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: /^Final:/ })).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("button", { name: /^Semifinal 2:/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    const final = screen.getByRole("button", { name: /^Final:/ });
    expect(final).toHaveFocus();
    await user.keyboard("{Enter}");
    await nextTick();
    expect(final).toHaveAttribute("aria-pressed", "true");
    expect(root).toHaveAttribute("data-picking");
    await user.keyboard("{Escape}");
    await nextTick();
    expect(final).toHaveAttribute("aria-pressed", "false");
    expect(root).not.toHaveAttribute("data-picking");
    expect(final).toHaveFocus();
  });

  it("shows a match's answers on Enter and returns to the judge's pair on Enter again", async () => {
    const user = userEvent.setup();
    render(JudgeBracket, {
      props: { candidates: CANDIDATES, results: { "0:0": RESULTS["0:0"] }, comparing: "0:1" },
    });
    const first = screen.getByRole("button", { name: /^Semifinal 1:/ });
    expect(first).toHaveAttribute("aria-pressed", "false");
    first.focus();
    await user.keyboard("{Enter}");
    await nextTick();
    expect(first).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Warmer, and it names the trial length.")).toBeInTheDocument();
    await user.keyboard("{Enter}");
    await nextTick();
    expect(first).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Semifinal 2")).toBeInTheDocument();
  });

  it("lights the champion's way and puts the cup in the final", () => {
    const mounted = render(JudgeBracket, {
      props: {
        candidates: CANDIDATES,
        results: { "0:0": { winner: "a" }, "0:1": { winner: "d" }, "1:0": { winner: "a" } },
      },
    });
    const container = mounted.container;
    expect(container.querySelectorAll(".ui-jbc__line--path").length).toBeGreaterThan(0);
    expect(container.querySelectorAll(".ui-jbc__cup")).toHaveLength(1);
    expect(container.querySelectorAll(".ui-jbc__slot[data-champ]")).toHaveLength(1);
    expect(container.querySelectorAll(".ui-jbc__won").length).toBeGreaterThan(0);
    expect(container.querySelectorAll(".ui-jbc__slot[data-lost]").length).toBeGreaterThan(0);
  });

  it("renders a bye for a contender without an opponent and keeps it clickable", async () => {
    const user = userEvent.setup();
    const mounted = render(JudgeBracket, {
      props: { candidates: CANDIDATES.slice(0, 3) },
    });
    const container = mounted.container;
    expect(container.querySelectorAll(".ui-jbc__bye")).toHaveLength(1);
    expect(screen.getByText("No opponent")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /Semifinal 2: Gemini · bullets moves on without an opponent/,
      }),
    ).not.toBeDisabled();
    const bye = screen.getByRole("button", { name: /^Semifinal 2:/ });
    await user.click(bye);
    await nextTick();
    expect(bye).toHaveAttribute("aria-pressed", "true");
  });

  it("disables only a match with no contenders at all", () => {
    render(JudgeBracket, { props: { candidates: CANDIDATES } });
    expect(screen.getByRole("button", { name: /^Final:/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Semifinal 1:/ })).not.toBeDisabled();
  });

  it("enables and opens a partially filled match while the other side is undecided", async () => {
    const user = userEvent.setup();
    render(JudgeBracket, {
      props: { candidates: CANDIDATES, results: { "0:0": { winner: "a" } } },
    });
    const final = screen.getByRole("button", { name: /^Final:/ });
    expect(final).not.toBeDisabled();
    await user.click(final);
    await nextTick();
    expect(final).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Waits for the round before.")).toBeInTheDocument();
  });

  it("keeps the panel mounted when the judge moves to the next pair", async () => {
    const mounted = render(JudgeBracket, {
      props: { candidates: CANDIDATES, results: {}, comparing: "0:0" },
    });
    const container = mounted.container;
    const panel = container.querySelector(".ui-jbc__panel");
    const inner = container.querySelector(".ui-jbc__panel-in");
    await mounted.rerender({ results: RESULTS, comparing: "0:1" });
    await nextTick();
    expect(container.querySelector(".ui-jbc__panel")).toBe(panel);
    expect(container.querySelector(".ui-jbc__panel-in")).toBe(inner);
  });

  it("turns the bracket into a list per round when the rounds do not fit", async () => {
    const rect = {
      width: 300,
      height: 0,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect;
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(rect);
    try {
      const mounted = render(JudgeBracket, { props: { candidates: CANDIDATES } });
      const container = mounted.container;
      await nextTick();
      expect(container.querySelector(".ui-jbc")).toHaveAttribute("data-narrow");
      expect(container.querySelectorAll(".ui-jbc__list")).toHaveLength(2);
      expect(container.querySelectorAll(".ui-jbc__list-name")).toHaveLength(2);
      expect(container.querySelectorAll(".ui-jbc__match--row")).toHaveLength(3);
      expect(container.querySelector(".ui-jbc__lines")).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});
