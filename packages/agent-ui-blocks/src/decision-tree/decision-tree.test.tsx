import { createRef } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DecisionTree, type Decision, type DecisionTreeHandle } from "./decision-tree";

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

function mount(element: React.ReactElement) {
  const view = render(element);
  const root = view.container.querySelector<HTMLElement>(".ui-dctc");
  if (!root) throw new Error("DecisionTree root not rendered");
  root.focus();
  return { ...view, root };
}

describe("DecisionTree", () => {
  it("renders the question, branches, pick badge and cycles the flagged note", async () => {
    const user = userEvent.setup();
    mount(<DecisionTree decisions={decisions} />);

    expect(screen.getByText("Checkout errors jumped to 18% – what should I do?")).toBeVisible();
    expect(screen.getByText("High risk")).toBeInTheDocument();
    expect(screen.getByLabelText("Decision 1 of 2")).toBeInTheDocument();
    expect(screen.getByText("2 waiting for you")).toBeInTheDocument();
    expect(screen.getAllByText("Agent's pick").length).toBeGreaterThan(0);
    expect(screen.getByRole("group", { name: "How should the agent go on?" })).toBeInTheDocument();

    await user.keyboard("{f}");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Two failures were flaky.");
    expect(screen.getByRole("tooltip")).toHaveTextContent("GitHub · PR #455");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("asks the follow-up of a branch, then decides with the chosen sub-option", async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn(() => undefined);
    const first = decisions[0]!;
    mount(<DecisionTree decisions={decisions} onChoose={onChoose} />);

    const sub = screen.getByRole("button", { name: /Only tell the team/ });
    expect(sub).toBeDisabled();

    await user.keyboard("1");
    expect(onChoose).not.toHaveBeenCalled();
    expect(sub).toBeEnabled();
    await user.click(sub);

    expect(onChoose).toHaveBeenCalledWith(first, {
      index: 0,
      option: first.options[0],
      followUp: { index: 1, option: first.options[0]?.next?.options[1] },
    });
    await waitFor(() => expect(screen.getByText("1 waiting for you")).toBeInTheDocument(), {
      timeout: 3000,
    });
    expect(screen.getByText("Post a status update?")).toBeInTheDocument();
    expect(screen.queryByLabelText("Decision 1 of 2")).not.toBeInTheDocument();
  });

  it("picks a branch without a follow-up with its number key", async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn(() => "ignored");
    const first = decisions[0]!;
    mount(<DecisionTree decisions={decisions} onChoose={onChoose} />);

    await user.keyboard("3");
    expect(onChoose).toHaveBeenCalledWith(first, { index: 2, option: first.options[2] });
    expect(screen.queryByText("ignored")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Post a status update?")).toBeInTheDocument(), {
      timeout: 3000,
    });
  });

  it("opens Other on the number after the last branch, sends, and shows the answer", async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn(() => "Rolled back in 40s.");
    const first = decisions[0]!;
    mount(<DecisionTree decisions={decisions} onChoose={onChoose} />);

    await user.keyboard("4");

    const field = screen.getByRole("textbox", { name: /Your own instruction/ });
    await user.type(field, "Turn off just the new cards");
    await user.keyboard("{Enter}");

    expect(onChoose).toHaveBeenCalledWith(first, { other: "Turn off just the new cards" });
    expect(await screen.findByText("Sent to the incident agent")).toBeInTheDocument();
    expect(
      await screen.findByText("Rolled back in 40s.", {}, { timeout: 2000 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Your own instruction/ })).not.toBeInTheDocument();
  });

  it("keeps Other open and inserts a line on Shift+Enter", async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn(() => undefined);
    mount(<DecisionTree decisions={decisions} onChoose={onChoose} />);

    await user.keyboard("4");
    const field = screen.getByRole("textbox", { name: /Your own instruction/ });
    await user.type(field, "Roll back the pod");
    await user.keyboard("{Shift>}{Enter}{/Shift}");

    expect(onChoose).not.toHaveBeenCalled();
    expect(field).toHaveValue("Roll back the pod\n");
  });

  it("closes Other with Escape", async () => {
    const user = userEvent.setup();
    mount(<DecisionTree decisions={decisions} />);

    await user.click(screen.getByRole("button", { name: /Other/ }));
    expect(screen.getByRole("textbox", { name: /Your own instruction/ })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("textbox", { name: /Your own instruction/ })).not.toBeInTheDocument();
  });

  it("keeps a picked follow-up open when Escape is pressed", async () => {
    const user = userEvent.setup();
    mount(<DecisionTree decisions={decisions} />);

    await user.keyboard("1");
    expect(screen.getByRole("button", { name: /Only tell the team/ })).toBeEnabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: /Only tell the team/ })).toBeEnabled();
  });

  it("walks decisions with the arrow keys and J/K", async () => {
    const user = userEvent.setup();
    mount(<DecisionTree decisions={decisions} />);

    await user.keyboard("{ArrowRight}");
    expect(screen.getByLabelText("Decision 2 of 2")).toBeInTheDocument();
    expect(screen.getByText("Post a status update?")).toBeInTheDocument();
    await user.keyboard("k");
    expect(screen.getByLabelText("Decision 1 of 2")).toBeInTheDocument();
    await user.keyboard("{j}");
    expect(screen.getByLabelText("Decision 2 of 2")).toBeInTheDocument();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByLabelText("Decision 1 of 2")).toBeInTheDocument();
  });

  it("hides the Other branch when allowOther is false", () => {
    mount(<DecisionTree decisions={decisions} allowOther={false} />);

    expect(screen.queryByRole("button", { name: /Other/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Turn the flag off/ })).toHaveAttribute(
      "aria-keyshortcuts",
      "3",
    );
  });

  it("shows the all-decided state when there is nothing to decide", () => {
    mount(<DecisionTree decisions={[]} />);

    expect(screen.getByText("All decided")).toBeInTheDocument();
    expect(screen.getByText("0 of 0 decided")).toBeInTheDocument();
  });

  it("exposes the imperative handle", async () => {
    const ref = createRef<DecisionTreeHandle>();
    mount(<DecisionTree decisions={decisions} ref={ref} />);

    ref.current!.hover(0);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Roll back to #481/ })).toHaveAttribute("data-hot"),
    );
    ref.current!.peek(0);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Two failures were flaky.");
    ref.current!.peek(null);
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());

    ref.current!.next();
    expect(await screen.findByLabelText("Decision 2 of 2")).toBeInTheDocument();
    ref.current!.previous();
    await waitFor(() => expect(screen.getByLabelText("Decision 1 of 2")).toBeInTheDocument());
  });
});
