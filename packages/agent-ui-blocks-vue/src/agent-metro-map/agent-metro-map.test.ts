import { nextTick } from "vue";
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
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

describe("AgentMetroMap", () => {
  it("names every station with its lines and state, spelling out interchanges", () => {
    render(AgentMetroMap, { props: { title: "Ship v2.4", lines, stations } });
    expect(screen.getByRole("region", { name: "Ship v2.4" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Brief, Planner line, a train is here" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", {
        name: "Split work – interchange, Planner and Coder lines, not reached yet",
      }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", {
        name: "Review – interchange, Planner and Coder lines, waiting for you",
      }),
    ).toBeDefined();
  });

  it("reads a line as its agent, model, where the train is and how far it has come", () => {
    render(AgentMetroMap, { props: { lines, stations } });
    expect(
      screen.getByRole("button", {
        name: "Planner line, Claude Opus 5.5 – at Brief, 0 of 3 stations",
      }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", {
        name: "Coder line, GPT-5.5 Codex – at Split work, 0 of 3 stations",
      }),
    ).toBeDefined();
  });

  it("opens a station card with Enter and closes it with Escape, focus going back", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const mounted = render(AgentMetroMap, {
      props: { lines, stations, onSelect },
    });
    const container = mounted.container;
    const station = screen.getByRole("button", { name: /^Brief,/ });
    station.focus();
    await user.keyboard("{Enter}");
    expect(station.getAttribute("aria-expanded")).toBe("true");
    const card = container.querySelector(".ui-ammc__card");
    expect(card?.getAttribute("role")).toBe("dialog");
    expect(card?.getAttribute("aria-label")).toBe("Brief");
    expect(onSelect).toHaveBeenCalledWith({ station: stations[0] });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(station).toHaveFocus());
    expect(station.getAttribute("aria-expanded")).toBe("false");
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("puts Approve first in a waiting station's card and reports the answer", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const onReject = vi.fn();
    const mounted = render(AgentMetroMap, {
      props: { lines, stations, onApprove, onReject },
    });
    const container = mounted.container;
    const review = screen.getByRole("button", { name: /^Review –/ });
    review.focus();
    await user.keyboard("{Enter}");
    const approve = container.querySelector<HTMLButtonElement>(
      ".ui-ammc__card-actions .ui-ammc__btn--primary",
    );
    expect(approve?.textContent).toBe("Approve");
    if (!approve) throw new Error("no approve button");
    await user.click(approve);
    expect(onApprove).toHaveBeenCalledWith(stations[3]);
    expect(review.getAttribute("aria-expanded")).toBe("false");
  });

  it("lists a line's stops in its card, marking what the train passed", async () => {
    const user = userEvent.setup();
    const mounted = render(AgentMetroMap, {
      props: { lines: [{ ...lines[0]!, at: "split" }, lines[1]!], stations },
    });
    const container = mounted.container;
    await user.click(screen.getByRole("button", { name: /^Planner line/ }));
    const card = container.querySelector(".ui-ammc__card");
    expect(card?.getAttribute("aria-label")).toBe("Planner line");
    const stops = card?.querySelectorAll(".ui-ammc__card-stops > li") ?? [];
    expect(stops).toHaveLength(3);
    expect(stops[0]?.hasAttribute("data-passed")).toBe(true);
    expect(stops[1]?.hasAttribute("data-here")).toBe(true);
    expect(stops[2]?.hasAttribute("data-passed")).toBe(false);
  });

  it("draws a train at a running line's station and rings the stations it reached", () => {
    const mounted = render(AgentMetroMap, { props: { lines, stations } });
    const container = mounted.container;
    expect(container.querySelectorAll(".ui-ammc__train")).toHaveLength(1);
    const rings = [...container.querySelectorAll(".ui-ammc__ring")];
    expect(rings).toHaveLength(4);
    expect(rings.filter((ring) => ring.getAttribute("data-state") === "now")).toHaveLength(1);
    expect(rings.filter((ring) => ring.getAttribute("data-state") === "ahead")).toHaveLength(2);
    expect(rings.filter((ring) => ring.getAttribute("data-state") === "waiting")).toHaveLength(1);
  });

  it("glides a moving train along the new rail, sweeps the light and lands", async () => {
    vi.useFakeTimers({
      toFake: [
        "performance",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "setTimeout",
        "clearTimeout",
      ],
    });
    Object.defineProperty(SVGElement.prototype, "getTotalLength", {
      configurable: true,
      value: () => 200,
    });
    Object.defineProperty(SVGElement.prototype, "getPointAtLength", {
      configurable: true,
      value: (distance: number) => ({ x: Math.round(distance), y: 140 }),
    });
    try {
      const mounted = render(AgentMetroMap, {
        props: { lines: [{ ...lines[0]!, at: "brief" }, lines[1]!], stations },
      });
      await mounted.rerender({ lines: [{ ...lines[0]!, at: "split" }, lines[1]!] });

      expect(mounted.container.querySelectorAll(".ui-ammc__rail--grow")).toHaveLength(1);
      expect(mounted.container.querySelectorAll(".ui-ammc__light path")).toHaveLength(8);
      expect(mounted.container.querySelector(".ui-ammc__probe")).not.toBeNull();
      const train = mounted.container.querySelector<HTMLElement>(".ui-ammc__train");
      if (!train) throw new Error("no train");

      await vi.advanceTimersByTimeAsync(16);
      // The first frame comes from the rail's start, not from the stop it reached.
      expect(train.style.transform).toContain("translate(0px");

      await vi.advanceTimersByTimeAsync(1200);
      await nextTick();
      expect(mounted.container.querySelectorAll(".ui-ammc__rail--grow")).toHaveLength(0);
    } finally {
      vi.useRealTimers();
      Reflect.deleteProperty(SVGElement.prototype, "getTotalLength");
      Reflect.deleteProperty(SVGElement.prototype, "getPointAtLength");
    }
  });

  it("draws the line behind the train solid and dims the stretch ahead", () => {
    const mounted = render(AgentMetroMap, {
      props: { lines: [{ ...lines[0]!, at: "split" }, lines[1]!], stations },
    });
    const container = mounted.container;
    const line = container.querySelector(".ui-ammc__line");
    expect(line?.querySelector(".ui-ammc__rail")).not.toBeNull();
    expect(line?.querySelector(".ui-ammc__rail--ahead")).not.toBeNull();
  });

  it("follows the line's height with a pixel mark on each train", () => {
    const mounted = render(AgentMetroMap, { props: { lines, stations } });
    const container = mounted.container;
    const mark = container.querySelector(".ui-ammc__train .ui-ammc__mark");
    expect(mark?.querySelectorAll("i")).toHaveLength(9);
    expect(mark?.hasAttribute("data-busy")).toBe(true);
  });

  it("dims everything but the line under the pointer", async () => {
    const user = userEvent.setup();
    const mounted = render(AgentMetroMap, { props: { lines, stations } });
    const container = mounted.container;
    await user.hover(screen.getByRole("button", { name: /^Coder line/ }));
    const lit = container.querySelector(".ui-ammc__line[data-lit]");
    expect(lit).not.toBeNull();
    expect(container.querySelector(".ui-ammc__canvas")?.hasAttribute("data-focus")).toBe(true);
    expect(container.querySelectorAll(".ui-ammc__station[data-dim]").length).toBeGreaterThan(0);
  });

  it("leaves out stations without a place on the grid and stops that do not exist", () => {
    const mounted = render(AgentMetroMap, {
      props: {
        lines: [{ ...lines[0]!, stations: ["brief", "ghost", "review"] }],
        stations: [...stations, { id: "loose", label: "Loose", col: Number.NaN, row: 0 }],
      },
    });
    const container = mounted.container;
    expect(container.querySelectorAll(".ui-ammc__station")).toHaveLength(4);
    expect(screen.queryByRole("button", { name: /^Loose,/ })).toBeNull();
  });

  it("says so when there is nothing to draw", () => {
    render(AgentMetroMap, { props: { lines: [], stations: [], title: "Empty" } });
    expect(screen.getByText("No lines yet")).toBeDefined();
  });
});
