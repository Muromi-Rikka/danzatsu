import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { ContextCompaction, type ContextEntry } from "./context-compaction";
import { renderWithProps } from "../test-utils";

const ENTRIES: ContextEntry[] = [
  { id: "sys", kind: "system", label: "System prompt", tokens: 3200 },
  {
    id: "tools",
    kind: "tools",
    label: "14 tools",
    tokens: 9800,
    apps: [
      { name: "github", path: "M12 .297a12 12 0 1 0 0 24 12 12 0 0 0 0-24" },
      { name: "linear", path: "M2.9 4.2 20 21.3" },
      { name: "vercel", path: "m12 1.6 12 20.8H0Z", color: "#ffffff" },
    ],
    total: 14,
  },
];

const FOLDED: ContextEntry[] = [
  {
    id: "sum",
    kind: "summary",
    label: "Cart fix, in short",
    tokens: 1200,
    before: 13_000,
    count: 2,
    replaces: ["sys", "tools"],
  },
];

const rows = () => [...document.querySelectorAll<HTMLElement>(".ui-cpxc__row")];

describe("ContextCompaction", () => {
  it("measures the window as a meter and lists every entry", () => {
    render(() => (
      <ContextCompaction entries={ENTRIES} limit={200_000} title="Fix the cart total" />
    ));
    flush();

    const meter = screen.getByRole("meter", { name: "Context used" });
    expect(meter).toHaveAttribute("aria-valuenow", "13000");
    expect(meter).toHaveAttribute("aria-valuetext", "13K of 200K tokens");
    expect(rows()).toHaveLength(2);
    expect(screen.getByText("7%")).toBeInTheDocument();
    expect(screen.getByText("187K left · compacts at 160K")).toBeInTheDocument();
  });

  it("draws every slice as wide as its share of the window", () => {
    render(() => <ContextCompaction entries={ENTRIES} limit={200_000} />);
    flush();

    const slices = [...document.querySelectorAll<HTMLElement>(".ui-cpxc__slice")];
    expect(slices.map((slice) => slice.style.width)).toEqual(["1.6%", "4.9%"]);
    expect(slices[0]!.style.getPropertyValue("--ui-cpxc-c")).toBe("var(--ui-cpxc-k-system)");
    const mark = document.querySelector<HTMLElement>(".ui-cpxc__mark-line");
    expect(mark?.style.left).toBe("80%");
  });

  it("turns the percentage amber once it passes the compaction mark", () => {
    render(() => <ContextCompaction entries={ENTRIES} limit={15_000} />);
    flush();

    const pct = document.querySelector(".ui-cpxc__pct");
    expect(pct).toHaveAttribute("data-over");
    expect(pct).toHaveTextContent("87%");
    expect(document.querySelector(".ui-cpxc__badge")).toHaveAttribute("data-tone", "warn");
  });

  it("marks the entries being compacted in the list and in the bar", () => {
    render(() => <ContextCompaction entries={ENTRIES} limit={200_000} compacting={["tools"]} />);
    flush();

    const toolRow = rows()[1]!;
    expect(toolRow).toHaveAttribute("data-going");
    const slices = [...document.querySelectorAll(".ui-cpxc__slice")];
    expect(slices[0]).not.toHaveAttribute("data-going");
    expect(slices[1]).toHaveAttribute("data-going");
    expect(document.querySelector(".ui-cpxc__badge")).toHaveAttribute("data-tone", "busy");
    expect(document.querySelector(".ui-cpxc__badge")).toHaveTextContent("Compacting 1");
    expect(toolRow.getAttribute("aria-label")).toContain("being compacted");
  });

  it("lights a row's slice when the row is pointed at", async () => {
    const user = userEvent.setup();
    render(() => <ContextCompaction entries={ENTRIES} limit={200_000} />);
    flush();

    await user.hover(rows()[1]!);
    flush();
    const slices = [...document.querySelectorAll(".ui-cpxc__slice")];
    expect(slices[1]).toHaveAttribute("data-on");
    expect(slices[0]).toHaveAttribute("data-dim");
  });

  it("walks the entries with the arrows, Home and End", async () => {
    const user = userEvent.setup();
    render(() => <ContextCompaction entries={ENTRIES} limit={200_000} />);
    flush();

    rows()[0]!.focus();
    flush();
    await user.keyboard("{ArrowDown}");
    flush();
    expect(rows()[1]).toHaveFocus();
    await user.keyboard("{Home}");
    flush();
    expect(rows()[0]).toHaveFocus();
    await user.keyboard("{End}");
    flush();
    expect(rows()[1]).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    flush();
    expect(rows()[1]).toHaveFocus();
  });

  it("opens an apps card on click and closes it with Escape", async () => {
    const user = userEvent.setup();
    render(() => <ContextCompaction entries={ENTRIES} limit={200_000} />);
    flush();

    const toolRow = rows()[1]!;
    expect(toolRow).toHaveAttribute("aria-expanded", "false");
    await user.click(toolRow);
    flush();
    expect(toolRow).toHaveAttribute("aria-expanded", "true");

    const card = document.querySelector(".ui-cpxc__card")!;
    expect(card).toHaveTextContent("github");
    expect(card).toHaveTextContent("vercel");
    expect(card).toHaveTextContent("and 11 more");
    expect(card).toHaveTextContent("9.8K tokens");

    await user.keyboard("{Escape}");
    flush();
    expect(toolRow).toHaveAttribute("aria-expanded", "false");
    expect(document.querySelector(".ui-cpxc__card")).toBeNull();
  });

  it("keeps a card open with Enter and folds a summary in place", async () => {
    const user = userEvent.setup();
    const { rerender } = renderWithProps((props) => <ContextCompaction {...props()} />, {
      entries: ENTRIES,
      limit: 200_000,
    });
    flush();

    rows()[1]!.focus();
    flush();
    await user.keyboard("{Enter}");
    flush();
    expect(rows()[1]).toHaveAttribute("aria-expanded", "true");

    rerender({ entries: FOLDED, limit: 200_000 });
    await waitFor(() => expect(rows()[0]).toHaveAttribute("data-fold"));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Compacted 2 entries, 13K to 1.2K tokens",
      ),
    );
    expect(rows()[0]).not.toHaveAttribute("data-fold");
    expect(document.querySelector(".ui-cpxc__was")).toHaveTextContent("13K");
    await waitFor(() =>
      expect(rows()[0]!.querySelector(".ui-cpxc__tokens")).toHaveTextContent("1.2K"),
    );
  });

  it("compacts by hand from the foot", async () => {
    const user = userEvent.setup();
    const onCompact = vi.fn();
    render(() => <ContextCompaction entries={ENTRIES} limit={200_000} onCompact={onCompact} />);
    flush();

    await user.click(screen.getByRole("button", { name: "Compact now" }));
    flush();
    expect(onCompact).toHaveBeenCalledOnce();
  });

  it("names every summary entry by what it held", () => {
    render(() => <ContextCompaction entries={FOLDED} limit={200_000} />);
    flush();

    expect(
      screen.getByRole("listitem", { name: "Summary, Cart fix, in short, 1.2K tokens, was 13K" }),
    ).toBeInTheDocument();
  });

  it("says Full and clamps the meter when the window is over its limit", () => {
    render(() => (
      <ContextCompaction
        entries={[{ id: "big", kind: "user", label: "Big message", tokens: 200_000 }]}
        limit={150_000}
      />
    ));
    flush();

    expect(document.querySelector(".ui-cpxc__meta-end")).toHaveTextContent("Full");
    expect(screen.getByRole("meter", { name: "Context used" })).toHaveAttribute(
      "aria-valuenow",
      "150000",
    );
    const slice = document.querySelector<HTMLElement>(".ui-cpxc__slice");
    expect(slice?.style.width).toBe("100%");
  });

  it("says when nothing is in the window yet", () => {
    render(() => <ContextCompaction entries={[]} limit={200_000} />);
    flush();

    expect(document.querySelector(".ui-cpxc__empty")).toBeInTheDocument();
    expect(document.querySelectorAll(".ui-cpxc__slice")).toHaveLength(0);
  });

  it("falls back to a letter for an app without a glyph", () => {
    render(() => (
      <ContextCompaction
        limit={200_000}
        entries={[
          {
            id: "tools",
            kind: "tools",
            label: "Tools",
            tokens: 100,
            apps: [
              { name: "github", path: "M12 .297a12 12 0 1 0 0 24 12 12 0 0 0 0-24" },
              { name: "notion", tile: "N" },
            ],
          },
        ]}
      />
    ));
    flush();

    expect(document.querySelectorAll(".ui-cpxc__app svg")).toHaveLength(1);
    expect(document.querySelector(".ui-cpxc__app-letter")?.textContent).toBe("N");
  });
});
