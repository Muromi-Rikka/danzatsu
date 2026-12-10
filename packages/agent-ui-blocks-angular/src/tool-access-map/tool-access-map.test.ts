import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToolAccessMap, type AccessTool, type MapAgent, type ToolCall } from "./tool-access-map";

const tools: AccessTool[] = [
  { id: "github", name: "GitHub", description: "Repos, issues and pull requests" },
  { id: "shell", name: "Shell" },
  { id: "notion", name: "Notion" },
];

const githubCalls: ToolCall[] = [
  {
    id: "c1",
    status: "done",
    input: { path: "src/cart.ts" },
    output: "3 files changed",
    at: 42000,
    duration: 520,
  },
  { id: "c2", status: "failed", input: "git push", error: "rejected", at: 61000, duration: 1300 },
];

const shellCalls: ToolCall[] = [{ id: "c3", status: "running", input: "pnpm test", at: 74000 }];

const agents: MapAgent[] = [
  {
    id: "coder",
    name: "Coder",
    model: "Sonnet 5",
    status: "running",
    task: "Editing cart.ts",
    tools: [
      { id: "github", calls: githubCalls },
      { id: "shell", calls: shellCalls },
    ],
  },
  {
    id: "reviewer",
    name: "Reviewer",
    model: "Haiku 4",
    status: "waiting",
    tools: [{ id: "github" }],
  },
];

const renderTime = (at: number) =>
  `${Math.floor(at / 60000)}:${String(Math.floor(at / 1000) % 60).padStart(2, "0")}`;

interface Mounted {
  fixture: ComponentFixture<ToolAccessMap>;
  replays: Array<{ call: ToolCall; input: unknown; tool: AccessTool; agent: MapAgent }>;
  changes: string[];
}

beforeEach(() => {
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
});

function mount(overrides: Record<string, unknown> = {}): Mounted {
  const fixture = TestBed.createComponent(ToolAccessMap);
  fixture.componentRef.setInput("agents", agents);
  fixture.componentRef.setInput("tools", tools);
  fixture.componentRef.setInput("defaultAgent", "coder");
  fixture.componentRef.setInput("renderTime", renderTime);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  const replays: Mounted["replays"] = [];
  const changes: string[] = [];
  fixture.componentInstance.onReplay.subscribe((event) => replays.push(event));
  fixture.componentInstance.onAgentChange.subscribe((next) => changes.push(next));
  fixture.detectChanges();
  fixture.detectChanges();
  return { fixture, replays, changes };
}

async function flush(fixture: ComponentFixture<unknown>): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
}

function root(mounted: Mounted): HTMLElement {
  return mounted.fixture.nativeElement as HTMLElement;
}

function buttonByLabel(mounted: Mounted, name: string): HTMLButtonElement {
  const found = [...root(mounted).querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.getAttribute("aria-label") === name,
  );
  if (!found) throw new Error(`missing button ${name}`);
  return found;
}

function buttonByText(mounted: Mounted, name: string): HTMLButtonElement {
  const found = [...root(mounted).querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent?.trim() === name,
  );
  if (!found) throw new Error(`missing button ${name}`);
  return found;
}

function panel(mounted: Mounted): HTMLElement | null {
  return root(mounted).querySelector('[role="tabpanel"]');
}

