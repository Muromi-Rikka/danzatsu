import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ParallelAttempts, type Attempt } from "./parallel-attempts";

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

const live: ComponentFixture<ParallelAttempts>[] = [];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<ParallelAttempts> {
  const fixture = TestBed.createComponent(ParallelAttempts);
  fixture.componentRef.setInput("attempts", attempts);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  live.push(fixture);
  return fixture;
}

function host(fixture: ComponentFixture<ParallelAttempts>): HTMLElement {
  return fixture.nativeElement;
}

function rows(fixture: ComponentFixture<ParallelAttempts>): HTMLElement[] {
  return Array.from(host(fixture).querySelectorAll<HTMLElement>(".ui-pac__row"));
}

function row(fixture: ComponentFixture<ParallelAttempts>, index: number): HTMLElement {
  const element = rows(fixture)[index];
  if (!element) throw new Error(`row ${index} is missing`);
  return element;
}

function radios(fixture: ComponentFixture<ParallelAttempts>): HTMLButtonElement[] {
  return Array.from(host(fixture).querySelectorAll<HTMLButtonElement>(".ui-pac__use"));
}

function radio(fixture: ComponentFixture<ParallelAttempts>, name: string): HTMLButtonElement {
  const found = radios(fixture).find((button) => button.getAttribute("aria-label") === name);
  if (!found) throw new Error(`radio ${name} is missing`);
  return found;
}

afterEach(() => {
  while (live.length) {
    const fixture = live.pop();
    fixture?.destroy();
  }
  document.body.replaceChildren();
});

