import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  DecisionCard,
  type Decision,
  type DecisionAnswer,
  type DecisionEvent,
} from "./decision-card";

const QUESTION = "Which queue should the ingest service use?";

const OPTIONS: NonNullable<Decision["options"]> = [
  { id: "kafka", title: "Kafka", summary: "A durable log", recommended: true },
  { id: "sqs", title: "SQS", summary: "Managed" },
  { id: "pg", title: "Postgres queue", summary: "Already yours" },
  { id: "nats", title: "NATS JetStream", summary: "Light, with replay" },
];

const DECISIONS: Decision[] = [
  { id: "queue", task: "Ingest pipeline", question: QUESTION, options: OPTIONS },
  {
    id: "deploy",
    question: "Can I drop the old ingest worker?",
    kind: "approval",
    facts: [
      { label: "Files", value: "12" },
      { label: "Traffic", value: "0.4%" },
    ],
  },
  {
    id: "preview",
    question: "Which preview should the queue page use?",
    kind: "pick",
    options: [
      {
        id: "rows",
        title: "Rows",
        summary: "One line an event",
        recommended: true,
        blocks: ["head", "row"],
      },
      { id: "grid", title: "Grid", summary: "Cards side by side", blocks: ["head", "card"] },
      { id: "log", title: "Log", summary: "A tail of the events" },
    ],
  },
];

