import { flush } from "solid-js";
import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithProps } from "../test-utils";
import { DecisionCard, type Decision } from "./decision-card";

const QUESTION = "Which queue should the ingest service use?";

const options: Decision["options"] = [
  { id: "kafka", title: "Kafka", summary: "A durable log", recommended: true },
  { id: "sqs", title: "SQS", summary: "Managed" },
  { id: "pg", title: "Postgres queue", summary: "Already yours" },
  { id: "nats", title: "NATS JetStream", summary: "Light, with replay" },
];

const decisions: Decision[] = [
  { id: "queue", task: "Ingest pipeline", question: QUESTION, options },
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

describe("DecisionCard", () => {
  it("renders the card: head, rows, own field and pager", () => {
    const { container } = render(() => <DecisionCard decisions={decisions} />);

    expect(container.querySelector(".ui-dcc")).toBeInTheDocument();
    expect(container.querySelector(".ui-dcc")).toHaveAttribute("data-mode", "full");
    expect(container.querySelector(".ui-dcc > .ui-dcc__sr")).toHaveAttribute("aria-live", "polite");
    expect(container.querySelector(".ui-dcc__wrap .ui-dcc__inner")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: QUESTION })).toHaveClass("ui-dcc__box");
    expect(screen.getByRole("listbox", { name: QUESTION })).toHaveClass("ui-dcc__rows");
    expect(screen.getByText("Needs you")).toHaveClass("ui-dcc__badge");
    expect(screen.getByText("Ingest pipeline")).toHaveClass("ui-dcc__task");
    expect(screen.getByText("1 of 3")).toHaveClass("ui-dcc__num", "ui-dcc__count");
    expect(screen.getAllByRole("option")).toHaveLength(4);
    expect(screen.getByRole("option", { name: /Kafka/ })).toHaveAttribute("data-row", "0");
    expect(screen.getByRole("option", { name: /Kafka/ })).toHaveAttribute("aria-keyshortcuts", "1");
    expect(screen.getByRole("option", { name: /SQS/ })).toHaveAttribute("tabindex", "-1");
    expect(screen.getByText("Recommended")).toHaveClass("ui-dcc__tag", "ui-dcc__tag--row");
    expect(screen.getByRole("button", { name: "Later" })).toHaveAttribute(
      "aria-keyshortcuts",
      "Escape",
    );
  });

  it("answers with the number key and reports the option", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    render(() => <DecisionCard decisions={decisions} onDecide={onDecide} />);

    await user.keyboard("2");
    flush();

    expect(onDecide).toHaveBeenCalledTimes(1);
    expect(onDecide.mock.calls[0]?.[0]).toBe("queue");
    expect(onDecide.mock.calls[0]?.[1]).toEqual({ option: options?.[1] });
    expect(screen.getByRole("status")).toHaveTextContent("SQS");
  });

  it("keeps the listbox to one tab stop that moves with the arrows", async () => {
    const user = userEvent.setup();
    render(() => <DecisionCard decisions={[decisions[0]!]} />);

    await user.tab();
    flush();
    expect(screen.getByRole("button", { name: "Later" })).toHaveFocus();
    await user.tab();
    flush();
    expect(screen.getByRole("option", { name: /Kafka/ })).toHaveFocus();
    expect(screen.getByRole("option", { name: /Kafka/ })).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{ArrowDown}");
    flush();
    expect(screen.getByRole("option", { name: /SQS/ })).toHaveFocus();
    await user.keyboard("{End}");
    flush();
    expect(screen.getByRole("option", { name: /NATS/ })).toHaveFocus();
    await user.keyboard("{Home}");
    flush();
    expect(screen.getByRole("option", { name: /Kafka/ })).toHaveFocus();
  });

  it("drops from the last row into the field and back up from an empty field", async () => {
    const user = userEvent.setup();
    render(() => <DecisionCard decisions={[decisions[0]!]} />);
    const field = screen.getByRole("textbox", { name: `Something else: ${QUESTION}` });

    await user.tab();
    await user.keyboard("{End}");
    await user.keyboard("{ArrowDown}");
    flush();
    expect(field).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    flush();
    expect(screen.getByRole("option", { name: /NATS/ })).toHaveFocus();
  });

  it("routes the number past the last row into the field", async () => {
    const user = userEvent.setup();
    render(() => <DecisionCard decisions={[decisions[0]!]} />);
    const field = screen.getByRole("textbox", { name: `Something else: ${QUESTION}` });

    await user.keyboard("5");
    flush();
    expect(field).toHaveFocus();
    expect(field).toHaveValue("");

    await user.keyboard("5");
    flush();
    expect(field).toHaveValue("5");
  });

  it("sends your own words from the field", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    render(() => <DecisionCard decisions={[decisions[0]!]} onDecide={onDecide} />);
    const field = screen.getByRole("textbox", { name: `Something else: ${QUESTION}` });

    await user.click(field);
    await user.keyboard("Use the outbox table{Enter}");
    flush();

    expect(onDecide).toHaveBeenCalledWith("queue", { text: "Use the outbox table" });
  });

  it("shows the send button only once the field holds words", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <DecisionCard decisions={[decisions[0]!]} />);
    const send = screen.getByRole("button", { name: "Send" });

    expect(send).toHaveAttribute("aria-disabled", "true");
    expect(send).not.toHaveAttribute("data-shown");

    await user.type(screen.getByRole("textbox", { name: `Something else: ${QUESTION}` }), "x");
    flush();
    expect(container.querySelector(".ui-dcc__send")).toHaveAttribute("data-shown", "true");
    expect(send).toHaveAttribute("aria-disabled", "false");
  });

  it("answers with the focused row on Enter and Space", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    const { unmount } = render(() => (
      <DecisionCard decisions={[decisions[0]!]} onDecide={onDecide} />
    ));

    await user.tab();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");
    flush();
    expect(onDecide).toHaveBeenLastCalledWith("queue", { option: options?.[1] });
    unmount();

    render(() => <DecisionCard decisions={[decisions[0]!]} onDecide={onDecide} />);
    await user.tab();
    await user.keyboard(" ");
    flush();
    expect(onDecide).toHaveBeenLastCalledWith("queue", { option: options?.[0] });
  });

  it("pages through the decisions and keeps the focus on the pager", async () => {
    const user = userEvent.setup();
    render(() => <DecisionCard decisions={decisions} />);
    const next = screen.getByRole("button", { name: "Next decision" });

    await user.click(next);
    flush();
    expect(screen.getByText("2 of 3")).toBeInTheDocument();
    expect(next).toHaveFocus();
    expect(screen.getByRole("group", { name: "Can I drop the old ingest worker?" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Previous decision" }));
    flush();
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
  });

  it("folds to one line on Escape, reports Later and unfolds from Show", async () => {
    const user = userEvent.setup();
    const onLater = vi.fn();
    const { container } = render(() => <DecisionCard decisions={decisions} onLater={onLater} />);

    await user.keyboard("{Escape}");
    flush();
    expect(onLater).toHaveBeenCalledWith("queue");
    expect(container.querySelector(".ui-dcc__box")).toHaveClass("ui-dcc__box--min");
    expect(container.querySelector(".ui-dcc__badge")).toHaveTextContent("Needs you");
    expect(container.querySelector(".ui-dcc__task")).toHaveTextContent("3 decisions waiting");

    const show = screen.getByRole("button", { name: "Show" });
    expect(container.querySelector(".ui-dcc")).toHaveAttribute("data-mode", "min");
    expect(show).toHaveFocus();
    await user.click(show);
    flush();
    expect(screen.getByRole("listbox", { name: QUESTION })).toBeVisible();
    await waitFor(() => expect(screen.getByRole("option", { name: /Kafka/ })).toHaveFocus());
  });

  it("starts folded and counts what waits", () => {
    render(() => <DecisionCard decisions={decisions} defaultFolded />);
    expect(screen.getByRole("button", { name: "Show" })).toBeVisible();
    expect(screen.getByText("3 decisions waiting")).toBeInTheDocument();
  });

  it("renders an approval with its facts, Approve and Decline as rows", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    const { container } = render(() => (
      <DecisionCard decisions={[decisions[1]!]} onDecide={onDecide} />
    ));

    expect(container.querySelector("dl.ui-dcc__facts")).toBeInTheDocument();
    expect(screen.getByText("Files")).toBeInTheDocument();
    expect(screen.getByText("0.4%")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Approve" })).toHaveAttribute(
      "aria-keyshortcuts",
      "1",
    );
    expect(screen.getByRole("option", { name: "Decline" })).toHaveAttribute(
      "aria-keyshortcuts",
      "2",
    );

    await user.keyboard("2");
    flush();
    expect(onDecide).toHaveBeenCalledWith("deploy", "decline");
  });

  it("renders a pick as tiles with the frame, a wire and a tile tag", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    const { container } = render(() => (
      <DecisionCard decisions={[decisions[2]!]} onDecide={onDecide} />
    ));

    const list = screen.getByRole("listbox", { name: "Which preview should the queue page use?" });
    expect(list).toHaveClass("ui-dcc__tiles");
    expect(list).toHaveAttribute("aria-orientation", "horizontal");
    expect(list.style.getPropertyValue("--ui-dcc-cols")).toBe("3");
    expect(container.querySelectorAll(".ui-dcc__tile")).toHaveLength(3);
    expect(
      container.querySelector(".ui-dcc__tile .ui-dcc__frame .ui-dcc__wire"),
    ).toBeInTheDocument();
    expect(container.querySelector(".ui-dcc__wire [data-tone='ink']")).toBeInTheDocument();
    expect(container.querySelector(".ui-dcc__tag--tile")).toBeInTheDocument();

    await user.tab();
    await user.tab();
    flush();
    expect(screen.getByRole("option", { name: /Rows/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    flush();
    expect(screen.getByRole("option", { name: /Grid/ })).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    await user.keyboard("{Enter}");
    flush();
    expect(onDecide).toHaveBeenCalledWith("preview", { option: decisions[2]?.options?.[0] });
  });

  it("pulses once and focuses the selected row when revealed", async () => {
    const { container } = render(() => <DecisionCard decisions={decisions} reveal={1} />);

    await waitFor(() =>
      expect(container.querySelector(".ui-dcc__box")).toHaveAttribute("data-pulse", "true"),
    );
    await waitFor(() => expect(screen.getByRole("option", { name: /Kafka/ })).toHaveFocus());
  });

  it("folds away once the last decision is answered", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <DecisionCard decisions={[decisions[0]!]} />);

    await user.keyboard("1");
    flush();
    expect(container.querySelector(".ui-dcc")).toHaveAttribute("data-mode", "none");
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Nothing else waits");
  });

  it("keeps a decision the props still hold out of the card until it is dropped", async () => {
    const user = userEvent.setup();
    const { rerender } = renderWithProps((p) => <DecisionCard decisions={p().decisions} />, {
      decisions: [decisions[0]!],
    });

    await user.keyboard("1");
    flush();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    rerender({ decisions });
    expect(
      screen.getByRole("listbox", { name: "Can I drop the old ingest worker?" }),
    ).toBeVisible();
  });
});
