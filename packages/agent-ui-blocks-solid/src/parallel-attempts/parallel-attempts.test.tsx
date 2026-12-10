import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { ParallelAttempts, type Attempt } from ".";

const attempts: Attempt[] = [
  {
    id: "a1",
    name: "Greedy",
    approach: "Map each row in order",
    status: "done",
    score: 91,
    note: "312 rows written",
    cost: 0.03,
  },
  {
    id: "a2",
    name: "Batched",
    approach: "Batch by city",
    status: "done",
    score: 78,
    cost: 0.02,
  },
  {
    id: "a3",
    name: "Cache",
    approach: "Warm the cache first",
    status: "done",
    score: 60,
    note: "Cached 40 rows",
    cost: 0.01,
  },
];

const rows = (): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>(".ui-pac__row"));

const row = (index: number): HTMLElement => {
  const element = rows()[index];
  if (!element) throw new Error(`row ${index} is missing`);
  return element;
};

describe("ParallelAttempts", () => {
  it("marks the best finished attempt and counts", () => {
    render(() => <ParallelAttempts attempts={attempts} task="Geocode 200 addresses" />);
    expect(screen.getByRole("radio", { name: "Using Greedy, score 91" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByText("Best")).toBeInTheDocument();
    expect(document.querySelector(".ui-pac__sum")?.textContent).toBe("3 of 3 done$0.06");
    expect(row(0)).toHaveAttribute("data-best", "");
    expect(row(1)).not.toHaveAttribute("data-best");
  });

  it("labels the radiogroup with the title", () => {
    render(() => <ParallelAttempts attempts={attempts} title="Best of 3" />);
    expect(screen.getByRole("radiogroup", { name: "Best of 3" })).toBeInTheDocument();
  });

  it("picks another attempt and reports it", async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(() => <ParallelAttempts attempts={attempts} onPick={onPick} />);
    await user.click(screen.getByRole("radio", { name: "Use Batched, score 78" }));
    flush();
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "a2" }));
    expect(screen.getByRole("radio", { name: "Using Batched, score 78" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("radio", { name: "Use Greedy, score 91" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(row(1)).toHaveAttribute("data-picked", "");
    expect(row(0)).toHaveAttribute("data-quiet", "");
    expect(row(1)).not.toHaveAttribute("data-quiet");
  });

  it("honours a controlled pick", () => {
    render(() => <ParallelAttempts attempts={attempts} picked="a2" />);
    expect(screen.getByRole("radio", { name: "Using Batched, score 78" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(row(1)).toHaveAttribute("data-picked", "");
  });

  it("shows running progress but no pick button", () => {
    render(() => (
      <ParallelAttempts
        attempts={[
          {
            id: "a3",
            name: "Cache",
            approach: "Warm the cache first",
            status: "running",
            progress: 0.4,
            step: "Fetching",
            cost: 0.01,
          },
        ]}
      />
    ));
    expect(screen.queryByRole("radio", { name: "Cache" })).not.toBeInTheDocument();
    expect(screen.getByText("40%")).toBeInTheDocument();
    expect(screen.getByText("Fetching")).toBeInTheDocument();
    expect(row(0)).toHaveAttribute("data-status", "running");
    expect(row(0).style.getPropertyValue("--p")).toBe("0.4");
    expect(row(0).style.getPropertyValue("--i")).toBe("0");
  });

  it("fills a finished bar and keeps a failed one where it stopped", () => {
    render(() => (
      <ParallelAttempts
        attempts={[
          { id: "d", name: "Done", approach: "x", status: "done", score: 90 },
          {
            id: "f",
            name: "Broken",
            approach: "y",
            status: "failed",
            progress: 0.3,
            note: "Tests failed",
          },
        ]}
      />
    ));
    expect(row(0).style.getPropertyValue("--p")).toBe("1");
    expect(row(1).style.getPropertyValue("--p")).toBe("0.3");
    expect(row(1)).toHaveAttribute("data-status", "failed");
    expect(row(1).querySelector(".ui-pac__failed")).toHaveTextContent("Failed");
    expect(row(1).querySelector(".ui-pac__line")).toHaveTextContent("Tests failed");
    expect(screen.queryByRole("radio", { name: "Broken, 0" })).not.toBeInTheDocument();
  });

  it("shows the outcome line in place of the step once finished", () => {
    render(() => <ParallelAttempts attempts={attempts} />);
    expect(row(0).querySelector(".ui-pac__line")).toHaveTextContent("312 rows written");
    expect(row(1).querySelector(".ui-pac__line")).toHaveTextContent("Done");
  });

  it("shows a model label beside the name when given", () => {
    render(() => (
      <ParallelAttempts
        attempts={[
          {
            id: "m",
            name: "Plan A",
            model: "Opus 5.5",
            approach: "Rewrite",
            status: "running",
            progress: 0.5,
          },
        ]}
      />
    ));
    expect(document.querySelector(".ui-pac__model")).toHaveTextContent("Opus 5.5");
  });

  it("keeps the cost under the score, hidden while the use button shows", () => {
    render(() => <ParallelAttempts attempts={attempts} />);
    const metas = document.querySelectorAll(".ui-pac__meta");
    expect(metas[0]).toHaveTextContent("$0.03");
    expect(metas[0]).toHaveAttribute("data-hide");
    expect(metas[2]).toHaveAttribute("data-hide");
  });

  it("reaches every finished attempt's radio with Tab and uses it with Enter", async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(() => <ParallelAttempts attempts={attempts} onPick={onPick} />);
    await user.tab();
    flush();
    expect(screen.getByRole("radio", { name: "Using Greedy, score 91" })).toHaveFocus();
    await user.tab();
    flush();
    expect(screen.getByRole("radio", { name: "Use Batched, score 78" })).toHaveFocus();
    await user.keyboard("{Enter}");
    flush();
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "a2" }));
  });

  it("uses the focused attempt with Space", async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(() => <ParallelAttempts attempts={attempts} picked={null} onPick={onPick} />);
    await user.tab();
    await user.keyboard(" ");
    flush();
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "a1" }));
  });

  it("does not re-pick the attempt already in use", async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(() => <ParallelAttempts attempts={attempts} onPick={onPick} />);
    const inUse = screen.getByRole("radio", { name: "Using Greedy, score 91" });
    expect(inUse).toHaveAttribute("data-on", "");
    await user.click(inUse);
    flush();
    expect(onPick).not.toHaveBeenCalled();
  });

  it("formats every cost with the given formatter", () => {
    render(() => (
      <ParallelAttempts attempts={attempts} renderCost={(usd) => `${Math.round(usd * 100)}¢`} />
    ));
    expect(document.querySelectorAll(".ui-pac__meta")[0]).toHaveTextContent("3¢");
    expect(document.querySelector(".ui-pac__sum")?.textContent).toBe("3 of 3 done6¢");
  });

  it("renders no pick when nothing has finished", () => {
    render(() => (
      <ParallelAttempts
        attempts={[{ id: "r", name: "Only", approach: "x", status: "running", progress: 0.5 }]}
      />
    ));
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(document.querySelector(".ui-pac__row")).not.toHaveAttribute("data-picked");
  });
});
