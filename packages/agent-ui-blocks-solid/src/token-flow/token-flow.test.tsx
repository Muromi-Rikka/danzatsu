import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProps } from "../test-utils";
import { TokenFlow, type TokenLink } from ".";

const stubMotion = (matches: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }));

/** The first band's stroke width, read back from its `M…Lx y+w` path. */
const bandThickness = (container: HTMLElement): number => {
  const path = container.querySelector("path.ui-tflc__band")?.getAttribute("d") ?? "";
  const match = / ([-\d.]+)L[-\d.]+ ([-\d.]+)C/.exec(path);
  return match ? Number(match[2]) - Number(match[1]) : 0;
};

beforeEach(() => {
  // The eased clock is covered on its own below; every other test reads the settled numbers.
  stubMotion(true);
});

afterEach(() => {
  stubMotion(false);
});

const links: TokenLink[] = [
  { from: "system", to: "sonnet", tokens: 9_000 },
  { from: "tools", to: "sonnet", tokens: 104_000, cost: 0.62 },
  { from: "sonnet", to: "done", tokens: 98_000 },
  { from: "sonnet", to: "retry", tokens: 15_000 },
];

const props = {
  title: "Answer a refund question",
  sources: [
    { id: "system", label: "System prompt", kind: "system" as const },
    { id: "tools", label: "Tool results", kind: "tool" as const, total: 5 },
  ],
  models: [{ id: "sonnet", label: "Claude Sonnet 5.5", price: 6 }],
  outcomes: [
    { id: "done", label: "Answer delivered", tone: "delivered" as const },
    { id: "retry", label: "Retried", tone: "retried" as const },
  ],
  links,
};

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
});

