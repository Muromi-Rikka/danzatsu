import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DecisionTree,
  type Decision,
  type DecisionChoose,
  type DecisionTreeHandle,
} from "./decision-tree";

const decisions: Decision[] = [
  {
    id: "incident",
    question: "Checkout errors jumped to 18% – what should I do?",
    context: "2,140 errors in 12 minutes.",
    agent: "Incident agent",
    model: "Opus 5.5",
    risk: "high",
    options: [
      {
        label: "Roll back to #481",
        pick: true,
        next: {
          question: "Tell customers about it?",
          options: [
            { label: "Post on the status page", pick: true, effects: ["Public · every 15 min"] },
            { label: "Only tell the team", effects: ["#incidents only"] },
          ],
        },
      },
      {
        label: "Ship a hotfix",
        next: {
          question: "Wait for the test run?",
          options: [
            {
              label: "Ship right away",
              effects: [
                [
                  {
                    text: "Skips 1,284 tests",
                    note: "Two failures were flaky.",
                    source: "GitHub · PR #455",
                  },
                ],
              ],
            },
            { label: "After the tests", effects: ["14 min"] },
          ],
        },
      },
      { label: "Turn the flag off", effects: ["New checkout off for 30%"] },
    ],
  },
  {
    id: "status",
    question: "Post a status update?",
    agent: "Comms agent",
    options: [
      { label: "Post now", effects: ["Publishes to the status page"] },
      { label: "Wait for the fix", effects: ["Sends nothing"] },
    ],
  },
];

function root(fixture: ComponentFixture<DecisionTree>): HTMLElement {
  return fixture.nativeElement.querySelector<HTMLElement>(".ui-dctc")!;
}

function mount(
  overrides: Record<string, unknown> = {},
  choose?: DecisionChoose,
): ComponentFixture<DecisionTree> {
  const fixture = TestBed.createComponent(DecisionTree);
  fixture.componentRef.setInput("decisions", decisions);
  if (choose) fixture.componentRef.setInput("onChoose", choose);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  root(fixture).focus();
  return fixture;
}

function button(fixture: ComponentFixture<DecisionTree>, name: string | RegExp): HTMLElement {
  const found = [...root(fixture).querySelectorAll<HTMLElement>("button")].find((element) =>
    typeof name === "string"
      ? element.getAttribute("aria-label") === name || element.textContent?.trim() === name
      : name.test(element.getAttribute("aria-label") ?? element.textContent ?? ""),
  );
  if (!found) throw new Error(`no button matching ${String(name)}`);
  return found;
}

function tooltip(fixture: ComponentFixture<DecisionTree>): HTMLElement | null {
  return root(fixture).querySelector<HTMLElement>("[role=tooltip]");
}

function textbox(fixture: ComponentFixture<DecisionTree>): HTMLTextAreaElement | null {
  return root(fixture).querySelector<HTMLTextAreaElement>("textarea");
}

async function advance(fixture: ComponentFixture<DecisionTree>, ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  fixture.detectChanges();
}

function user() {
  return userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
}

