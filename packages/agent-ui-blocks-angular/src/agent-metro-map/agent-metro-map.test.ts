import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentMetroMap, type MetroLine, type MetroStation } from "./agent-metro-map";

const stations: MetroStation[] = [
  { id: "brief", label: "Brief", col: 0, row: 1 },
  { id: "split", label: "Split work", col: 1, row: 1 },
  { id: "code", label: "Write fix", col: 2, row: 0, labelSide: "above" },
  { id: "review", label: "Review", col: 3, row: 1, status: "waiting", detail: "Needs a human" },
];

const lines: MetroLine[] = [
  {
    id: "planner",
    name: "Planner",
    model: "Claude Opus 5.5",
    at: "brief",
    status: "running",
    stations: ["brief", "split", "review"],
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-5.5 Codex",
    at: "split",
    stations: ["split", "code", "review"],
  },
];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<AgentMetroMap> {
  const fixture = TestBed.createComponent(AgentMetroMap);
  fixture.componentRef.setInput("lines", lines);
  fixture.componentRef.setInput("stations", stations);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentMetroMap>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function button(fixture: ComponentFixture<AgentMetroMap>, name: string | RegExp): HTMLElement {
  const match = [...root(fixture).querySelectorAll<HTMLElement>("button")].find((item) => {
    const label = item.getAttribute("aria-label") ?? "";
    return typeof name === "string" ? label === name : name.test(label);
  });
  expect(match, `button "${String(name)}"`).toBeDefined();
  return match!;
}

function card(fixture: ComponentFixture<AgentMetroMap>): HTMLElement | null {
  return root(fixture).querySelector(".ui-ammc__card");
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("AgentMetroMap", () => {
  it("names every station with its lines and state, spelling out interchanges", () => {
    const fixture = mount({ title: "Ship v2.4" });

    expect(root(fixture).querySelector("section")).toHaveAttribute("aria-label", "Ship v2.4");
    expect(button(fixture, "Brief, Planner line, a train is here")).toBeInTheDocument();
    expect(
      button(fixture, "Split work – interchange, Planner and Coder lines, not reached yet"),
    ).toBeInTheDocument();
    expect(
      button(fixture, "Review – interchange, Planner and Coder lines, waiting for you"),
    ).toBeInTheDocument();
  });

  it("reads a line as its agent, model, where the train is and how far it has come", () => {
    const fixture = mount();

    expect(
      button(fixture, "Planner line, Claude Opus 5.5 – at Brief, 0 of 3 stations"),
    ).toBeInTheDocument();
    expect(
      button(fixture, "Coder line, GPT-5.5 Codex – at Split work, 0 of 3 stations"),
    ).toBeInTheDocument();
  });

  it("opens a station card with Enter and closes it with Escape, focus going back", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(AgentMetroMap);
    fixture.componentInstance.onSelect.subscribe(onSelect);
    fixture.componentRef.setInput("lines", lines);
    fixture.componentRef.setInput("stations", stations);
    fixture.detectChanges();

    const station = button(fixture, /^Brief,/);
    station.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(station).toHaveAttribute("aria-expanded", "true");
    expect(card(fixture)?.getAttribute("role")).toBe("dialog");
    expect(card(fixture)?.getAttribute("aria-label")).toBe("Brief");
    expect(onSelect).toHaveBeenCalledWith({ station: stations[0] });

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(station).toHaveFocus();
    });
    expect(station).toHaveAttribute("aria-expanded", "false");
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("puts Approve first in a waiting station's card and reports the answer", async () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(AgentMetroMap);
    fixture.componentInstance.onApprove.subscribe(onApprove);
    fixture.componentInstance.onReject.subscribe(onReject);
    fixture.componentRef.setInput("lines", lines);
    fixture.componentRef.setInput("stations", stations);
    fixture.detectChanges();

    const review = button(fixture, /^Review –/);
    review.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    const approve = root(fixture).querySelector<HTMLElement>(
      ".ui-ammc__card-actions .ui-ammc__btn--primary",
    );
    expect(approve?.textContent?.trim()).toBe("Approve");
    if (!approve) throw new Error("no approve button");
    await user.click(approve);
    fixture.detectChanges();
    expect(onApprove).toHaveBeenCalledWith(stations[3]);
    expect(review).toHaveAttribute("aria-expanded", "false");
  });

  it("lists a line's stops in its card, marking what the train passed", async () => {
    const user = userEvent.setup();
    const fixture = mount({
      lines: [{ ...lines[0]!, at: "split" }, lines[1]!],
    });
    await user.click(button(fixture, /^Planner line/));
    fixture.detectChanges();

    const dialog = card(fixture)!;
    expect(dialog.getAttribute("aria-label")).toBe("Planner line");
    const stops = dialog.querySelectorAll(".ui-ammc__card-stops > li");
    expect(stops).toHaveLength(3);
    expect(stops[0]?.hasAttribute("data-passed")).toBe(true);
    expect(stops[1]?.hasAttribute("data-here")).toBe(true);
    expect(stops[2]?.hasAttribute("data-passed")).toBe(false);
  });

  it("draws a train at a running line's station and rings the stations it reached", () => {
    const fixture = mount();

    expect(root(fixture).querySelectorAll(".ui-ammc__train")).toHaveLength(1);
    const rings = [...root(fixture).querySelectorAll(".ui-ammc__ring")];
    expect(rings).toHaveLength(4);
    expect(rings.filter((ring) => ring.getAttribute("data-state") === "now")).toHaveLength(1);
    expect(rings.filter((ring) => ring.getAttribute("data-state") === "ahead")).toHaveLength(2);
    expect(rings.filter((ring) => ring.getAttribute("data-state") === "waiting")).toHaveLength(1);
  });

  it("glides a moving train along the new rail, sweeps the light and lands", () => {
    const fixture = mount({ lines: [{ ...lines[0]!, at: "brief" }, lines[1]!] });
    const train = root(fixture).querySelector<HTMLElement>(".ui-ammc__train")!;
    expect(train.style.transform).toContain("translate(34px");

    const frames: FrameRequestCallback[] = [];
    const raf = vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    Object.defineProperty(SVGElement.prototype, "getTotalLength", {
      configurable: true,
      value: () => 200,
    });
    Object.defineProperty(SVGElement.prototype, "getPointAtLength", {
      configurable: true,
      value: (length: number) => ({ x: length, y: 140 }),
    });

    fixture.componentRef.setInput("lines", [{ ...lines[0]!, at: "split" }]);
    fixture.detectChanges();

    expect(root(fixture).querySelectorAll(".ui-ammc__rail--grow")).toHaveLength(1);
    expect(root(fixture).querySelectorAll(".ui-ammc__light path")).toHaveLength(8);
    expect(root(fixture).querySelector(".ui-ammc__probe")).not.toBeNull();
    // The train starts from the stop it left, not from the stop it reached.
    expect(train.style.transform).toContain("translate(34px");

    const frame = frames.shift();
    expect(frame).toBeDefined();
    const landAt = performance.now() + 2000;
    frame!(landAt);
    for (const pending of frames.splice(0)) pending(landAt);
    // The last frame lands the train on the rail's end before the map commits.
    expect(train.style.transform).toContain("translate(200px");
    fixture.detectChanges();
    expect(root(fixture).querySelectorAll(".ui-ammc__rail--grow")).toHaveLength(0);
    raf.mockRestore();
    Reflect.deleteProperty(SVGElement.prototype, "getTotalLength");
    Reflect.deleteProperty(SVGElement.prototype, "getPointAtLength");
  });

  it("draws the line behind the train solid and dims the stretch ahead", () => {
    const fixture = mount({ lines: [{ ...lines[0]!, at: "split" }, lines[1]!] });

    const line = root(fixture).querySelector(".ui-ammc__line");
    expect(line?.querySelector(".ui-ammc__rail")).not.toBeNull();
    expect(line?.querySelector(".ui-ammc__rail--ahead")).not.toBeNull();
  });

  it("follows the line's height with a pixel mark on each train", () => {
    const fixture = mount();

    const mark = root(fixture).querySelector(".ui-ammc__train .ui-ammc__mark");
    expect(mark?.querySelectorAll("i")).toHaveLength(9);
    expect(mark).toHaveAttribute("data-busy");
  });

  it("dims everything but the line under the pointer", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const coder = button(fixture, /^Coder line/);
    await user.hover(coder);
    fixture.detectChanges();

    expect(root(fixture).querySelector(".ui-ammc__line[data-lit]")).not.toBeNull();
    expect(root(fixture).querySelector(".ui-ammc__canvas")?.hasAttribute("data-focus")).toBe(true);
    expect(root(fixture).querySelectorAll(".ui-ammc__station[data-dim]").length).toBeGreaterThan(0);
  });

  it("leaves out stations without a place on the grid and stops that do not exist", () => {
    const fixture = mount({
      lines: [{ ...lines[0]!, stations: ["brief", "ghost", "review"] }],
      stations: [...stations, { id: "loose", label: "Loose", col: Number.NaN, row: 0 }],
    });

    expect(root(fixture).querySelectorAll(".ui-ammc__station")).toHaveLength(4);
    const loose = [...root(fixture).querySelectorAll<HTMLElement>("button")].find((item) =>
      (item.getAttribute("aria-label") ?? "").startsWith("Loose,"),
    );
    expect(loose).toBeUndefined();
  });

  it("says so when there is nothing to draw", () => {
    const fixture = mount({ lines: [], stations: [], title: "Empty" });

    expect(root(fixture).textContent).toContain("No lines yet");
  });
});
