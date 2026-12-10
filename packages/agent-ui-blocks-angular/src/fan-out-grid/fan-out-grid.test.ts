import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FanoutGrid, type FanoutTask } from "./fan-out-grid";

const tasks: FanoutTask[] = [
  { id: "a", label: "Northwind", status: "done", worker: "w1", start: 0, end: 4000, cost: 0.02 },
  { id: "b", label: "Contoso", status: "running", worker: "w2", start: 1000 },
  { id: "c", label: "Fabrikam", status: "failed", cost: 0.01, error: "Timed out", attempts: 2 },
  { id: "d", label: "Tailspin", status: "queued", start: 6000, end: 9000 },
];

const live: ComponentFixture<FanoutGrid>[] = [];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<FanoutGrid> {
  const fixture = TestBed.createComponent(FanoutGrid);
  fixture.componentRef.setInput("tasks", tasks);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  live.push(fixture);
  return fixture;
}

function host(fixture: ComponentFixture<FanoutGrid>): HTMLElement {
  return fixture.nativeElement;
}

function cells(fixture: ComponentFixture<FanoutGrid>): HTMLElement[] {
  return Array.from(host(fixture).querySelectorAll<HTMLElement>(".ui-fogc__cell"));
}

function button(fixture: ComponentFixture<FanoutGrid>, text: string): HTMLButtonElement {
  const found = Array.from(host(fixture).querySelectorAll<HTMLButtonElement>("button")).find(
    (element) => element.textContent?.includes(text),
  );
  if (!found) throw new Error(`button ${text} is missing`);
  return found;
}

afterEach(() => {
  while (live.length) {
    const fixture = live.pop();
    fixture?.destroy();
  }
  document.body.replaceChildren();
});

describe("FanoutGrid", () => {
  it("counts the work and its cost", () => {
    const fixture = mount({ job: "Enrich 240 leads", workers: 2, now: 3000 });
    expect(host(fixture).querySelector(".ui-fogc__sum")?.textContent).toContain("1 / 4");
    expect(host(fixture).textContent).toContain("$0.03");
    expect(host(fixture).textContent).toContain("3.0s so far");
  });

  it("shows the details of the cell the arrow keys walk to", async () => {
    const fixture = mount({ now: 3000 });
    const user = userEvent.setup();
    await user.tab();
    const grid = host(fixture).querySelector(".ui-fogc__grid")!;
    expect(document.activeElement).toBe(grid);
    expect(grid.getAttribute("aria-label")).toContain("4 tasks");
    await user.keyboard("{End}");
    expect(cells(fixture)[3]).toHaveAttribute("data-on");
    expect(host(fixture).textContent).toContain("Tailspin");
    await user.keyboard("{ArrowLeft}");
    expect(cells(fixture)[2]).toHaveAttribute("data-on");
    expect(host(fixture).textContent).toContain("Fabrikam");
    expect(host(fixture).textContent).toContain("Timed out");
    await user.keyboard("{Home}");
    expect(cells(fixture)[0]).toHaveAttribute("data-on");
    expect(host(fixture).textContent).toContain("Northwind");
  });

  it("keeps the details with Enter and lets them go with Esc", async () => {
    const onSelect = vi.fn();
    const fixture = mount({ now: 3000 });
    fixture.componentInstance.onSelect.subscribe(onSelect);
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard("{ArrowRight}{Enter}");
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "b" }));
    expect(cells(fixture)[1]).toHaveAttribute("data-pinned");
    await user.keyboard("{Escape}");
    expect(onSelect).toHaveBeenLastCalledWith(null);
    expect(cells(fixture)[1]).not.toHaveAttribute("data-pinned");
    expect(host(fixture).textContent).not.toContain("Contoso");
  });

  it("opens a cell's details on hover and pins it when clicked", async () => {
    const onSelect = vi.fn();
    const fixture = mount({ now: 3000 });
    fixture.componentInstance.onSelect.subscribe(onSelect);
    const user = userEvent.setup();
    await user.hover(cells(fixture)[2]!);
    expect(host(fixture).textContent).toContain("Fabrikam");
    expect(host(fixture).textContent).toContain("2 attempts");
    await user.click(cells(fixture)[2]!);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "c" }));
    expect(cells(fixture)[2]).toHaveAttribute("data-pinned");
    await user.click(cells(fixture)[0]!);
    expect(cells(fixture)[2]).not.toHaveAttribute("data-pinned");
    expect(cells(fixture)[0]).toHaveAttribute("data-pinned");
  });

  it("shows only one state from the tray and dims the rest", async () => {
    const fixture = mount();
    const user = userEvent.setup();
    const running = button(fixture, "running");
    await user.click(running);
    fixture.detectChanges();
    expect(running).toHaveAttribute("aria-pressed", "true");
    expect(cells(fixture)[1]).not.toHaveAttribute("data-dim");
    expect(cells(fixture)[0]).toHaveAttribute("data-dim");
    expect(button(fixture, "done")).toHaveAttribute("data-off");
    expect(button(fixture, "failed")).not.toHaveAttribute("data-zero");
  });

  it("hides the zero counts in the wide layout", () => {
    const quiet = tasks.map((task) => ({ ...task, status: "queued" as const }));
    const fixture = mount({ tasks: quiet });
    expect(button(fixture, "failed")).toHaveAttribute("data-zero");
    expect(button(fixture, "retrying")).toHaveAttribute("data-zero");
    expect(button(fixture, "done")).not.toHaveAttribute("data-zero");
  });

  it("sends the failed ids to onRetry", async () => {
    const onRetry = vi.fn();
    const fixture = mount({ retryable: true });
    fixture.componentInstance.onRetry.subscribe(onRetry);
    const user = userEvent.setup();
    await user.click(button(fixture, "Retry failed"));
    expect(onRetry).toHaveBeenCalledWith(["c"]);
  });

  it("announces progress in steps of ten percent", () => {
    const fixture = mount();
    const live = host(fixture).querySelector(".ui-fogc__sr");
    expect(live).toHaveAttribute("data-step", "5");
    expect(live).toHaveTextContent("1 of 4 done, 1 failed.");
  });

  it("speaks milliseconds and small change the way the grid does", () => {
    const tiny: FanoutTask[] = [{ id: "a", label: "A", status: "running", start: 0, cost: 0.0054 }];
    const fixture = mount({ tasks: tiny, now: 510 });
    expect(host(fixture).textContent).toContain("510ms so far");
    expect(host(fixture).textContent).toContain("$0.005");
  });

  it("marks the clock as done once every task lands", () => {
    const allDone: FanoutTask[] = tasks.map((task) => ({ ...task, status: "done" }));
    const fixture = mount({ tasks: allDone, now: 9000 });
    expect(host(fixture).querySelector(".ui-fogc__time")).toHaveTextContent("Finished in 9.0s");
    expect(host(fixture).querySelector(".ui-fogc__time")).toHaveAttribute("data-done");
    expect((host(fixture).querySelector(".ui-fogc__sr")?.textContent ?? "").trim()).toBe(
      "Finished: 4 done, 0 failed, $0.03.",
    );
  });
});