beforeEach(() => {
  TestBed.resetTestingModule();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DecisionTree", () => {
  it("renders the question, branches, pick badge and cycles the flagged note", async () => {
    const fixture = mount();
    const events = user();

    expect(root(fixture).textContent).toContain(
      "Checkout errors jumped to 18% – what should I do?",
    );
    expect(root(fixture).querySelector(".ui-dctc__risk")).toHaveTextContent("High risk");
    expect(root(fixture).querySelector(".ui-dctc__pager")).toHaveAttribute(
      "aria-label",
      "Decision 1 of 2",
    );
    expect(root(fixture).querySelector(".ui-dctc__count")).toHaveTextContent("2 waiting for you");
    expect(root(fixture).querySelectorAll(".ui-dctc__pick").length).toBeGreaterThan(0);
    expect(root(fixture).querySelector("[role=group]")).toHaveAttribute(
      "aria-label",
      "How should the agent go on?",
    );

    await events.keyboard("{f}");
    fixture.detectChanges();
    expect(tooltip(fixture)).toHaveTextContent("Two failures were flaky.");
    expect(tooltip(fixture)).toHaveTextContent("GitHub · PR #455");
    await events.keyboard("{Escape}");
    fixture.detectChanges();
    expect(tooltip(fixture)).toBeNull();
  });

  it("asks the follow-up of a branch, then decides with the chosen sub-option", async () => {
    const events = user();
    const onChoose = vi.fn(() => undefined);
    const first = decisions[0]!;
    const fixture = mount({}, onChoose);

    expect(button(fixture, /Only tell the team/)).toBeDisabled();

    await events.keyboard("1");
    fixture.detectChanges();
    expect(onChoose).not.toHaveBeenCalled();
    expect(button(fixture, /Only tell the team/)).toBeEnabled();
    await events.click(button(fixture, /Only tell the team/));
    fixture.detectChanges();

    expect(onChoose).toHaveBeenCalledWith(first, {
      index: 0,
      option: first.options[0],
      followUp: { index: 1, option: first.options[0]?.next?.options[1] },
    });
    await advance(fixture, 2000);
    expect(root(fixture).querySelector(".ui-dctc__count")).toHaveTextContent("1 waiting for you");
    expect(root(fixture).textContent).toContain("Post a status update?");
    expect(root(fixture).querySelector("[aria-label='Decision 1 of 2']")).toBeNull();
  });

  it("picks a branch without a follow-up with its number key", async () => {
    const events = user();
    const onChoose = vi.fn(() => "ignored");
    const first = decisions[0]!;
    const fixture = mount({}, onChoose);

    await events.keyboard("3");
    fixture.detectChanges();
    expect(onChoose).toHaveBeenCalledWith(first, { index: 2, option: first.options[2] });
    expect(root(fixture).textContent).not.toContain("ignored");
    await advance(fixture, 2000);
    expect(root(fixture).textContent).toContain("Post a status update?");
  });

  it("opens Other on the number after the last branch, sends, and shows the answer", async () => {
    const events = user();
    const onChoose = vi.fn(() => "Rolled back in 40s.");
    const first = decisions[0]!;
    const fixture = mount({}, onChoose);

    await events.keyboard("4");
    fixture.detectChanges();

    const field = textbox(fixture)!;
    expect(field.getAttribute("aria-label")).toContain("Your own instruction");
    await events.type(field, "Turn off just the new cards");
    await events.keyboard("{Enter}");
    fixture.detectChanges();

    expect(onChoose).toHaveBeenCalledWith(first, { other: "Turn off just the new cards" });
    expect(root(fixture).textContent).toContain("Sent to the incident agent");
    await advance(fixture, 800);
    expect(root(fixture).textContent).toContain("Rolled back in 40s.");
    expect(textbox(fixture)).toBeNull();
  });

  it("keeps Other open and inserts a line on Shift+Enter", async () => {
    const events = user();
    const onChoose = vi.fn(() => undefined);
    const fixture = mount({}, onChoose);

    await events.keyboard("4");
    fixture.detectChanges();
    const field = textbox(fixture)!;
    await events.type(field, "Roll back the pod");
    await events.keyboard("{Shift>}{Enter}{/Shift}");
    fixture.detectChanges();

    expect(onChoose).not.toHaveBeenCalled();
    expect(textbox(fixture)).toHaveValue("Roll back the pod\n");
  });

  it("closes Other with Escape", async () => {
    const events = user();
    const fixture = mount();

    await events.click(button(fixture, /Other/));
    fixture.detectChanges();
    expect(textbox(fixture)).not.toBeNull();
    await events.keyboard("{Escape}");
    fixture.detectChanges();
    expect(textbox(fixture)).toBeNull();
  });

  it("keeps a picked follow-up open when Escape is pressed", async () => {
    const events = user();
    const fixture = mount();

    await events.keyboard("1");
    fixture.detectChanges();
    expect(button(fixture, /Only tell the team/)).toBeEnabled();
    await events.keyboard("{Escape}");
    fixture.detectChanges();
    expect(button(fixture, /Only tell the team/)).toBeEnabled();
  });

  it("walks decisions with the arrow keys and J/K", async () => {
    const events = user();
    const fixture = mount();

    await events.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-dctc__pager")).toHaveAttribute(
      "aria-label",
      "Decision 2 of 2",
    );
    expect(root(fixture).textContent).toContain("Post a status update?");
    await events.keyboard("k");
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-dctc__pager")).toHaveAttribute(
      "aria-label",
      "Decision 1 of 2",
    );
    await events.keyboard("{j}");
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-dctc__pager")).toHaveAttribute(
      "aria-label",
      "Decision 2 of 2",
    );
    await events.keyboard("{ArrowLeft}");
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-dctc__pager")).toHaveAttribute(
      "aria-label",
      "Decision 1 of 2",
    );
  });

  it("hides the Other branch when allowOther is false", () => {
    const fixture = mount({ allowOther: false });

    expect(root(fixture).querySelector("button.ui-dctc__other")).toBeNull();
    expect(button(fixture, "Turn the flag off")).toHaveAttribute("aria-keyshortcuts", "3");
  });

  it("shows the all-decided state when there is nothing to decide", () => {
    const fixture = mount({ decisions: [] });

    expect(root(fixture).textContent).toContain("All decided");
    expect(root(fixture).querySelector(".ui-dctc__count")).toHaveTextContent("0 of 0 decided");
  });

  it("exposes the imperative handle", async () => {
    const fixture = mount();
    const tree = fixture.componentInstance as unknown as DecisionTreeHandle;

    tree.hover(0);
    fixture.detectChanges();
    expect(button(fixture, /Roll back to #481/)).toHaveAttribute("data-hot");
    tree.peek(0);
    fixture.detectChanges();
    expect(tooltip(fixture)).toHaveTextContent("Two failures were flaky.");
    tree.peek(null);
    fixture.detectChanges();
    expect(tooltip(fixture)).toBeNull();

    tree.next();
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-dctc__pager")).toHaveAttribute(
      "aria-label",
      "Decision 2 of 2",
    );
    tree.previous();
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-dctc__pager")).toHaveAttribute(
      "aria-label",
      "Decision 1 of 2",
    );
    await vi.advanceTimersByTimeAsync(0);
  });
});