function create(
  decisions: Decision[] = DECISIONS,
  inputs: Record<string, unknown> = {},
): ComponentFixture<DecisionCard> {
  const fixture = TestBed.createComponent(DecisionCard);
  fixture.componentRef.setInput("decisions", decisions);
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function button(root: HTMLElement, text: string): HTMLElement | undefined {
  return [...root.querySelectorAll("button")].find(
    (item) =>
      (item.textContent ?? "").trim().includes(text) ||
      (item.getAttribute("aria-label") ?? "").includes(text),
  );
}

describe("DecisionCard", () => {
  it("renders the card: head, rows, own field and pager", () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector(".ui-dcc")).toHaveAttribute("data-mode", "full");
    expect(root.querySelector(".ui-dcc > .ui-dcc__sr")).toHaveAttribute("aria-live", "polite");
    expect(root.querySelector(".ui-dcc__wrap .ui-dcc__inner")).toBeTruthy();

    const box = root.querySelector(".ui-dcc__box")!;
    expect(box).toHaveAttribute("role", "group");
    const labelledBy = box.getAttribute("aria-labelledby")!;
    expect(root.querySelector("#" + labelledBy)?.textContent).toContain(QUESTION);

    const list = root.querySelector(".ui-dcc__rows")!;
    expect(list).toHaveAttribute("role", "listbox");
    expect(root.querySelector(".ui-dcc__badge")?.textContent).toContain("Needs you");
    expect(root.querySelector(".ui-dcc__task")?.textContent).toContain("Ingest pipeline");
    expect(root.querySelector(".ui-dcc__count")?.textContent).toContain("1 of 3");
    expect(root.querySelectorAll('[role="option"]')).toHaveLength(4);
    expect(root.querySelector('[role="option"]')).toHaveAttribute("data-row", "0");
    expect(root.querySelector('[role="option"]')).toHaveAttribute("aria-keyshortcuts", "1");
    expect(root.querySelectorAll('[role="option"]')[1]).toHaveAttribute("tabindex", "-1");
    expect(root.querySelector(".ui-dcc__tag--row")?.textContent).toContain("Recommended");
    expect(button(root, "Later")).toHaveAttribute("aria-keyshortcuts", "Escape");
  });

  it("answers with the number key and reports the option", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const decided: DecisionEvent[] = [];
    fixture.componentInstance.onDecide.subscribe((event) => decided.push(event));

    await user.keyboard("2");
    fixture.detectChanges();

    expect(decided).toHaveLength(1);
    expect(decided[0]?.id).toBe("queue");
    expect(decided[0]?.answer).toEqual({ option: OPTIONS[1] });
    expect(root.querySelector('[role="status"]')?.textContent).toContain("SQS");
  });

  it("keeps the listbox to one tab stop that moves with the arrows", async () => {
    const user = userEvent.setup();
    const fixture = create([DECISIONS[0]!]);
    const root = fixture.nativeElement as HTMLElement;

    await user.tab();
    expect(button(root, "Later")).toHaveFocus();
    await user.tab();
    expect(root.querySelector('[role="option"]')).toHaveFocus();
    expect(root.querySelector('[role="option"]')).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{ArrowDown}");
    expect(root.querySelectorAll('[role="option"]')[1]).toHaveFocus();
    await user.keyboard("{End}");
    expect(root.querySelectorAll('[role="option"]')[3]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(root.querySelector('[role="option"]')).toHaveFocus();
  });

  it("drops from the last row into the field and back up from an empty field", async () => {
    const user = userEvent.setup();
    const fixture = create([DECISIONS[0]!]);
    const root = fixture.nativeElement as HTMLElement;
    const field = root.querySelector<HTMLInputElement>(".ui-dcc__input")!;

    await user.tab();
    await user.keyboard("{End}");
    await user.keyboard("{ArrowDown}");
    expect(field).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(root.querySelectorAll('[role="option"]')[3]).toHaveFocus();
  });

  it("routes the number past the last row into the field", async () => {
    const user = userEvent.setup();
    const fixture = create([DECISIONS[0]!]);
    const root = fixture.nativeElement as HTMLElement;
    const field = root.querySelector<HTMLInputElement>(".ui-dcc__input")!;

    await user.keyboard("5");
    expect(field).toHaveFocus();
    expect(field.value).toBe("");

    await user.keyboard("5");
    fixture.detectChanges();
    expect(field.value).toBe("5");
  });

  it("sends your own words from the field", async () => {
    const user = userEvent.setup();
    const fixture = create([DECISIONS[0]!]);
    const root = fixture.nativeElement as HTMLElement;
    const field = root.querySelector<HTMLInputElement>(".ui-dcc__input")!;
    const decided: DecisionEvent[] = [];
    fixture.componentInstance.onDecide.subscribe((event) => decided.push(event));

    await user.click(field);
    await user.keyboard("Use the outbox table{Enter}");
    fixture.detectChanges();

    expect(decided).toEqual([{ id: "queue", answer: { text: "Use the outbox table" } }]);
  });

  it("shows the send button only once the field holds words", async () => {
    const user = userEvent.setup();
    const fixture = create([DECISIONS[0]!]);
    const root = fixture.nativeElement as HTMLElement;
    const send = root.querySelector(".ui-dcc__send")!;

    expect(send).toHaveAttribute("aria-disabled", "true");
    expect(send).not.toHaveAttribute("data-shown");

    await user.type(root.querySelector<HTMLInputElement>(".ui-dcc__input")!, "x");
    fixture.detectChanges();
    expect(root.querySelector(".ui-dcc__send")).toHaveAttribute("data-shown", "true");
    expect(send).toHaveAttribute("aria-disabled", "false");
  });

  it("answers with the focused row on Enter and Space", async () => {
    const user = userEvent.setup();
    const first = create([DECISIONS[0]!]);
    const firstRoot = first.nativeElement as HTMLElement;
    const decided: DecisionAnswer[] = [];
    first.componentInstance.onDecide.subscribe((event) => decided.push(event.answer));

    await user.tab();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");
    expect(decided.at(-1)).toEqual({ option: OPTIONS[1] });

    const second = create([DECISIONS[0]!]);
    const secondRoot = second.nativeElement as HTMLElement;
    const messages: DecisionAnswer[] = [];
    second.componentInstance.onDecide.subscribe((event) => messages.push(event.answer));
    await user.tab();
    await user.keyboard(" ");
    expect(messages.at(-1)).toEqual({ option: OPTIONS[0] });
    expect(secondRoot.querySelector(".ui-dcc")).toBeTruthy();
    expect(firstRoot.querySelector(".ui-dcc")).toBeTruthy();
  });

  it("pages through the decisions and keeps the focus on the pager", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const next = button(root, "Next decision")!;

    await user.click(next);
    fixture.detectChanges();
    expect(root.querySelector(".ui-dcc__count")?.textContent).toContain("2 of 3");
    expect(next).toHaveFocus();
    expect(root.querySelector(".ui-dcc__q")?.textContent).toContain(
      "Can I drop the old ingest worker?",
    );

    await user.click(button(root, "Previous decision")!);
    fixture.detectChanges();
    expect(root.querySelector(".ui-dcc__count")?.textContent).toContain("1 of 3");
  });

  it("folds to one line on Escape, reports Later and unfolds from Show", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const later: string[] = [];
    fixture.componentInstance.onLater.subscribe((id) => later.push(id));

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    await fixture.whenStable();
    expect(later).toEqual(["queue"]);
    expect(root.querySelector(".ui-dcc__box")).toHaveClass("ui-dcc__box--min");
    expect(root.querySelector(".ui-dcc__badge")?.textContent).toContain("Needs you");
    expect(root.querySelector(".ui-dcc__task")?.textContent).toContain("3 decisions waiting");

    const show = button(root, "Show")!;
    expect(root.querySelector(".ui-dcc")).toHaveAttribute("data-mode", "min");
    expect(show).toHaveFocus();
    await user.click(show);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector(".ui-dcc__rows")).toBeTruthy();
    expect(root.querySelector('[role="option"]')).toHaveFocus();
  });

  it("starts folded and counts what waits", () => {
    const fixture = create(DECISIONS, { defaultFolded: true });
    const root = fixture.nativeElement as HTMLElement;

    expect(button(root, "Show")).toBeTruthy();
    expect(root.textContent).toContain("3 decisions waiting");
  });

  it("renders an approval with its facts, Approve and Decline as rows", async () => {
    const user = userEvent.setup();
    const fixture = create([DECISIONS[1]!]);
    const root = fixture.nativeElement as HTMLElement;
    const decided: DecisionEvent[] = [];
    fixture.componentInstance.onDecide.subscribe((event) => decided.push(event));

    expect(root.querySelector("dl.ui-dcc__facts")).toBeTruthy();
    expect(root.textContent).toContain("Files");
    expect(root.textContent).toContain("0.4%");
    expect(root.querySelectorAll('[role="option"]')[0]).toHaveAttribute("aria-keyshortcuts", "1");
    expect(root.querySelectorAll('[role="option"]')[1]).toHaveAttribute("aria-keyshortcuts", "2");

    await user.keyboard("2");
    fixture.detectChanges();
    expect(decided).toEqual([{ id: "deploy", answer: "decline" }]);
  });

  it("renders a pick as tiles with the frame, a wire and a tile tag", async () => {
    const user = userEvent.setup();
    const fixture = create([DECISIONS[2]!]);
    const root = fixture.nativeElement as HTMLElement;
    const decided: DecisionEvent[] = [];
    fixture.componentInstance.onDecide.subscribe((event) => decided.push(event));

    const list = root.querySelector(".ui-dcc__tiles")!;
    expect(list).toHaveClass("ui-dcc__tiles");
    expect(list).toHaveAttribute("aria-orientation", "horizontal");
    expect((list as HTMLElement).style.getPropertyValue("--ui-dcc-cols")).toBe("3");
    expect(root.querySelectorAll(".ui-dcc__tile")).toHaveLength(3);
    expect(root.querySelector(".ui-dcc__tile .ui-dcc__frame .ui-dcc__wire")).toBeTruthy();
    expect(root.querySelector(".ui-dcc__wire [data-tone='ink']")).toBeTruthy();
    expect(root.querySelector(".ui-dcc__tag--tile")).toBeTruthy();

    await user.tab();
    await user.tab();
    expect(root.querySelector('[role="option"]')).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(root.querySelectorAll('[role="option"]')[1]).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    await user.keyboard("{Enter}");
    expect(decided.at(-1)).toEqual({
      id: "preview",
      answer: { option: DECISIONS[2]?.options?.[0] },
    });
  });

  it("pulses once and focuses the selected row when revealed", async () => {
    const fixture = create(DECISIONS, { reveal: 1 });
    const root = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector(".ui-dcc__box")).toHaveAttribute("data-pulse", "true");
    });
    await vi.waitFor(async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      expect(root.querySelector('[role="option"]')).toHaveFocus();
    });
  });

  it("folds away once the last decision is answered", async () => {
    const user = userEvent.setup();
    const fixture = create([DECISIONS[0]!]);
    const root = fixture.nativeElement as HTMLElement;

    await user.keyboard("1");
    fixture.detectChanges();
    expect(root.querySelector(".ui-dcc")).toHaveAttribute("data-mode", "none");
    expect(root.querySelector('[role="group"]')).toBeNull();
    expect(root.querySelector('[role="status"]')?.textContent).toContain("Nothing else waits");
  });

  it("keeps a decision the props still hold out of the card until it is dropped", async () => {
    const user = userEvent.setup();
    const fixture = create([DECISIONS[0]!]);
    const root = fixture.nativeElement as HTMLElement;

    await user.keyboard("1");
    fixture.detectChanges();
    expect(root.querySelector('[role="listbox"]')).toBeNull();

    fixture.componentRef.setInput("decisions", DECISIONS);
    fixture.detectChanges();
    expect(root.querySelector(".ui-dcc__q")?.textContent).toContain(
      "Can I drop the old ingest worker?",
    );
  });
});
