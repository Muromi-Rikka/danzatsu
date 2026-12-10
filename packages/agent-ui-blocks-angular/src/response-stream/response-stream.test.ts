import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResponseStream, type ResponseSteer, type ResponseStreamProps } from "./response-stream";

const answer =
  "The parser now walks the token stream twice. It stops at the first unmatched brace, reports the line, and carries on after the fix.";

const live: ComponentFixture<ResponseStream>[] = [];

function mount(overrides: Partial<ResponseStreamProps>): ComponentFixture<ResponseStream> {
  const fixture = TestBed.createComponent(ResponseStream);
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) fixture.componentRef.setInput(key, value);
  }
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  fixture.detectChanges();
  live.push(fixture);
  return fixture;
}

function host(fixture: ComponentFixture<ResponseStream>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function state(fixture: ComponentFixture<ResponseStream>): void {
  fixture.detectChanges();
  fixture.detectChanges();
}

function button(
  fixture: ComponentFixture<ResponseStream>,
  name: string | RegExp,
): HTMLButtonElement {
  const found = [...host(fixture).querySelectorAll<HTMLButtonElement>("button")].find((entry) => {
    const label = (entry.getAttribute("aria-label") ?? entry.textContent ?? "")
      .replace(/\s+/g, " ")
      .trim();
    return typeof name === "string" ? label === name : name.test(label);
  });
  if (!found) throw new Error(`button ${String(name)} is missing`);
  return found;
}

afterEach(() => {
  while (live.length) live.pop()?.destroy();
  document.body.replaceChildren();
  TestBed.resetTestingModule();
});

describe("ResponseStream", () => {
  it("holds a trailing half word until it is whole", () => {
    const fixture = mount({ text: "The parser now handles nest", status: "streaming" });
    expect(host(fixture).querySelector(".ui-rstrc__p")).toHaveTextContent("The parser now handles");
    expect(host(fixture).querySelector(".ui-rstrc__p")).not.toHaveTextContent("nest");

    fixture.componentRef.setInput("text", "The parser now handles nested calls ");
    state(fixture);
    expect(host(fixture).querySelector(".ui-rstrc__p")).toHaveTextContent("nested calls");
  });

  it("keeps the paragraph and its word spans while more words stream in", () => {
    const first = "The parser now walks the token stream twice. ";
    const more = "It stops at the first unmatched brace. ";
    const fixture = mount({ text: first, status: "streaming" });
    const paragraph = host(fixture).querySelector(".ui-rstrc__p");
    const spans = [...host(fixture).querySelectorAll(".ui-rstrc__w")];
    expect(spans.length).toBe(8);

    fixture.componentRef.setInput("text", first + more);
    state(fixture);

    expect(host(fixture).querySelector(".ui-rstrc__p")).toBe(paragraph);
    const next = [...host(fixture).querySelectorAll(".ui-rstrc__w")];
    expect(next.length).toBe(15);
    for (let index = 0; index < spans.length; index += 1) expect(next[index]).toBe(spans[index]);
    expect(next[0]!.textContent).toBe("The ");
  });

  it("keeps older words as plain text once the feed passes 48 tokens", () => {
    const words = Array.from({ length: 60 }, (_, index) => `w${index} `);
    const fixture = mount({ text: words.join(""), status: "done" });
    const paragraph = host(fixture).querySelector(".ui-rstrc__p")!;
    expect(paragraph.firstChild?.textContent).toBe(words.slice(0, 12).join(""));
    expect(paragraph.textContent).toBe(words.join(""));
    expect(host(fixture).querySelectorAll(".ui-rstrc__w")).toHaveLength(48);
    expect(host(fixture).querySelector(".ui-rstrc__w")!.textContent).toBe("w12 ");
  });

  it("renders fenced code as a code block with its language", () => {
    const fixture = mount({ text: "Try this:\n\n```ts\nconst a = 1;\n```\n", status: "done" });
    const code = host(fixture).querySelector(".ui-rstrc__code");
    expect(code).toHaveTextContent("const a = 1;");
    expect(host(fixture).querySelector(".ui-rstrc__lang")).toHaveTextContent("ts");
  });

  it("marks the agent busy and shows a caret while streaming", () => {
    const fixture = mount({ text: "Roll the ", status: "streaming" });
    expect(host(fixture).querySelector(".ui-rstrc")).toHaveAttribute("data-status", "streaming");
    expect(host(fixture).querySelector(".ui-rstrc")).toHaveAttribute("aria-busy", "true");
    expect(host(fixture).querySelector(".ui-rstrc__mark")).toHaveAttribute("data-busy");
    expect(host(fixture).querySelector(".ui-rstrc__caret")).not.toBeNull();
  });

  it("redraws the agent mark when the agent changes", () => {
    const fixture = mount({ text: answer, status: "done", agent: { id: "one", name: "One" } });
    const mark = host(fixture).querySelector(".ui-rstrc__mark")!;
    const before = [...mark.querySelectorAll("i")].map((cell) => cell.hasAttribute("data-on"));

    fixture.componentRef.setInput("agent", { id: "two", name: "Two" });
    state(fixture);

    expect(host(fixture).querySelector(".ui-rstrc__mark")).toBe(mark);
    const after = [...mark.querySelectorAll("i")].map((cell) => cell.hasAttribute("data-on"));
    expect(after).not.toEqual(before);
  });

  it("shows the empty placeholder while no whole word has arrived", () => {
    const fixture = mount({ text: "Rol", status: "streaming" });
    expect(host(fixture).querySelector(".ui-rstrc__p--empty")).not.toBeNull();
    expect(host(fixture).querySelector(".ui-rstrc__wait")).toHaveTextContent("Thinking");
  });

  it("stops on Escape only while streaming", async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    const fixture = mount({ text: answer, status: "streaming" });
    fixture.componentInstance.onStop.subscribe(onStop);
    await user.keyboard("{Escape}");
    expect(onStop).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput("status", "done");
    state(fixture);
    await user.keyboard("{Escape}");
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("stops the answer from the footer button", async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    const fixture = mount({ text: answer, status: "streaming" });
    fixture.componentInstance.onStop.subscribe(onStop);
    await user.click(button(fixture, /Stop/));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("offers continue and dismiss once stopped", async () => {
    const user = userEvent.setup();
    const onContinue = vi.fn();
    const onDismiss = vi.fn();
    const fixture = mount({ text: answer, status: "stopped" });
    fixture.componentInstance.onContinue.subscribe(onContinue);
    fixture.componentInstance.onDismiss.subscribe(onDismiss);

    expect(host(fixture).querySelector(".ui-rstrc__cut")).not.toBeNull();

    await user.click(button(fixture, "Continue"));
    await user.click(button(fixture, "Dismiss"));
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
    expect(host(fixture).querySelector(".ui-rstrc")).toHaveAttribute("data-leaving");

    await vi.waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
  });

  it("shows the failure reason and retries", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const fixture = mount({
      text: answer,
      status: "failed",
      error: "Connection dropped after 3s",
    });
    fixture.componentInstance.onRetry.subscribe(onRetry);

    expect(host(fixture).querySelector(".ui-rstrc__fail")).toHaveTextContent(
      "Connection dropped after 3s",
    );
    expect(host(fixture).querySelector('.ui-rstrc__badge[data-tone="red"]')).toHaveTextContent(
      "Failed",
    );
    await user.click(button(fixture, "Retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("copies the full text and reports metadata when done", async () => {
    const user = userEvent.setup();
    const onCopy = vi.fn();
    const onRegenerate = vi.fn();
    const fixture = mount({
      text: answer,
      status: "done",
      meta: { tokens: 182, ms: 6400 },
    });
    fixture.componentInstance.onCopy.subscribe(onCopy);
    fixture.componentInstance.onRegenerate.subscribe(onRegenerate);

    expect(host(fixture).querySelector(".ui-rstrc__meta")).toHaveTextContent("182 tokens");
    await user.click(button(fixture, "Copy answer"));
    expect(onCopy).toHaveBeenCalledWith(answer);
    expect(host(fixture).querySelector(".ui-rstrc__icon[data-done]")).not.toBeNull();

    await user.click(button(fixture, "Regenerate answer"));
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it("folds steer chips past three and marks the next queued one", async () => {
    const user = userEvent.setup();
    const onRemoveSteer = vi.fn();
    const steer: ResponseSteer[] = [
      { id: "1", text: "shorter", kind: "steer" },
      { id: "2", text: "add tests", kind: "queued" },
      { id: "3", text: "then ship", kind: "queued" },
      { id: "4", text: "and log", kind: "queued" },
    ];
    const fixture = mount({ text: answer, status: "streaming", steer });
    fixture.componentInstance.onRemoveSteer.subscribe(onRemoveSteer);

    expect(host(fixture).textContent).toContain("Next");
    expect(host(fixture).querySelector('.ui-rstrc__badge[data-tone="blue"]')).not.toBeNull();
    expect(host(fixture).textContent).not.toContain("and log");

    await user.click(button(fixture, "+ 1 more"));
    expect(host(fixture).textContent).toContain("and log");

    await user.click(button(fixture, "Remove “shorter”"));
    expect(onRemoveSteer).toHaveBeenCalledWith("1");
  });

  it("draws a separator where a steer bent the answer", () => {
    const fixture = mount({
      text: answer,
      status: "done",
      bends: [{ at: 40, text: "keep it short" }],
    });
    expect(
      host(fixture).querySelector('[role="separator"][aria-label="Changed course: keep it short"]'),
    ).not.toBeNull();
  });
});
