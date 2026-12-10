import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AgentHandoff,
  type Relay,
  type RelayAgent,
  type RelayItem,
  type RelayTask,
} from "./agent-handoff";

const agents: RelayAgent[] = [
  {
    id: "r",
    name: "Researcher",
    model: "Opus 5.5",
    description: "reads sources",
    cost: 1.24,
    tools: [{ name: "web search", detail: "24 calls" }],
  },
  { id: "w", name: "Writer", model: "GPT-5", description: "writes the brief", cost: 0.57 },
  { id: "e", name: "Editor", model: "Gemini Pro", description: "tightens it", cost: 0.3 },
];
const items: RelayItem[] = [
  { id: "i1", label: "brief.md", kind: "file" },
  { id: "i2", label: "38% growth", kind: "fact" },
  { id: "i3", label: "competitor list", kind: "source", lost: true, why: "The source timed out." },
];
const relays: Relay[] = [
  { id: "h1", from: "r", to: "w", task: "Brief", items: ["i1", "i2"] },
  { id: "h2", from: "w", to: "e", task: "Draft", items: ["i3"] },
];
const tasks: RelayTask[] = [
  { id: "t1", title: "Brief", status: "done", agent: "r" },
  { id: "t2", title: "Draft", status: "working" },
  { id: "t3", title: "Polish", status: "todo", agent: "r" },
];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<AgentHandoff> {
  const fixture = TestBed.createComponent(AgentHandoff);
  fixture.componentRef.setInput("agents", agents);
  fixture.componentRef.setInput("relays", relays);
  fixture.componentRef.setInput("items", items);
  fixture.componentRef.setInput("tasks", tasks);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentHandoff>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function buttonByLabel(fixture: ComponentFixture<AgentHandoff>, label: string): HTMLElement | null {
  return root(fixture).querySelector<HTMLElement>(`[role="button"][aria-label="${label}"]`);
}

function buttonStartingWith(
  fixture: ComponentFixture<AgentHandoff>,
  start: string,
): HTMLButtonElement {
  const buttons = [...root(fixture).querySelectorAll<HTMLButtonElement>(".ui-ahc__card-main")];
  const found = buttons.find((button) => (button.textContent ?? "").trim().startsWith(start));
  if (!found) throw new Error(`no card starting with ${start}`);
  return found;
}

function buttonContaining(
  fixture: ComponentFixture<AgentHandoff>,
  text: string,
): HTMLButtonElement {
  const buttons = [...root(fixture).querySelectorAll<HTMLButtonElement>("button")];
  const found = buttons.find((button) => (button.textContent ?? "").includes(text));
  if (!found) throw new Error(`no button containing ${text}`);
  return found;
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("AgentHandoff", () => {
  it("lays out the relay, the columns and what was handed over", () => {
    const fixture = mount();

    expect(buttonByLabel(fixture, "Researcher – Polish")).not.toBeNull();
    const column = root(fixture).querySelector<HTMLElement>(
      'section[aria-label="Handed from Researcher to Writer"]',
    );
    expect(column).not.toBeNull();
    expect(column?.textContent).toContain("Brief");
    expect(column?.textContent).toContain("brief.md, 38% growth");
    expect(column?.querySelector(".ui-ahc__lane-n")?.textContent?.trim()).toBe("1");
    expect(
      root(fixture).querySelector('section[aria-label="Handed from Writer to Editor"]'),
    ).not.toBeNull();
  });

  it("opens a card in place and restores a lost item", async () => {
    const user = userEvent.setup();
    const onRestore = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onRestore.subscribe(onRestore);

    const card = buttonStartingWith(fixture, "Draft");
    expect(card.getAttribute("aria-expanded")).toBe("false");
    await user.click(card);
    fixture.detectChanges();
    expect(card.getAttribute("aria-expanded")).toBe("true");

    const lost = buttonContaining(fixture, "competitor list");
    expect(lost.getAttribute("aria-expanded")).toBe("false");
    await user.click(lost);
    fixture.detectChanges();
    expect(root(fixture).textContent).toContain("The source timed out.");

    await user.click(buttonContaining(fixture, "Add back"));
    fixture.detectChanges();
    expect(onRestore).toHaveBeenCalledWith({
      relay: expect.objectContaining({ id: "h2" }),
      item: expect.objectContaining({ id: "i3" }),
    });
  });

  it("picks a card up and hands it to a later agent", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onAssign.subscribe(onAssign);

    const card = buttonStartingWith(fixture, "Brief");
    await user.dblClick(card);
    fixture.detectChanges();
    expect(card.getAttribute("aria-pressed")).toBe("true");

    await user.click(buttonByLabel(fixture, "Give the task to Writer") as HTMLElement);
    fixture.detectChanges();
    expect(onAssign).toHaveBeenCalledWith({
      task: expect.objectContaining({ id: "t1" }),
      agent: expect.objectContaining({ id: "w" }),
    });
    expect(card.getAttribute("aria-pressed")).toBe("false");
  });

  it("supports the keyboard hand-off and the peek", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onAssign.subscribe(onAssign);

    const agent = buttonByLabel(fixture, "Researcher – Polish") as HTMLElement;
    agent.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-ahc__peek")).not.toBeNull();

    await user.click(root(fixture).querySelector<HTMLElement>(".ui-ahc__peek-x") as HTMLElement);
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-ahc__peek")).toBeNull();

    const card = buttonStartingWith(fixture, "Brief");
    await user.dblClick(card);
    fixture.detectChanges();
    (buttonByLabel(fixture, "Give the task to Writer") as HTMLElement).focus();
    await user.keyboard(" ");
    fixture.detectChanges();
    expect(onAssign).toHaveBeenCalledWith({
      task: expect.objectContaining({ id: "t1" }),
      agent: expect.objectContaining({ id: "w" }),
    });
  });

  it("shows a ghost while a card is carried", () => {
    const fixture = mount();
    const card = buttonStartingWith(fixture, "Brief");
    card.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        clientX: 20,
        clientY: 20,
        pointerId: 1,
      }),
    );
    card.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        clientX: 120,
        clientY: 80,
        pointerId: 1,
      }),
    );
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-ahc__ghost")).not.toBeNull();

    card.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-ahc__ghost")).toBeNull();
  });

  it("covers the empty relay, the empty lane and the working status", () => {
    const fixture = TestBed.createComponent(AgentHandoff);
    fixture.componentRef.setInput("agents", []);
    fixture.componentRef.setInput("relays", []);
    fixture.componentRef.setInput("items", items);
    fixture.componentRef.setInput("tasks", tasks);
    fixture.detectChanges();
    expect(root(fixture).textContent).toContain("No agents yet");

    fixture.componentRef.setInput(
      "agents",
      agents.map((agent) => ({ ...agent, status: agent.id === "r" ? "working" : "idle" })),
    );
    fixture.componentRef.setInput("tasks", [
      { id: "t1", title: "Brief", status: "working", agent: "r" },
    ]);
    fixture.detectChanges();
    expect(root(fixture).textContent).toContain("Working");
    expect(root(fixture).querySelector(".ui-ahc__spin")).not.toBeNull();
    const empty = [...root(fixture).querySelectorAll(".ui-ahc__lane-empty")];
    expect(empty).toHaveLength(2);
    expect(empty[0]?.textContent).toContain("Nothing handed over yet");
  });

  it("keeps the handed-over columns mounted when agent objects refresh", () => {
    const fixture = mount();
    const columns = [...root(fixture).querySelectorAll(".ui-ahc__col")];
    fixture.componentRef.setInput(
      "agents",
      agents.map((agent) => ({ ...agent, cost: (agent.cost ?? 0) + 0.01 })),
    );
    fixture.detectChanges();
    const after = [...root(fixture).querySelectorAll(".ui-ahc__col")];
    expect(after).toHaveLength(columns.length);
    after.forEach((column, index) => expect(column).toBe(columns[index]));
  });

  it("keeps the connectors visible when the preview scales the row gap down", () => {
    class FakeResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    const rect = (left: number, top: number, width: number, height: number): DOMRect =>
      ({
        x: left,
        y: top,
        left,
        top,
        right: left + width,
        bottom: top + height,
        width,
        height,
      }) as DOMRect;
    const rectOf = (element: Element): DOMRect => {
      if (element.classList.contains("ui-ahc")) return rect(0, 0, 400, 300);
      if (element.classList.contains("ui-ahc__agent")) {
        const index = Number(element.getAttribute("data-i") ?? 0);
        return rect(index * 120, 0, 160, 80);
      }
      if (element.classList.contains("ui-ahc__col")) {
        const columns = [...document.querySelectorAll(".ui-ahc__col")];
        return rect(60 + columns.indexOf(element) * 120, 100, 160, 120);
      }
      return rect(0, 0, 0, 0);
    };
    const rectSpy = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        return rectOf(this);
      });
    const widthSpy = vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockImplementation(function (this: HTMLElement) {
        return this.classList.contains("ui-ahc") ? 800 : 0;
      });
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    try {
      const fixture = mount();
      const paths = [...root(fixture).querySelectorAll(".ui-ahc__lines path.ui-ahc__line")].map(
        (path) => path.getAttribute("d"),
      );
      expect(paths).toHaveLength(4);
      expect(paths[0]).toBe("M160 160V172Q160 180 168 180H258Q266 180 266 188V200");
      expect(paths[1]).toBe("M294 200V188Q294 180 302 180H392Q400 180 400 172V160");
    } finally {
      rectSpy.mockRestore();
      widthSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
