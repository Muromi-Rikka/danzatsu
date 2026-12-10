import { expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { AiAnswer, answerToPlainText, type AiAnswerProps, type AnswerSource } from ".";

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

function mount(overrides: Partial<AiAnswerProps> = {}) {
  const result = render(() => (
    <AiAnswer
      question="Where should we hold the team offsite?"
      sources={sources}
      answer={ANSWER}
      animate={false}
      {...overrides}
    />
  ));
  flush();
  return result;
}

it("renders the finished answer with bold spans, bullets and citations", async () => {
  mount();
  await screen.findByText(/Answered in/);
  flush();
  expect(screen.getByText("Alfama").getAttribute("data-bold")).toBe("true");
  expect(document.querySelectorAll(".ui-ansc__cite").length).toBe(3);
  expect(
    screen.getByLabelText(
      "Source: Offsite plan – shortlist and budget, Alfama – the oldest district of Lisbon",
    ),
  ).toBeDefined();
  expect(document.querySelector(".ui-ansc__status")?.textContent).toContain("Answered in");
});

it("turns the citation markers into per-source popovers", async () => {
  const user = userEvent.setup();
  mount();
  await screen.findByText(/Answered in/);
  await user.click(document.querySelector(".ui-ansc__cite")!);
  flush();
  const drawer = document.querySelector(".ui-ansc__pop");
  expect(drawer?.getAttribute("role")).toBe("tooltip");
  expect(drawer?.textContent).toContain("Offsite plan – shortlist and budget");
});

it("copies the plain text with the numbered source list", async () => {
  const user = userEvent.setup();
  const onCopy = vi.fn();
  mount({ onCopy });
  await screen.findByText(/Answered in/);
  await user.click(screen.getByLabelText("Copy answer"));
  flush();
  expect(onCopy).toHaveBeenCalledWith(answerToPlainText(ANSWER, sources));
  expect(screen.getByLabelText("Copied")).toBeDefined();
  expect(answerToPlainText(ANSWER, sources)).toContain("Sources:\n[1] Offsite plan");
});

it("collects feedback with a reason", async () => {
  const user = userEvent.setup();
  const onFeedback = vi.fn();
  mount({ onFeedback });
  await screen.findByText(/Answered in/);
  await user.click(screen.getByLabelText("Bad answer"));
  flush();
  // The vote alone stays quiet – the callback fires with the picked reason.
  expect(onFeedback).not.toHaveBeenCalled();
  await user.click(screen.getByText("Wrong source"));
  flush();
  expect(onFeedback).toHaveBeenCalledWith("down", "Wrong source");
  expect(screen.getByText("Thanks for the feedback")).toBeDefined();
});

it("shows follow-ups and switches the question", async () => {
  const user = userEvent.setup();
  const onFollowUp = vi.fn();
  mount({ followUps: ["Compare the houses with the hotel"], onFollowUp });
  await screen.findByText(/Answered in/);
  await user.click(screen.getByRole("button", { name: /Compare the houses/ }));
  flush();
  expect(onFollowUp).toHaveBeenCalledWith("Compare the houses with the hotel");
});

it("shows a stop button while the answer is streaming", () => {
  mount({ streaming: true, speed: 1, animate: true });
  expect(screen.getByRole("button", { name: "Stop" })).toBeDefined();
  expect(document.querySelector(".ui-ansc__actions")).toBeNull();
});

it("reads the empty state after stopping", async () => {
  const user = userEvent.setup();
  mount({ streaming: true, speed: 1, animate: true });
  await user.click(screen.getByRole("button", { name: "Stop" }));
  flush();
  expect(screen.getByText("Stopped before answering.")).toBeDefined();
  expect(screen.getByText("Stopped")).toBeDefined();
});

it("shows the source cards with the rest counter", async () => {
  mount();
  await screen.findByText(/Answered in/);
  flush();
  expect(screen.getByRole("list", { name: "Sources" })).toBeDefined();
  expect(screen.getAllByText(/Notion|Slack|Wikipedia/).length).toBeGreaterThanOrEqual(3);
});
