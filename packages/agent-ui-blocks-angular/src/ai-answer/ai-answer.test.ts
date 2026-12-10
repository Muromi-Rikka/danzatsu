import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AiAnswer, answerToPlainText, type AnswerSource } from "./ai-answer";

const sources: AnswerSource[] = [
  { name: "Notion", title: "Offsite plan – shortlist and budget", href: "https://www.notion.so" },
  { name: "Slack", title: "#team-offsite – who can make which dates", href: "https://slack.com" },
  {
    name: "Wikipedia",
    title: "Alfama – the oldest district of Lisbon",
    href: "https://en.wikipedia.org/wiki/Alfama",
  },
];

const ANSWER = `**Alfama** is the best fit: walkable and inside the budget [1][3].

- **Dates:** 14–16 May works for everyone [2].
- **Stay:** two linked houses come to €2,880 [1].`;

function mount(overrides: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(AiAnswer);
  fixture.componentRef.setInput("sources", sources);
  fixture.componentRef.setInput("answer", ANSWER);
  fixture.componentRef.setInput("animate", false);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

const text = (fixture: ReturnType<typeof mount>): string =>
  (fixture.nativeElement as HTMLElement).textContent ?? "";

describe("AiAnswer", () => {
  it("renders the finished answer with bold spans, bullets and citations", async () => {
    const fixture = mount({ question: "Where should we hold the team offsite?" });
    await fixture.whenStable();
    fixture.detectChanges();
    const bold = fixture.nativeElement.querySelector(".ui-ansc__w[data-bold='true']");
    expect(bold.textContent.trim()).toBe("Alfama");
    expect(fixture.nativeElement.querySelectorAll(".ui-ansc__cite").length).toBe(3);
    const cite = fixture.nativeElement.querySelector(".ui-ansc__cite");
    expect(cite.getAttribute("aria-label")).toContain(
      "Source: Offsite plan – shortlist and budget, Alfama – the oldest district of Lisbon",
    );
    expect(fixture.nativeElement.querySelector(".ui-ansc__status").textContent).toContain(
      "Answered in",
    );
  });

  it("turns the citation markers into per-source popovers", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await fixture.whenStable();
    fixture.detectChanges();
    await user.click(fixture.nativeElement.querySelector(".ui-ansc__cite"));
    fixture.detectChanges();
    const drawer = fixture.nativeElement.querySelector(".ui-ansc__pop");
    expect(drawer?.getAttribute("role")).toBe("tooltip");
    expect(drawer?.textContent).toContain("Offsite plan – shortlist and budget");
  });

  it("copies the plain text with the numbered source list", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const onCopy = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onCopy.subscribe(onCopy);
    await fixture.whenStable();
    fixture.detectChanges();
    await user.click(fixture.nativeElement.querySelector("button[aria-label='Copy answer']"));
    expect(onCopy).toHaveBeenCalledWith(answerToPlainText(ANSWER, sources));
    expect(fixture.nativeElement.querySelector("[aria-label='Copied']")).not.toBeNull();
    expect(answerToPlainText(ANSWER, sources)).toContain("Sources:\n[1] Offsite plan");
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("collects feedback with a reason", async () => {
    const user = userEvent.setup();
    const onFeedback = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onFeedback.subscribe(onFeedback);
    await fixture.whenStable();
    fixture.detectChanges();
    await user.click(fixture.nativeElement.querySelector("button[aria-label='Bad answer']"));
    expect(onFeedback).not.toHaveBeenCalled();
    const reason = [...fixture.nativeElement.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Wrong source"),
    ) as HTMLButtonElement;
    await user.click(reason);
    expect(onFeedback).toHaveBeenCalledWith({ kind: "down", reason: "Wrong source" });
    expect(text(fixture)).toContain("Thanks for the feedback");
  });

  it("shows follow-ups and switches the question", async () => {
    const user = userEvent.setup();
    const onFollowUp = vi.fn();
    const fixture = mount({ followUps: ["Compare the houses with the hotel"] });
    fixture.componentInstance.onFollowUp.subscribe(onFollowUp);
    await fixture.whenStable();
    fixture.detectChanges();
    const follow = [...fixture.nativeElement.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Compare the houses"),
    ) as HTMLButtonElement;
    await user.click(follow);
    expect(onFollowUp).toHaveBeenCalledWith("Compare the houses with the hotel");
  });

  it("shows a stop button while the answer is streaming", () => {
    const fixture = mount({ streaming: true, speed: 1, animate: true });
    expect(
      fixture.nativeElement.querySelector("[aria-label='Stop']") ?? text(fixture),
    ).toBeTruthy();
    expect(
      [...fixture.nativeElement.querySelectorAll("button")].some(
        (button) => button.textContent?.trim() === "Stop",
      ),
    ).toBe(true);
    expect(fixture.nativeElement.querySelector(".ui-ansc__actions")).toBeNull();
  });

  it("reads the empty state after stopping", async () => {
    const user = userEvent.setup();
    const fixture = mount({ streaming: true, speed: 1, animate: true });
    const stop = [...fixture.nativeElement.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Stop",
    ) as HTMLButtonElement;
    await user.click(stop);
    fixture.detectChanges();
    expect(text(fixture)).toContain("Stopped before answering.");
    expect(fixture.nativeElement.querySelector(".ui-ansc__status").textContent).toContain(
      "Stopped",
    );
  });

  it("shows the source cards with the rest counter", async () => {
    const fixture = mount();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector("[role='list'][aria-label='Sources']"),
    ).not.toBeNull();
    expect(text(fixture)).toMatch(/Notion|Slack|Wikipedia/);
  });
});