describe("ToolAccessMap", () => {
  it("describes each tool's access and call count", () => {
    const mounted = mount();
    const host = root(mounted);

    expect(panel(mounted)).toHaveAttribute("aria-label", "Tools of Coder");
    expect(buttonByLabel(mounted, "GitHub, failed, 2 calls – open its calls")).toBeTruthy();
    expect(buttonByLabel(mounted, "Shell, running, 1 call – open its calls")).toBeTruthy();
    expect(buttonByLabel(mounted, "Notion, no access")).toBeTruthy();
    expect(host.textContent).toContain("2/3 tools");
    expect(host.textContent).toContain("3 calls");
    expect(host.querySelector(".ui-tamc__live")).toHaveAttribute("data-on");
  });

  it("opens a tool's calls newest first, focused on the back button", async () => {
    const user = userEvent.setup();
    const mounted = mount();
    const host = root(mounted);

    await user.click(buttonByLabel(mounted, "GitHub, failed, 2 calls – open its calls"));
    await flush(mounted.fixture);

    const region = host.querySelector('section[aria-label="Calls to GitHub"]');
    expect(region).not.toBeNull();
    expect(buttonByLabel(mounted, "Back to the map")).toHaveFocus();
    expect(host.querySelectorAll(".ui-tamc__call-text")[0]).toHaveAttribute("title", "git push");
    expect(host.querySelector(".ui-tamc__call-text")?.textContent).toBe("git push");
    expect(host.textContent).toContain("rejected");
    expect(host.textContent).toContain("1.3s");

    const list = host.querySelector('ol[aria-label="Calls"]')!;
    list.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    await flush(mounted.fixture);

    const text = [...host.querySelectorAll<HTMLElement>(".ui-tamc__call-text")].find((entry) =>
      entry.textContent?.includes("src/cart.ts"),
    );
    expect(text?.textContent).toBe('path: "src/cart.ts"');
    expect(text).toHaveAttribute("title", 'path: "src/cart.ts"');
    expect(host.textContent).toContain('"path": "src/cart.ts"');
    expect(host.textContent).toContain("3 files changed");

    list.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    await flush(mounted.fixture);
    expect(host.textContent).toContain("git push");
  });

  it("closes on Escape and returns focus to the tool", async () => {
    const user = userEvent.setup();
    const mounted = mount();
    const tool = buttonByLabel(mounted, "GitHub, failed, 2 calls – open its calls");

    await user.click(tool);
    await flush(mounted.fixture);
    await user.keyboard("{Escape}");
    await flush(mounted.fixture);

    expect(root(mounted).querySelector('section[aria-label="Calls to GitHub"]')).toBeNull();
    expect(tool).toHaveFocus();
  });

  it("closes from the back button and hands focus back", async () => {
    const user = userEvent.setup();
    const mounted = mount();
    const tool = buttonByLabel(mounted, "GitHub, failed, 2 calls – open its calls");

    await user.click(tool);
    await flush(mounted.fixture);
    await user.click(buttonByLabel(mounted, "Back to the map"));
    await flush(mounted.fixture);

    expect(root(mounted).querySelector('section[aria-label="Calls to GitHub"]')).toBeNull();
    expect(tool).toHaveFocus();
  });

  it("replays an edited input as a parsed object", async () => {
    const user = userEvent.setup();
    const mounted = mount();
    const host = root(mounted);

    await user.click(buttonByLabel(mounted, "GitHub, failed, 2 calls – open its calls"));
    await flush(mounted.fixture);
    host
      .querySelector('ol[aria-label="Calls"]')!
      .dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    await flush(mounted.fixture);
    await user.click(host.querySelector<HTMLButtonElement>(".ui-tamc__btn")!);
    const editor = host.querySelector<HTMLTextAreaElement>('[aria-label="Input to replay with"]')!;
    await user.clear(editor);
    await user.type(editor, '{{"path":"src/cart.ts","dry":true}');
    await user.click(buttonByText(mounted, "Run"));

    const replay = mounted.replays.at(-1);
    expect(replay).toBeTruthy();
    expect(replay?.call).toEqual(githubCalls[0]);
    expect(replay?.input).toEqual({ path: "src/cart.ts", dry: true });
    expect(replay?.tool).toEqual(expect.objectContaining({ id: "github", name: "GitHub" }));
    expect(replay?.agent).toEqual(agents[0]);
  });

  it("refuses to replay input that is not JSON", () => {
    const mounted = mount();
    const host = root(mounted);
    buttonByLabel(mounted, "GitHub, failed, 2 calls – open its calls").click();
    mounted.fixture.detectChanges();
    host
      .querySelector('ol[aria-label="Calls"]')!
      .dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    mounted.fixture.detectChanges();
    host.querySelector<HTMLButtonElement>(".ui-tamc__btn")!.click();
    mounted.fixture.detectChanges();
    const editor = host.querySelector<HTMLTextAreaElement>('[aria-label="Input to replay with"]')!;
    editor.value = "{";
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    mounted.fixture.detectChanges();

    expect(host.textContent).toContain("Not valid JSON");
    expect(editor).toHaveAttribute("aria-invalid", "true");
    expect(buttonByText(mounted, "Run")).toBeDisabled();
  });

  it("keeps a tool it may not touch shut", async () => {
    const user = userEvent.setup();
    const mounted = mount();
    const blocked = buttonByLabel(mounted, "Notion, no access");

    expect(blocked).toHaveAttribute("aria-disabled", "true");
    await user.click(blocked);
    await flush(mounted.fixture);
    expect(root(mounted).querySelector('section[aria-label="Calls to Notion"]')).toBeNull();
  });

  it("shows the empty, running and idle states a capture cannot hold", async () => {
    const user = userEvent.setup();
    const mounted = mount({
      agents: [{ ...agents[0]!, tools: [{ id: "github" }, { id: "shell", calls: shellCalls }] }],
    });
    const host = root(mounted);

    expect(host.querySelector(".ui-tamc__agents")).toBeNull();
    expect(host.textContent).toContain("Not used yet");
    await user.click(buttonByLabel(mounted, "GitHub, not used yet, 0 calls – open its calls"));
    await flush(mounted.fixture);
    expect(host.textContent).toContain("Coder hasn't called it yet");
    expect(buttonByLabel(mounted, "Back to the map")).toHaveFocus();
    await user.keyboard("{Escape}");
    await flush(mounted.fixture);

    await user.click(buttonByLabel(mounted, "Shell, running, 1 call – open its calls"));
    await flush(mounted.fixture);
    expect(host.textContent).toContain("Waiting for the result");
    expect(buttonByLabel(mounted, "Back to the map")).toBeTruthy();
  });

  it("switches agents with the arrow keys and reports the change", async () => {
    const user = userEvent.setup();
    const mounted = mount();

    const tab = root(mounted).querySelector<HTMLButtonElement>('[role="tab"]')!;
    tab.focus();
    await user.keyboard("{ArrowRight}");
    await flush(mounted.fixture);

    expect(mounted.changes.at(-1)).toBe("reviewer");
    expect(panel(mounted)).toHaveAttribute("aria-label", "Tools of Reviewer");
    expect(buttonByLabel(mounted, "Shell, no access")).toBeTruthy();
  });

  it("stacks the tools when the map is narrow", () => {
    const getter = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => 480,
    });
    try {
      const mounted = mount();
      const host = root(mounted);
      const shell = host.querySelector(".ui-tamc");
      expect(shell).toHaveAttribute("data-narrow");
      const tool = host.querySelector<HTMLElement>(".ui-tamc__tool");
      expect(tool?.style.left).toBe("");
    } finally {
      if (getter) Object.defineProperty(HTMLElement.prototype, "clientWidth", getter);
      else Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
    }
  });

  it("renders only an empty stage without agents", () => {
    const mounted = mount({ agents: [], tools: [] });
    const host = root(mounted);

    expect(host.textContent).toContain("No agents yet");
    expect(host.textContent).toContain("0/0 tools");
    expect(panel(mounted)).not.toBeNull();
    expect(host.querySelector(".ui-tamc__card")).toBeNull();
  });
});