describe("ParallelAttempts", () => {
  it("marks the best finished attempt and counts", () => {
    const fixture = mount({ task: "Geocode 200 addresses" });
    expect(radio(fixture, "Using Greedy, score 91").getAttribute("aria-checked")).toBe("true");
    expect(host(fixture).textContent).toContain("Best");
    expect(host(fixture).querySelector(".ui-pac__sum")?.textContent).toBe("3 of 3 done$0.06");
    expect(row(fixture, 0)).toHaveAttribute("data-best", "");
    expect(row(fixture, 1)).not.toHaveAttribute("data-best");
  });

  it("labels the radiogroup with the title", () => {
    const fixture = mount({ title: "Best of 3" });
    const group = host(fixture).querySelector(".ui-pac__panel")!;
    expect(group.getAttribute("role")).toBe("radiogroup");
    const label = document.getElementById(group.getAttribute("aria-labelledby")!);
    expect(label?.textContent).toBe("Best of 3");
  });

  it("picks another attempt and reports it", async () => {
    const onPick = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onPick.subscribe(onPick);
    const user = userEvent.setup();
    await user.click(radio(fixture, "Use Batched, score 78"));
    fixture.detectChanges();
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "a2" }));
    expect(radio(fixture, "Using Batched, score 78").getAttribute("aria-checked")).toBe("true");
    expect(radio(fixture, "Use Greedy, score 91").getAttribute("aria-checked")).toBe("false");
    expect(row(fixture, 1)).toHaveAttribute("data-picked", "");
    expect(row(fixture, 0)).toHaveAttribute("data-quiet", "");
    expect(row(fixture, 1)).not.toHaveAttribute("data-quiet");
  });

  it("honours a controlled pick", () => {
    const fixture = mount({ picked: "a2" });
    expect(radio(fixture, "Using Batched, score 78").getAttribute("aria-checked")).toBe("true");
    expect(row(fixture, 1)).toHaveAttribute("data-picked", "");
  });

  it("shows running progress but no pick button", () => {
    const fixture = mount({
      attempts: [
        {
          id: "a3",
          name: "Cache",
          approach: "Warm the cache first",
          status: "running",
          progress: 0.4,
          step: "Fetching",
          cost: 0.01,
        },
      ],
    });
    expect(radios(fixture)).toHaveLength(0);
    expect(host(fixture).textContent).toContain("40%");
    expect(host(fixture).textContent).toContain("Fetching");
    expect(row(fixture, 0)).toHaveAttribute("data-status", "running");
    expect(row(fixture, 0).style.getPropertyValue("--p")).toBe("0.4");
    expect(row(fixture, 0).style.getPropertyValue("--i")).toBe("0");
  });

  it("fills a finished bar and keeps a failed one where it stopped", () => {
    const fixture = mount({
      attempts: [
        { id: "d", name: "Done", approach: "x", status: "done", score: 90 },
        {
          id: "f",
          name: "Broken",
          approach: "y",
          status: "failed",
          progress: 0.3,
          note: "Tests failed",
        },
      ],
    });
    expect(row(fixture, 0).style.getPropertyValue("--p")).toBe("1");
    expect(row(fixture, 1).style.getPropertyValue("--p")).toBe("0.3");
    expect(row(fixture, 1)).toHaveAttribute("data-status", "failed");
    expect(row(fixture, 1).querySelector(".ui-pac__failed")?.textContent).toContain("Failed");
    expect(row(fixture, 1).querySelector(".ui-pac__line")?.textContent).toContain("Tests failed");
    expect(
      radios(fixture).some((button) => button.getAttribute("aria-label") === "Broken, 0"),
    ).toBe(false);
  });

  it("shows the outcome line in place of the step once finished", () => {
    const fixture = mount();
    expect(row(fixture, 0).querySelector(".ui-pac__line")?.textContent).toContain(
      "312 rows written",
    );
    expect(row(fixture, 1).querySelector(".ui-pac__line")?.textContent).toContain("Done");
  });

  it("shows a model label beside the name when given", () => {
    const fixture = mount({
      attempts: [
        {
          id: "m",
          name: "Plan A",
          model: "Opus 5.5",
          approach: "Rewrite",
          status: "running",
          progress: 0.5,
        },
      ],
    });
    expect(host(fixture).querySelector(".ui-pac__model")?.textContent).toContain("Opus 5.5");
  });

  it("keeps the cost under the score, hidden while the use button shows", () => {
    const fixture = mount();
    const metas = Array.from(host(fixture).querySelectorAll<HTMLElement>(".ui-pac__meta"));
    expect(metas[0]).toHaveTextContent("$0.03");
    expect(metas[0]).toHaveAttribute("data-hide");
    expect(metas[2]).toHaveAttribute("data-hide");
  });

  it("reaches every finished attempt's radio with Tab and uses it with Enter", async () => {
    const onPick = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onPick.subscribe(onPick);
    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toBe(radio(fixture, "Using Greedy, score 91"));
    await user.tab();
    expect(document.activeElement).toBe(radio(fixture, "Use Batched, score 78"));
    await user.keyboard("{Enter}");
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "a2" }));
  });

  it("uses the focused attempt with Space", async () => {
    const onPick = vi.fn();
    const fixture = mount({ picked: null });
    fixture.componentInstance.onPick.subscribe(onPick);
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard(" ");
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "a1" }));
  });

  it("does not re-pick the attempt already in use", async () => {
    const onPick = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onPick.subscribe(onPick);
    const user = userEvent.setup();
    const inUse = radio(fixture, "Using Greedy, score 91");
    expect(inUse).toHaveAttribute("data-on", "");
    await user.click(inUse);
    expect(onPick).not.toHaveBeenCalled();
  });

  it("formats every cost with the given formatter", () => {
    const fixture = mount({ renderCost: (usd: number) => `${Math.round(usd * 100)}¢` });
    const metas = Array.from(host(fixture).querySelectorAll<HTMLElement>(".ui-pac__meta"));
    expect(metas[0]).toHaveTextContent("3¢");
    expect(host(fixture).querySelector(".ui-pac__sum")?.textContent).toBe("3 of 3 done6¢");
  });

  it("renders no pick when nothing has finished", () => {
    const fixture = mount({
      attempts: [{ id: "r", name: "Only", approach: "x", status: "running", progress: 0.5 }],
    });
    expect(radios(fixture)).toHaveLength(0);
    expect(row(fixture, 0)).not.toHaveAttribute("data-picked");
  });
});
