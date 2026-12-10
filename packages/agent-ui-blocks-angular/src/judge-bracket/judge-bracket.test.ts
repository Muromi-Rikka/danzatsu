import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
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

function create(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(JudgeBracket);
  fixture.componentRef.setInput("candidates", CANDIDATES);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

function button(host: HTMLElement, key: string): HTMLElement {
  return host.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
}

describe("JudgeBracket", () => {
  it("describes every match with its round, both contenders and the winner", () => {
    const fixture = create({ results: RESULTS, judge: "Claude Opus" });
    const host = fixture.nativeElement as HTMLElement;
    const matches = host.querySelectorAll<HTMLElement>(".ui-jbc__match");
    expect(matches.length).toBe(3);
    expect(matches[0]?.getAttribute("aria-label")).toContain(
      "Semifinal 1: Sonnet · warm against GPT-5 · formal, Sonnet · warm won",
    );
    expect(matches[1]?.getAttribute("aria-label")).toContain(
      "Semifinal 2: Gemini · bullets against Sonnet · short, Sonnet · short won",
    );
    expect(matches[2]?.getAttribute("aria-label")).toContain(
      "Final: Sonnet · warm against Sonnet · short, Sonnet · warm won",
    );
    expect(host.textContent).toContain("Sonnet · warm wins");
    expect(host.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe(
      "4 attempts, judged by Claude Opus",
    );
  });

  it("opens both answers with scores, reason and the use button on the final", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn<(winner: Candidate) => void>();
    const fixture = create({ results: RESULTS });
    fixture.componentInstance.onPick.subscribe(onPick);
    const host = fixture.nativeElement as HTMLElement;

    await user.click(button(host, "1:0"));
    fixture.detectChanges();
    expect(host.textContent).toContain("Shorter and still warm.");
    expect(host.textContent).toContain("Subject: Your 14 days start now");
    expect(host.textContent).toContain("Subject: Start your first project");
    expect(host.querySelectorAll(".ui-jbc__badge")).toHaveLength(1);

    const use = [...host.querySelectorAll<HTMLElement>("button")].find(
      (entry) => entry.textContent?.trim() === "Use Sonnet · warm",
    );
    await user.click(use!);
    expect(onPick).toHaveBeenCalledWith(CANDIDATES[0]);
  });

  it("says a match is being judged and shows the judging badge", () => {
    const fixture = create({
      results: { "0:0": { winner: "a" } },
      comparing: "0:1",
      judge: "Claude Opus",
    });
    const host = fixture.nativeElement as HTMLElement;
    expect(button(host, "0:1").getAttribute("aria-label")).toContain("being judged");
    expect(host.textContent).toContain("Judging");
    expect(host.textContent).toContain("Claude Opus is comparing…");
    expect(host.textContent).toContain("Semifinal 2");
    expect(button(host, "0:1").hasAttribute("data-live")).toBe(true);
    expect(button(host, "0:1").getAttribute("aria-pressed")).toBe("true");
  });

  it("follows the judging match when the judge moves to the next pair", () => {
    const fixture = create({ comparing: "0:0", judge: "Claude Opus" });
    const host = fixture.nativeElement as HTMLElement;
    const first = button(host, "0:0");
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(first.hasAttribute("data-live")).toBe(true);
    expect(host.textContent).toContain("Semifinal 1");

    fixture.componentRef.setInput("comparing", "0:1");
    fixture.detectChanges();
    const next = button(host, "0:1");
    expect(next.getAttribute("aria-pressed")).toBe("true");
    expect(next.hasAttribute("data-live")).toBe(true);
    expect(first.hasAttribute("data-live")).toBe(false);
    expect(host.textContent).toContain("Semifinal 2");
    expect(host.textContent).toContain("Claude Opus is comparing…");
  });

  it("keeps the panel mounted when the judge moves to the next pair", () => {
    const fixture = create({ results: {}, comparing: "0:0" });
    const host = fixture.nativeElement as HTMLElement;
    const panel = host.querySelector(".ui-jbc__panel");
    const inner = host.querySelector(".ui-jbc__panel-in");
    expect(panel).not.toBeNull();
    fixture.componentRef.setInput("results", RESULTS);
    fixture.componentRef.setInput("comparing", "0:1");
    fixture.detectChanges();
    expect(host.querySelector(".ui-jbc__panel")).toBe(panel);
    expect(host.querySelector(".ui-jbc__panel-in")).toBe(inner);
  });

  it("moves between matches with the arrow keys and closes the pick with Escape", async () => {
    const user = userEvent.setup();
    const fixture = create({
      results: { "0:0": RESULTS["0:0"], "0:1": RESULTS["0:1"] },
      comparing: "0:0",
    });
    const host = fixture.nativeElement as HTMLElement;
    const root = host.querySelector(".ui-jbc")!;
    const first = button(host, "0:0");
    first.focus();
    await user.keyboard("{ArrowRight}");
    expect(button(host, "1:0")).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(button(host, "0:1")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    const final = button(host, "1:0");
    expect(final).toHaveFocus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(final.getAttribute("aria-pressed")).toBe("true");
    expect(root.hasAttribute("data-picking")).toBe(true);
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(final.getAttribute("aria-pressed")).toBe("false");
    expect(root.hasAttribute("data-picking")).toBe(false);
    expect(final).toHaveFocus();
  });

  it("shows a match's answers on Enter and returns to the judge's pair on Enter again", async () => {
    const user = userEvent.setup();
    const fixture = create({ results: { "0:0": RESULTS["0:0"] }, comparing: "0:1" });
    const host = fixture.nativeElement as HTMLElement;
    const first = button(host, "0:0");
    expect(first.getAttribute("aria-pressed")).toBe("false");
    first.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(host.textContent).toContain("Warmer, and it names the trial length.");
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(first.getAttribute("aria-pressed")).toBe("false");
    expect(host.textContent).toContain("Semifinal 2");
  });

  it("lights the champion's way and puts the cup in the final", () => {
    const fixture = create({
      results: { "0:0": { winner: "a" }, "0:1": { winner: "d" }, "1:0": { winner: "a" } },
    });
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll(".ui-jbc__line--path").length).toBeGreaterThan(0);
    expect(host.querySelectorAll(".ui-jbc__cup")).toHaveLength(1);
    expect(host.querySelectorAll(".ui-jbc__slot[data-champ]")).toHaveLength(1);
    expect(host.querySelectorAll(".ui-jbc__won").length).toBeGreaterThan(0);
    expect(host.querySelectorAll(".ui-jbc__slot[data-lost]").length).toBeGreaterThan(0);
  });

  it("renders a bye for a contender without an opponent and keeps it clickable", async () => {
    const user = userEvent.setup();
    const fixture = create({ candidates: CANDIDATES.slice(0, 3) });
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll(".ui-jbc__bye")).toHaveLength(1);
    expect(host.textContent).toContain("No opponent");
    expect(button(host, "0:1").getAttribute("aria-label")).toContain(
      "Semifinal 2: Gemini · bullets moves on without an opponent",
    );
    expect(button(host, "0:1")).not.toBeDisabled();
    await user.click(button(host, "0:1"));
    fixture.detectChanges();
    expect(button(host, "0:1").getAttribute("aria-pressed")).toBe("true");
  });

  it("disables only a match with no contenders at all", () => {
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    expect(button(host, "1:0")).toBeDisabled();
    expect(button(host, "0:0")).not.toBeDisabled();
  });

  it("enables and opens a partially filled match while the other side is undecided", async () => {
    const user = userEvent.setup();
    const fixture = create({ results: { "0:0": { winner: "a" } } });
    const host = fixture.nativeElement as HTMLElement;
    const final = button(host, "1:0");
    expect(final).not.toBeDisabled();
    await user.click(final);
    fixture.detectChanges();
    expect(final.getAttribute("aria-pressed")).toBe("true");
    expect(host.textContent).toContain("Waits for the round before.");
  });

  it("turns the bracket into a list per round when the rounds do not fit", () => {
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
      const fixture = create();
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector(".ui-jbc")?.hasAttribute("data-narrow")).toBe(true);
      expect(host.querySelectorAll(".ui-jbc__list")).toHaveLength(2);
      expect(host.querySelectorAll(".ui-jbc__list-name")).toHaveLength(2);
      expect(host.querySelectorAll(".ui-jbc__match--row")).toHaveLength(3);
      expect(host.querySelector(".ui-jbc__lines")).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});
