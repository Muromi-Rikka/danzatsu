import { describe, expect, it } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { PlanVsActual, type PlanStep } from "./plan-vs-actual";

const seconds = (ms: number) => `${ms / 1000}s`;

const steps: PlanStep[] = [
  { id: "brief", title: "Read the brief", plan: 20000, start: 0, end: 16000 },
  { id: "layout", title: "Build the layout", plan: 60000, deps: ["brief"], start: 17000 },
  { id: "stripe", title: "Wire up Stripe", plan: 45000, deps: ["layout"] },
];

describe("PlanVsActual", () => {
  it("puts every step on one axis against its planned ghost", () => {
    render(() => (
      <PlanVsActual steps={steps} now={85000} task="Ship pricing" renderTime={seconds} />
    ));
    flush();
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(screen.getByText("Plan 125s")).toBeTruthy();
    expect(screen.getByText("ETA 130s")).toBeTruthy();
    expect(screen.getByText("+5s behind")).toBeTruthy();
    for (const row of rows) expect(row.querySelectorAll(".ui-pvac__ghost")).toHaveLength(1);
    expect(document.querySelector(".ui-pvac")?.getAttribute("style")).toContain(
      "--ui-pvac-rows: 3",
    );
  });

  it("reads how each step is doing against its plan", () => {
    render(() => <PlanVsActual steps={steps} now={85000} renderTime={seconds} />);
    flush();
    const [brief, layout, stripe] = screen.getAllByRole("listitem");
    if (!brief || !layout || !stripe) throw new Error("rows not found");
    expect(brief.getAttribute("aria-label")).toBe("Read the brief: took 16s, planned 20s");
    expect(layout.getAttribute("aria-label")).toBe(
      "Build the layout: running for 68s of 60s planned",
    );
    expect(stripe.getAttribute("aria-label")).toBe("Wire up Stripe: starts in about 0s");
  });

  it("draws a step's links while it is hovered", async () => {
    const user = userEvent.setup();
    render(() => <PlanVsActual steps={steps} now={85000} renderTime={seconds} />);
    flush();
    const rows = screen.getAllByRole("listitem");
    expect(document.querySelectorAll(".ui-pvac__link")).toHaveLength(0);
    await user.hover(rows[1]!);
    flush();
    expect(document.querySelectorAll(".ui-pvac__link")).toHaveLength(2);
    expect(rows[1]!.getAttribute("data-focus")).toBe("");
    expect(rows[0]!.getAttribute("data-lit")).toBe("");
    expect(rows[2]!.getAttribute("data-lit")).toBe("");
    expect(document.querySelector(".ui-pvac__body")?.getAttribute("data-focus")).toBe("");
  });

  it("tabs through the steps and shows what each one waits for", async () => {
    const user = userEvent.setup();
    render(() => <PlanVsActual steps={steps} now={85000} renderTime={seconds} />);
    flush();
    const rows = screen.getAllByRole("listitem");
    await user.tab();
    flush();
    expect(rows[0]!).toHaveFocus();
    expect(rows[0]!.getAttribute("data-focus")).toBe("");
    expect(document.querySelectorAll(".ui-pvac__link")).toHaveLength(1);
    await user.tab();
    flush();
    expect(rows[1]!).toHaveFocus();
    expect(rows[0]!.getAttribute("data-focus")).toBeNull();
    expect(document.querySelectorAll(".ui-pvac__link")).toHaveLength(2);
  });

  it("says early in words too, and tints the gap to the planned finish", () => {
    render(() => (
      <PlanVsActual
        steps={[
          { id: "a", title: "Draft", plan: 30000, start: 0, end: 20000 },
          { id: "b", title: "Review", plan: 10000, deps: ["a"], start: 21000, end: 29000 },
        ]}
        now={30000}
        renderTime={seconds}
      />
    ));
    flush();
    expect(screen.getByText("11s early")).toBeTruthy();
    expect(screen.getByText("Done 29s")).toBeTruthy();
    expect(document.querySelector(".ui-pvac__diff")?.getAttribute("data-late")).toBeNull();
    expect(document.querySelector(".ui-pvac__gap")?.getAttribute("data-state")).toBe("early");
  });

  it("turns the growing part of an overrunning step amber", () => {
    render(() => (
      <PlanVsActual
        steps={[
          { id: "a", title: "Draft", plan: 20000, start: 0 },
          { id: "b", title: "Review", plan: 10000, deps: ["a"] },
        ]}
        now={30000}
        renderTime={seconds}
      />
    ));
    flush();
    const over = document.querySelector(".ui-pvac__bar[data-kind='over']");
    expect(over).toBeTruthy();
    expect(over?.getAttribute("data-status")).toBe("running");
    expect(
      document.querySelector(".ui-pvac__bar[data-kind='actual']")?.hasAttribute("data-over"),
    ).toBe(true);
    expect(screen.getByText("+10s behind")).toBeTruthy();
  });

  it("shows a step's icon, and its spend once the row is focused", async () => {
    const user = userEvent.setup();
    render(() => (
      <PlanVsActual
        steps={[
          {
            id: "a",
            title: "Draft",
            plan: 20000,
            planCost: 1.03,
            start: 0,
            end: 26000,
            cost: 0.5,
            icon: <svg data-testid="icon" />,
          },
        ]}
        now={30000}
        renderTime={seconds}
      />
    ));
    flush();
    expect(screen.getByTestId("icon").closest(".ui-pvac__icon")).toBeTruthy();
    expect(
      document.querySelector(".ui-pvac__stats .ui-pvac__stat:nth-of-type(2) .ui-pvac__live")
        ?.textContent,
    ).toBe("$0.50");
    expect(screen.getByText("/ $1.03")).toBeTruthy();
    expect(document.querySelector(".ui-pvac__diff")?.getAttribute("data-late")).toBe("");
    await user.hover(screen.getByRole("listitem"));
    flush();
    expect(document.querySelector(".ui-pvac__cost")?.textContent).toBe("$0.50");
  });

  it("masks the expected finish line when the run is on plan", () => {
    render(() => (
      <PlanVsActual
        steps={[{ id: "a", title: "Draft", plan: 20000, start: 0, end: 20000 }]}
        now={20000}
        renderTime={seconds}
      />
    ));
    flush();
    const eta = document.querySelector(".ui-pvac__finish[data-kind='eta']");
    expect(eta?.hasAttribute("data-hidden")).toBe(true);
    expect(screen.getByText("On plan")).toBeTruthy();
  });
});