describe("TokenFlow", () => {
  it("names every card with tokens, cost, share and where it goes", () => {
    render(() => <TokenFlow {...props} />);
    flush();
    expect(
      screen.getByRole("button", {
        name: /^Tool results, 104K tokens, \$0\.62, 92% of all – to Claude Sonnet 5\.5 104K$/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /^Claude Sonnet 5\.5, 113K tokens, \$0\.68, 100% of all, \$0\.0060 per 1K tokens – to Answer delivered 98\.0K, Retried 15\.0K$/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /^Answer delivered, 98\.0K tokens, \$0\.59, 87% of all – from Claude Sonnet 5\.5 98\.0K$/,
      }),
    ).toBeInTheDocument();
  });

  it("switches every card to dollars", async () => {
    const user = userEvent.setup();
    const onUnitChange = vi.fn();
    render(() => <TokenFlow {...props} onUnitChange={onUnitChange} />);
    flush();
    const cost = screen.getByRole("radio", { name: "Cost in dollars" });
    await user.click(cost);
    flush();
    expect(onUnitChange).toHaveBeenCalledWith("cost");
    expect(cost).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Tokens" })).toHaveAttribute("aria-checked", "false");
    expect(
      screen.getByRole("button", { name: /^Tool results, 104K tokens, \$0\.62/ }),
    ).toBeInTheDocument();
    expect(document.querySelector(".ui-tflc__big")?.textContent).toBe("$0.68");
    expect(document.querySelector(".ui-tflc__unit")?.textContent).toBe("spent");
  });

  it("moves the unit switch with the arrow keys", async () => {
    const user = userEvent.setup();
    const onUnitChange = vi.fn();
    render(() => <TokenFlow {...props} onUnitChange={onUnitChange} />);
    flush();
    screen.getByRole("radio", { name: "Tokens" }).focus();
    await user.keyboard("{ArrowRight}");
    flush();
    expect(onUnitChange).toHaveBeenCalledWith("cost");
    expect(screen.getByRole("radio", { name: "Cost in dollars" })).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    flush();
    expect(screen.getByRole("radio", { name: "Tokens" })).toHaveFocus();
  });

  it("opens a model's details with its price and the cards pouring into it", async () => {
    const user = userEvent.setup();
    render(() => <TokenFlow {...props} />);
    flush();
    const card = screen.getByRole("button", { name: /^Claude Sonnet 5\.5/ });
    await user.click(card);
    flush();
    expect(card).toHaveAttribute("aria-expanded", "true");
    const detail = screen.getByRole("dialog", { name: "Claude Sonnet 5.5 details" });
    expect(detail).toHaveTextContent("$ / 1K");
    expect(detail).toHaveTextContent("$0.0060");
    expect(detail).toHaveTextContent("From");
    expect(detail).toHaveTextContent("To");
    expect(detail).toHaveTextContent("System prompt");
    expect(detail).toHaveTextContent("Tool results");
    await user.keyboard("{Escape}");
    flush();
    expect(
      screen.queryByRole("dialog", { name: "Claude Sonnet 5.5 details" }),
    ).not.toBeInTheDocument();
    expect(card).toHaveAttribute("aria-expanded", "false");
    expect(card).toHaveFocus();
  });

  it("closes the details when the pointer lands outside the flow", async () => {
    const user = userEvent.setup();
    render(() => (
      <div>
        <TokenFlow {...props} />
        <button type="button">Elsewhere</button>
      </div>
    ));
    flush();
    await user.click(screen.getByRole("button", { name: /^Retried/ }));
    flush();
    expect(screen.getByRole("dialog", { name: "Retried details" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Elsewhere" }));
    flush();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("walks the columns with the arrows and jumps to either end", async () => {
    const user = userEvent.setup();
    render(() => <TokenFlow {...props} />);
    flush();
    screen.getByRole("button", { name: /^System prompt/ }).focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("button", { name: /^Tool results/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: /^Claude Sonnet 5\.5/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: /^Answer delivered/ })).toHaveFocus();
    await user.keyboard("{Home}");
    expect(screen.getByRole("button", { name: /^System prompt/ })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("button", { name: /^Retried/ })).toHaveFocus();
  });

  it("keeps the keyboard walk inside a column", async () => {
    const user = userEvent.setup();
    render(() => <TokenFlow {...props} />);
    flush();
    screen.getByRole("button", { name: /^System prompt/ }).focus();
    await user.keyboard("{ArrowUp}");
    expect(screen.getByRole("button", { name: /^System prompt/ })).toHaveFocus();
  });

  it("lights the path of the card under the pointer and dims the rest", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <TokenFlow {...props} />);
    flush();
    await user.hover(screen.getByRole("button", { name: /^Tool results/ }));
    flush();
    expect(screen.getByRole("button", { name: /^Tool results/ })).not.toHaveAttribute("data-dim");
    expect(screen.getByRole("button", { name: /^Claude Sonnet 5\.5/ })).not.toHaveAttribute(
      "data-dim",
    );
    expect(screen.getByRole("button", { name: /^Answer delivered/ })).not.toHaveAttribute(
      "data-dim",
    );
    expect(screen.getByRole("button", { name: /^System prompt/ })).toHaveAttribute("data-dim");
    expect(container.querySelector(".ui-tflc__tag")).toBeNull();
    await user.unhover(screen.getByRole("button", { name: /^Tool results/ }));
    flush();
    expect(container.querySelectorAll("[data-dim]")).toHaveLength(0);
  });

  it("shows a model's totals while the pointer rests on it", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <TokenFlow {...props} />);
    flush();
    await user.hover(screen.getByRole("button", { name: /^Claude Sonnet 5\.5/ }));
    flush();
    expect(container.querySelector(".ui-tflc__tag")).toHaveTextContent(
      "Claude Sonnet 5.5113K tokens · $0.68 · 100%",
    );
    await user.unhover(screen.getByRole("button", { name: /^Claude Sonnet 5\.5/ }));
    flush();
    expect(container.querySelector(".ui-tflc__tag")).toBeNull();
  });

  it("merges one band per pair and keeps the diagram taller than its columns", () => {
    const { container } = render(() => (
      <TokenFlow {...props} links={[...links, { from: "tools", to: "sonnet", tokens: 1_000 }]} />
    ));
    flush();
    expect(container.querySelectorAll("path.ui-tflc__band")).toHaveLength(4);
    expect(container.querySelectorAll(".ui-tflc__lane")).toHaveLength(4);
    const chart = container.querySelector<HTMLElement>(".ui-tflc__chart");
    expect(Number.parseFloat(chart?.style.height ?? "0")).toBeGreaterThanOrEqual(400);
  });

  it("goes to one line per card once a column passes seven", () => {
    const sources = Array.from({ length: 9 }, (_, index) => ({
      id: `source-${index}`,
      label: `Source ${index}`,
      kind: "system" as const,
    }));
    const { container } = render(() => (
      <TokenFlow
        title="Many sources"
        sources={sources}
        models={[{ id: "sonnet", label: "Claude Sonnet 5.5", price: 6 }]}
        outcomes={[{ id: "done", label: "Answer delivered", tone: "delivered" }]}
        links={[{ from: "source-0", to: "sonnet", tokens: 1_000 }]}
      />
    ));
    flush();
    expect(container.querySelectorAll(".ui-tflc__card[data-slim]")).toHaveLength(9);
  });

  it("goes compact when the flow is narrower than 600px", () => {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => 480,
    });
    const { container } = render(() => <TokenFlow {...props} />);
    flush();
    expect(container.querySelectorAll(".ui-tflc__card[data-compact]")).toHaveLength(5);
  });

  it("shows an empty state when there is nothing to draw", () => {
    const { container } = render(() => (
      <TokenFlow title="Idle" sources={[]} models={[]} outcomes={[]} links={[]} />
    ));
    flush();
    expect(container.querySelector(".ui-tflc__empty")).toHaveTextContent("No tokens yet");
    expect(container.querySelectorAll(".ui-tflc__card")).toHaveLength(0);
  });

  it("drops the comparison badge while the run streams", () => {
    const { rerender } = renderWithProps<typeof props & { streaming?: boolean }>(
      (p) => <TokenFlow {...p()} previous={{ tokens: 381_000 }} />,
      props,
    );
    flush();
    expect(screen.getByText("−70% vs last run")).toBeInTheDocument();
    rerender({ ...props, streaming: true });
    flush();
    expect(screen.getByText("Last run 381K")).toBeInTheDocument();
  });

  it("thickens the bands with the run's tokens instead of jumping to their shares", () => {
    const { container, rerender } = renderWithProps(
      (p) => <TokenFlow {...p()} previous={{ tokens: 381_000 }} />,
      { ...props, streaming: true },
    );
    flush();
    const thin = bandThickness(container);
    rerender({ ...props, streaming: false });
    flush();
    const full = bandThickness(container);
    expect(thin).toBeGreaterThan(0);
    // 113K against the last run's 381K: about three tenths of the settled width.
    expect(thin).toBeLessThan(full * 0.4);
  });

  it("reads same as last run when the volume holds", () => {
    render(() => <TokenFlow {...props} previous={{ tokens: 113_000 }} />);
    flush();
    expect(screen.getByText("Same as last run")).toBeInTheDocument();
  });

  it("rolls the totals up to the targets when motion is on", () => {
    vi.useFakeTimers({
      toFake: [
        "Date",
        "performance",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "setTimeout",
        "clearTimeout",
      ],
    });
    stubMotion(false);
    try {
      const { container } = render(() => <TokenFlow {...props} />);
      flush();
      expect(container.querySelector(".ui-tflc__big")?.textContent).toBe("0");
      for (let pass = 0; pass < 40; pass += 1) {
        vi.advanceTimersByTime(200);
        flush();
      }
      expect(container.querySelector(".ui-tflc__big")?.textContent).toBe("113K");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps its nodes when a fresh links array arrives with the same keys", () => {
    const { container, rerender } = renderWithProps((p) => <TokenFlow {...p()} />, props);
    flush();
    const card = container.querySelector(".ui-tflc__card");
    const lane = container.querySelector("g.ui-tflc__lane");
    rerender({
      ...props,
      links: props.links.map((link) => ({ ...link, tokens: link.tokens + 100 })),
    });
    flush();
    expect(container.querySelector(".ui-tflc__card")).toBe(card);
    expect(container.querySelector("g.ui-tflc__lane")).toBe(lane);
  });
});
