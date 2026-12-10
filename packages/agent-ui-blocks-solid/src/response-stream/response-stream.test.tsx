import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ResponseStream, type ResponseStatus } from "./response-stream";
import { renderWithProps } from "../test-utils";

const answer =
  "The parser now walks the token stream twice. It stops at the first unmatched brace, reports the line, and carries on after the fix.";

describe("ResponseStream", () => {
  it("holds a trailing half word until it is whole", () => {
    const { container, rerender } = renderWithProps<{ text: string; status: ResponseStatus }>(
      (p) => <ResponseStream {...p()} />,
      { text: "The parser now handles nest", status: "streaming" },
    );
    flush();
    expect(container.querySelector(".ui-rstrc__p")).toHaveTextContent("The parser now handles");
    expect(container.querySelector(".ui-rstrc__p")).not.toHaveTextContent("nest");

    rerender({ text: "The parser now handles nested calls ", status: "streaming" });
    flush();
    expect(container.querySelector(".ui-rstrc__p")).toHaveTextContent("nested calls");
  });

  it("keeps the paragraph and its word spans while more words stream in", () => {
    const first = "The parser now walks the token stream twice. ";
    const more = "It stops at the first unmatched brace. ";
    const { container, rerender } = renderWithProps<{ text: string; status: ResponseStatus }>(
      (p) => <ResponseStream {...p()} />,
      { text: first, status: "streaming" },
    );
    flush();
    const paragraph = container.querySelector(".ui-rstrc__p");
    const spans = [...container.querySelectorAll(".ui-rstrc__w")];
    expect(spans.length).toBe(8);

    rerender({ text: first + more, status: "streaming" });
    flush();

    expect(container.querySelector(".ui-rstrc__p")).toBe(paragraph);
    const next = [...container.querySelectorAll(".ui-rstrc__w")];
    expect(next.length).toBe(15);
    for (let index = 0; index < spans.length; index += 1) expect(next[index]).toBe(spans[index]);
    expect(next[0]!.textContent).toBe("The ");
  });

  it("keeps older words as plain text once the feed passes 48 tokens", () => {
    const words = Array.from({ length: 60 }, (_, index) => `w${index} `);
    const { container } = render(() => <ResponseStream text={words.join("")} status="done" />);
    flush();
    const paragraph = container.querySelector(".ui-rstrc__p")!;
    expect(paragraph.firstChild?.textContent).toBe(words.slice(0, 12).join(""));
    expect(paragraph.textContent).toBe(words.join(""));
    expect(container.querySelectorAll(".ui-rstrc__w")).toHaveLength(48);
    expect(container.querySelector(".ui-rstrc__w")!.textContent).toBe("w12 ");
  });

  it("renders fenced code as a code block with its language", () => {
    const { container } = render(() => (
      <ResponseStream text={"Try this:\n\n```ts\nconst a = 1;\n```\n"} status="done" />
    ));
    flush();
    const code = container.querySelector(".ui-rstrc__code");
    expect(code).toHaveTextContent("const a = 1;");
    expect(container.querySelector(".ui-rstrc__lang")).toHaveTextContent("ts");
  });

  it("marks the agent busy and shows a caret while streaming", () => {
    const { container } = render(() => <ResponseStream text="Roll the " status="streaming" />);
    flush();
    expect(container.querySelector(".ui-rstrc")).toHaveAttribute("data-status", "streaming");
    expect(container.querySelector(".ui-rstrc")).toHaveAttribute("aria-busy", "true");
    expect(container.querySelector(".ui-rstrc__mark")).toHaveAttribute("data-busy");
    expect(container.querySelector(".ui-rstrc__caret")).toBeInTheDocument();
  });

  it("redraws the agent mark when the agent changes", () => {
    const { container, rerender } = renderWithProps<{ agent: { id: string; name: string } }>(
      (p) => <ResponseStream text={answer} status="done" agent={p().agent} />,
      { agent: { id: "one", name: "One" } },
    );
    flush();
    const mark = container.querySelector(".ui-rstrc__mark")!;
    const before = [...mark.querySelectorAll("i")].map((cell) => cell.hasAttribute("data-on"));

    rerender({ agent: { id: "two", name: "Two" } });
    flush();

    expect(container.querySelector(".ui-rstrc__mark")).toBe(mark);
    const after = [...mark.querySelectorAll("i")].map((cell) => cell.hasAttribute("data-on"));
    expect(after).not.toEqual(before);
  });

  it("shows the empty placeholder while no whole word has arrived", () => {
    const { container } = render(() => <ResponseStream text="Rol" status="streaming" />);
    flush();
    expect(container.querySelector(".ui-rstrc__p--empty")).toBeInTheDocument();
    expect(container.querySelector(".ui-rstrc__wait")).toHaveTextContent("Thinking");
  });

  it("stops on Escape only while streaming", async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    const props: { text: string; status: ResponseStatus; onStop: () => void } = {
      text: answer,
      status: "streaming",
      onStop,
    };
    const { rerender } = renderWithProps<typeof props>((p) => <ResponseStream {...p()} />, props);
    flush();
    await user.keyboard("{Escape}");
    expect(onStop).toHaveBeenCalledTimes(1);

    rerender({ text: answer, status: "done", onStop });
    flush();
    await user.keyboard("{Escape}");
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("stops the answer from the footer button", async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    render(() => <ResponseStream text={answer} status="streaming" onStop={onStop} />);
    flush();
    await user.click(screen.getByRole("button", { name: /Stop/ }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("offers continue and dismiss once stopped", async () => {
    const user = userEvent.setup();
    const onContinue = vi.fn();
    const onDismiss = vi.fn();
    const { container } = render(() => (
      <ResponseStream
        text={answer}
        status="stopped"
        onContinue={onContinue}
        onDismiss={onDismiss}
      />
    ));
    flush();

    expect(container.querySelector(".ui-rstrc__cut")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    flush();
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
    expect(container.querySelector(".ui-rstrc")).toHaveAttribute("data-leaving");

    await vi.waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
  });

  it("shows the failure reason and retries", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const { container } = render(() => (
      <ResponseStream
        text={answer}
        status="failed"
        error="Connection dropped after 3s"
        onRetry={onRetry}
      />
    ));
    flush();

    expect(container.querySelector(".ui-rstrc__fail")).toHaveTextContent(
      "Connection dropped after 3s",
    );
    expect(container.querySelector('.ui-rstrc__badge[data-tone="red"]')).toHaveTextContent(
      "Failed",
    );
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("copies the full text and reports metadata when done", async () => {
    const user = userEvent.setup();
    const onCopy = vi.fn();
    const onRegenerate = vi.fn();
    const { container } = render(() => (
      <ResponseStream
        text={answer}
        status="done"
        meta={{ tokens: 182, ms: 6400 }}
        onCopy={onCopy}
        onRegenerate={onRegenerate}
      />
    ));
    flush();

    expect(container.querySelector(".ui-rstrc__meta")).toHaveTextContent("182 tokens");
    await user.click(screen.getByRole("button", { name: "Copy answer" }));
    flush();
    expect(onCopy).toHaveBeenCalledWith(answer);
    expect(container.querySelector(".ui-rstrc__icon[data-done]")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Regenerate answer" }));
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it("folds steer chips past three and marks the next queued one", async () => {
    const user = userEvent.setup();
    const onRemoveSteer = vi.fn();
    const steer = [
      { id: "1", text: "shorter", kind: "steer" as const },
      { id: "2", text: "add tests", kind: "queued" as const },
      { id: "3", text: "then ship", kind: "queued" as const },
      { id: "4", text: "and log", kind: "queued" as const },
    ];
    const { container } = render(() => (
      <ResponseStream
        text={answer}
        status="streaming"
        steer={steer}
        onRemoveSteer={onRemoveSteer}
      />
    ));
    flush();

    expect(screen.getByText("Next")).toBeInTheDocument();
    expect(container.querySelector('.ui-rstrc__badge[data-tone="blue"]')).toBeInTheDocument();
    expect(screen.queryByText("and log")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "+ 1 more" }));
    flush();
    expect(screen.getByText("and log")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove “shorter”" }));
    expect(onRemoveSteer).toHaveBeenCalledWith("1");
  });

  it("draws a separator where a steer bent the answer", () => {
    render(() => (
      <ResponseStream text={answer} status="done" bends={[{ at: 40, text: "keep it short" }]} />
    ));
    flush();
    expect(
      screen.getByRole("separator", { name: "Changed course: keep it short" }),
    ).toBeInTheDocument();
  });
});
