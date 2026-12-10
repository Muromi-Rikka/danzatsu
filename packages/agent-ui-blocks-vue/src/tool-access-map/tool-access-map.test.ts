import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { fireEvent, screen } from "@testing-library/vue";
import userEvent from "@testing-library/user-event";
import { render } from "../test-utils";
import {
  ToolAccessMap,
  type AccessTool,
  type MapAgent,
  type ToolCall,
  type ToolAccessMapProps,
} from "./tool-access-map";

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

const setup = async (overrides: Partial<ToolAccessMapProps> = {}) => {
  const onReplay = vi.fn();
  const onAgentChange = vi.fn();
  render(ToolAccessMap, {
    props: {
      agents,
      tools,
      defaultAgent: "coder",
      onReplay,
      onAgentChange,
      renderTime,
      ...overrides,
    },
  });
  await nextTick();
  return { onReplay, onAgentChange };
};

describe("ToolAccessMap", () => {
  it("describes each tool's access and call count", async () => {
    await setup();

    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-label", "Tools of Coder");
    expect(
      screen.getByRole("button", { name: "GitHub, failed, 2 calls – open its calls" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Shell, running, 1 call – open its calls" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Notion, no access" })).toBeInTheDocument();
    expect(screen.getByText("2/3 tools")).toBeInTheDocument();
    expect(screen.getByText("3 calls")).toBeInTheDocument();
    expect(document.querySelector(".ui-tamc__live")).toHaveAttribute("data-on");
  });

  it("opens a tool's calls newest first, focused on the back button", async () => {
    const user = userEvent.setup();
    await setup();

    await user.click(
      screen.getByRole("button", { name: "GitHub, failed, 2 calls – open its calls" }),
    );
    await nextTick();

    expect(screen.getByRole("region", { name: "Calls to GitHub" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to the map" })).toHaveFocus();
    expect(screen.getAllByText("git push")[0]).toHaveAttribute("title", "git push");
    expect(screen.getByText("git push", { selector: ".ui-tamc__call-text" })).toBeInTheDocument();
    expect(screen.getByText("rejected")).toBeInTheDocument();
    expect(screen.getAllByText("1.3s").length).toBeGreaterThan(0);

    const list = screen.getByRole("list", { name: "Calls" });
    await fireEvent.keyDown(list, { key: "ArrowDown" });

    expect(
      screen.getByText('path: "src/cart.ts"', { selector: ".ui-tamc__call-text" }),
    ).toHaveAttribute("title", 'path: "src/cart.ts"');
    expect(screen.getByText(/"path": "src\/cart\.ts"/)).toBeInTheDocument();
    expect(screen.getByText("3 files changed")).toBeInTheDocument();

    await fireEvent.keyDown(list, { key: "ArrowUp" });
    expect(screen.getByText("git push", { selector: ".ui-tamc__call-text" })).toBeInTheDocument();
  });

  it("closes on Escape and returns focus to the tool", async () => {
    const user = userEvent.setup();
    await setup();
    const tool = screen.getByRole("button", { name: "GitHub, failed, 2 calls – open its calls" });

    await user.click(tool);
    await user.keyboard("{Escape}");
    await nextTick();

    expect(screen.queryByRole("region", { name: "Calls to GitHub" })).not.toBeInTheDocument();
    expect(tool).toHaveFocus();
  });

  it("closes from the back button and hands focus back", async () => {
    const user = userEvent.setup();
    await setup();
    const tool = screen.getByRole("button", { name: "GitHub, failed, 2 calls – open its calls" });

    await user.click(tool);
    await user.click(screen.getByRole("button", { name: "Back to the map" }));
    await nextTick();

    expect(screen.queryByRole("region", { name: "Calls to GitHub" })).not.toBeInTheDocument();
    expect(tool).toHaveFocus();
  });

  it("replays an edited input as a parsed object", async () => {
    const user = userEvent.setup();
    const { onReplay } = await setup();

    await user.click(
      screen.getByRole("button", { name: "GitHub, failed, 2 calls – open its calls" }),
    );
    await fireEvent.keyDown(screen.getByRole("list", { name: "Calls" }), { key: "ArrowDown" });
    await user.click(screen.getByRole("button", { name: "Edit input" }));
    const editor = screen.getByRole("textbox", { name: "Input to replay with" });
    await user.clear(editor);
    await user.type(editor, '{{"path":"src/cart.ts","dry":true}');
    await user.click(screen.getByRole("button", { name: "Run" }));

    expect(onReplay).toHaveBeenCalledWith(
      githubCalls[0]!,
      { path: "src/cart.ts", dry: true },
      expect.objectContaining({ id: "github", name: "GitHub" }),
      agents[0],
    );
  });

  it("refuses to replay input that is not JSON", async () => {
    await setup();
    await fireEvent.click(
      screen.getByRole("button", { name: "GitHub, failed, 2 calls – open its calls" }),
    );
    await fireEvent.keyDown(screen.getByRole("list", { name: "Calls" }), { key: "ArrowDown" });
    await fireEvent.click(screen.getByRole("button", { name: "Edit input" }));
    const editor = screen.getByRole("textbox", { name: "Input to replay with" });
    await fireEvent.change(editor, { target: { value: "{" } });

    expect(screen.getByText("Not valid JSON")).toBeInTheDocument();
    expect(editor).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Run" })).toBeDisabled();
  });

  it("keeps a tool it may not touch shut", async () => {
    const user = userEvent.setup();
    await setup();
    const blocked = screen.getByRole("button", { name: "Notion, no access" });

    expect(blocked).toHaveAttribute("aria-disabled", "true");
    await user.click(blocked);
    expect(screen.queryByRole("region", { name: "Calls to Notion" })).not.toBeInTheDocument();
  });

  it("shows the empty, running and idle states a capture cannot hold", async () => {
    const user = userEvent.setup();
    await setup({
      agents: [
        {
          ...agents[0]!,
          tools: [{ id: "github" }, { id: "shell", calls: shellCalls }],
        },
      ],
    });

    expect(document.querySelector(".ui-tamc__agents")).toBeNull();
    expect(screen.getByText("Not used yet")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "GitHub, not used yet, 0 calls – open its calls" }),
    );
    await nextTick();
    expect(screen.getByText("Coder hasn't called it yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to the map" })).toHaveFocus();
    await user.keyboard("{Escape}");
    await nextTick();

    await user.click(
      screen.getByRole("button", { name: "Shell, running, 1 call – open its calls" }),
    );
    await nextTick();
    expect(screen.getByText("Waiting for the result")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to the map" })).toBeInTheDocument();
  });

  it("switches agents with the arrow keys and reports the change", async () => {
    const user = userEvent.setup();
    const { onAgentChange } = await setup();

    const tab = screen.getByRole("tab", { name: /Coder/ });
    tab.focus();
    await user.keyboard("{ArrowRight}");
    await nextTick();

    expect(onAgentChange).toHaveBeenCalledWith("reviewer");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-label", "Tools of Reviewer");
    expect(screen.getByRole("button", { name: "Shell, no access" })).toBeInTheDocument();
  });

  it("stacks the tools when the map is narrow", async () => {
    const getter = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => 480,
    });
    try {
      const mounted = render(ToolAccessMap, {
        props: { agents, tools, defaultAgent: "coder", renderTime },
      });
      const container = mounted.container;
      await nextTick();
      const root = container.querySelector(".ui-tamc");
      expect(root).toHaveAttribute("data-narrow");
      const tool = container.querySelector<HTMLElement>(".ui-tamc__tool");
      expect(tool?.style.left).toBe("");
    } finally {
      if (getter) Object.defineProperty(HTMLElement.prototype, "clientWidth", getter);
      else Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
    }
  });

  it("renders only an empty stage without agents", async () => {
    const mounted = render(ToolAccessMap, { props: { agents: [], tools: [] } });
    const container = mounted.container;
    await nextTick();

    expect(screen.getByText("No agents yet")).toBeInTheDocument();
    expect(screen.getByText("0/0 tools")).toBeInTheDocument();
    expect(screen.getByRole("tabpanel")).toBeInTheDocument();
    expect(container.querySelector(".ui-tamc__card")).toBeNull();
  });
});
