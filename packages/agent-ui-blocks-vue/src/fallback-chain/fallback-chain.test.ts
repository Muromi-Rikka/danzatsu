import { defineComponent, h, nextTick } from "vue";
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { FallbackChain, type FallbackAttempt } from ".";

const attempts: FallbackAttempt[] = [
  {
    id: "opus",
    model: "Opus 5.5",
    provider: "AWS Bedrock",
    region: "us-east-1",
    status: "failed",
    duration: 900,
    reason: "Rate limited · 429",
    cost: 0.01,
  },
  { id: "grok", model: "Grok 5", status: "trying", startedAt: 1000, timeout: 5000 },
  { id: "sonnet", model: "Sonnet 5", status: "waiting" },
];

describe("FallbackChain", () => {
  it("lists the models in the order they are tried", () => {
    render(FallbackChain, { props: { attempts, route: "openrouter/auto" } });

    const list = screen.getByRole("list", { name: "Models, in the order they're tried" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]!.textContent).toContain("Opus 5.5");
    expect(items[0]!.textContent).toContain("Rate limited · 429");
    expect(items[1]!.textContent).toContain("Grok 5");
    expect(items[2]!.textContent).toContain("Sonnet 5");
  });

  it("announces the attempt being tried", () => {
    render(FallbackChain, { props: { attempts, now: 2000 } });
    expect(screen.getByRole("status").textContent).toContain("Attempt 2 of 3");
  });

  it("announces the answer", () => {
    render(FallbackChain, {
      props: {
        attempts: [{ id: "opus", model: "Opus 5.5", status: "answered", duration: 8500 }],
        response: { name: "Inbox", text: "Here it is" },
      },
    });
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Answered");
    expect(status.textContent).toContain("$0");
  });

  it("counts what was tried and its total cost", () => {
    render(FallbackChain, { props: { attempts, now: 2000 } });
    expect(screen.getByLabelText("Cost so far").textContent).toBe("$0.010");
    expect(screen.getByLabelText("Time so far").textContent).toContain("1.9s");
  });

  it("ties each hover card to its element", async () => {
    const user = userEvent.setup();
    render(FallbackChain, {
      props: { attempts, request: { name: "Ticket", text: "Summarize this" } },
    });

    const list = screen.getByRole("list", { name: "Models, in the order they're tried" });
    const model = within(list).getAllByRole("listitem")[0]!;
    await user.click(model);
    const described = model.getAttribute("aria-describedby");
    expect(described).toBeTruthy();
    const tooltip = document.getElementById(described!);
    expect(tooltip?.getAttribute("role")).toBe("tooltip");
    expect(tooltip?.textContent).toContain("AWS Bedrock");
    expect(tooltip?.textContent).toContain("us-east-1");
    expect(tooltip?.textContent).toContain("900ms");
  });

  it("writes every state out instead of relying on colour", () => {
    render(FallbackChain, {
      props: {
        attempts: [
          { id: "a", model: "A", status: "answered", duration: 1200 },
          { id: "b", model: "B", status: "skipped" },
        ],
      },
    });
    expect(screen.getAllByText("Answered").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Not needed").length).toBeGreaterThan(0);
  });

  it("offers Retry once every model failed", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(FallbackChain, {
      props: {
        attempts: [
          { id: "a", model: "A", status: "failed" },
          { id: "b", model: "B", status: "failed" },
        ],
        onRetry,
      },
    });
    expect(screen.getByRole("status").textContent).toContain("No model answered");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows no retry while a model is still trying", () => {
    render(FallbackChain, { props: { attempts, onRetry: () => {} } });
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("survives having no models", () => {
    render(FallbackChain, { props: { attempts: [] } });
    expect(screen.getByText("No models in this chain")).toBeDefined();
    expect(screen.getByText("Waiting for an answer")).toBeDefined();
  });

  it("marks the model after the one being tried as up next", () => {
    render(FallbackChain, {
      props: {
        attempts: [
          { id: "a", model: "A", status: "trying", startedAt: 1000, timeout: 5000 },
          { id: "b", model: "B", status: "waiting" },
        ],
        now: 1500,
      },
    });
    expect(screen.getByText("Up next")).toBeDefined();
  });

  it("keeps the hover card ids unique across instances", () => {
    const Pair = defineComponent({
      setup: () => () => [
        h(FallbackChain, { attempts: [{ id: "a", model: "A", status: "waiting" }] }),
        h(FallbackChain, { attempts: [{ id: "a", model: "A", status: "waiting" }] }),
      ],
    });
    render(Pair);
    const tooltips = screen.getAllByRole("tooltip");
    const ids = new Set(tooltips.map((element) => element.id));
    expect(ids.size).toBe(tooltips.length);
  });

  it("gives the logo chip only to models that bring a logo", () => {
    render(FallbackChain, {
      props: {
        attempts: [
          { id: "a", model: "Alpha", status: "failed", logo: h("svg") },
          { id: "b", model: "Beta", status: "waiting" },
        ],
      },
    });
    const marks = Array.from(document.querySelectorAll<HTMLElement>(".ui-fbkc__mark"));
    expect(marks).toHaveLength(2);
    expect(marks[0]!.hasAttribute("data-logo")).toBe(true);
    expect(marks[0]!.querySelector("svg")).not.toBeNull();
    expect(marks[1]!.hasAttribute("data-logo")).toBe(false);
    expect(marks[1]!.textContent?.trim()).toBe("B");
  });

  it("falls back to initials when a logo fails to load", async () => {
    render(FallbackChain, {
      props: {
        attempts: [
          { id: "a", model: "Alpha", status: "failed", logo: h("svg") },
          { id: "b", model: "Beta", status: "waiting" },
        ],
      },
    });
    const mark = document.querySelector<HTMLElement>(".ui-fbkc__mark")!;
    mark.querySelector("svg")!.dispatchEvent(new Event("error"));
    await nextTick();
    expect(mark.hasAttribute("data-logo")).toBe(false);
    expect(mark.textContent?.trim()).toBe("A");
  });
});
