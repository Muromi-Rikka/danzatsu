import { createSignal, flush } from "solid-js";
import { fireEvent, render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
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

const setup = (overrides: Partial<Parameters<typeof ToolAccessMap>[0]> = {}) => {
  const onReplay = vi.fn();
  const onAgentChange = vi.fn();
  render(() => (
    <ToolAccessMap
      agents={agents}
      tools={tools}
      defaultAgent="coder"
      onReplay={onReplay}
      onAgentChange={onAgentChange}
      renderTime={renderTime}
      {...overrides}
    />
  ));
  flush();
  return { onReplay, onAgentChange };
};

describe("ToolAccessMap", () => {
  it("describes each tool's access and call count", () => {
    setup();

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
    setup();

    await user.click(
      screen.getByRole("button", { name: "GitHub, failed, 2 calls – open its calls" }),
    );
    flush();

    expect(screen.getByRole("region", { name: "Calls to GitHub" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to the map" })).toHaveFocus();
    expect(screen.getAllByText("git push")[0]).toHaveAttribute("title", "git push");
    expect(screen.getByText("git push", { selector: ".ui-tamc__call-text" })).toBeInTheDocument();
    expect(screen.getByText("rejected")).toBeInTheDocument();
    expect(screen.getAllByText("1.3s").length).toBeGreaterThan(0);

    const list = screen.getByRole("list", { name: "Calls" });
    fireEvent.keyDown(list, { key: "ArrowDown" });
    flush();

    expect(
      screen.getByText('path: "src/cart.ts"', { selector: ".ui-tamc__call-text" }),
    ).toHaveAttribute("title", 'path: "src/cart.ts"');
    expect(screen.getByText(/"path": "src\/cart\.ts"/)).toBeInTheDocument();
    expect(screen.getByText("3 files changed")).toBeInTheDocument();

    fireEvent.keyDown(list, { key: "ArrowUp" });
    flush();
    expect(screen.getByText("git push", { selector: ".ui-tamc__call-text" })).toBeInTheDocument();
  });

  it("closes on Escape and returns focus to the tool", async () => {
    const user = userEvent.setup();
    setup();
    const tool = screen.getByRole("button", { name: "GitHub, failed, 2 calls – open its calls" });

    await user.click(tool);
    flush();
    await user.keyboard("{Escape}");
    flush();

    expect(screen.queryByRole("region", { name: "Calls to GitHub" })).not.toBeInTheDocument();
    expect(tool).toHaveFocus();
  });

  it("closes from the back button and hands focus back", async () => {
    const user = userEvent.setup();
    setup();
    const tool = screen.getByRole("button", { name: "GitHub, failed, 2 calls – open its calls" });

    await user.click(tool);
    flush();
    await user.click(screen.getByRole("button", { name: "Back to the map" }));
    flush();

    expect(screen.queryByRole("region", { name: "Calls to GitHub" })).not.toBeInTheDocument();
    expect(tool).toHaveFocus();
  });

  it("replays an edited input as a parsed object", async () => {
    const user = userEvent.setup();
    const { onReplay } = setup();

    await user.click(
      screen.getByRole("button", { name: "GitHub, failed, 2 calls – open its calls" }),
    );
    flush();
    fireEvent.keyDown(screen.getByRole("list", { name: "Calls" }), { key: "ArrowDown" });
    flush();
    await user.click(screen.getByRole("button", { name: "Edit input" }));
    flush();
    const editor = screen.getByRole("textbox", { name: "Input to replay with" });
    await user.clear(editor);
    await user.type(editor, '{{"path":"src/cart.ts","dry":true}');
    flush();
    await user.click(screen.getByRole("button", { name: "Run" }));
    flush();

    expect(onReplay).toHaveBeenCalledWith(
      githubCalls[0]!,
      { path: "src/cart.ts", dry: true },
      expect.objectContaining({ id: "github", name: "GitHub" }),
      agents[0],
    );
  });

  it("refuses to replay input that is not JSON", () => {
    setup();
    fireEvent.click(
      screen.getByRole("button", { name: "GitHub, failed, 2 calls – open its calls" }),
    );
    flush();
    fireEvent.keyDown(screen.getByRole("list", { name: "Calls" }), { key: "ArrowDown" });
    flush();
    fireEvent.click(screen.getByRole("button", { name: "Edit input" }));
    flush();
    const editor = screen.getByRole("textbox", { name: "Input to replay with" });
    fireEvent.input(editor, { target: { value: "{" } });
    flush();

    expect(screen.getByText("Not valid JSON")).toBeInTheDocument();
    expect(editor).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Run" })).toBeDisabled();
  });

  it("keeps a tool it may not touch shut", async () => {
    const user = userEvent.setup();
    setup();
    const blocked = screen.getByRole("button", { name: "Notion, no access" });

    expect(blocked).toHaveAttribute("aria-disabled", "true");
    await user.click(blocked);
    flush();
    expect(screen.queryByRole("region", { name: "Calls to Notion" })).not.toBeInTheDocument();
  });

  it("shows the empty, running and idle states a capture cannot hold", async () => {
    const user = userEvent.setup();
    setup({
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
    flush();
    expect(screen.getByText("Coder hasn't called it yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to the map" })).toHaveFocus();
    await user.keyboard("{Escape}");
    flush();

    await user.click(
      screen.getByRole("button", { name: "Shell, running, 1 call – open its calls" }),
    );
    flush();
    expect(screen.getByText("Waiting for the result")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to the map" })).toBeInTheDocument();
  });

  it("switches agents with the arrow keys and reports the change", async () => {
    const user = userEvent.setup();
    const { onAgentChange } = setup();

    const tab = screen.getByRole("tab", { name: /Coder/ });
    tab.focus();
    await user.keyboard("{ArrowRight}");
    flush();

    expect(onAgentChange).toHaveBeenCalledWith("reviewer");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-label", "Tools of Reviewer");
    expect(screen.getByRole("button", { name: "Shell, no access" })).toBeInTheDocument();
  });

  it("keeps tool, tab and call nodes when a stream tick rebuilds every row", async () => {
    const user = userEvent.setup();
    const [state, setState] = createSignal({ agents, tools });
    const { container } = render(() => (
      <ToolAccessMap
        agents={state().agents}
        tools={state().tools}
        defaultAgent="coder"
        renderTime={renderTime}
      />
    ));
    flush();

    const tab = container.querySelector<HTMLElement>(".ui-tamc__agent-tab")!;
    const github = container.querySelector<HTMLElement>('.ui-tamc__tool[data-tool="github"]')!;
    const shell = container.querySelector<HTMLElement>('.ui-tamc__tool[data-tool="shell"]')!;

    await user.click(shell);
    flush();
    const callRow = container.querySelector<HTMLElement>(".ui-tamc__call")!;
    const spin = callRow.querySelector<HTMLElement>(".ui-tamc__spin")!;

    // One tick: new agent, tool and call objects for the same ids, one extra call on another tool.
    setState(() => ({
      agents: [
        {
          ...agents[0]!,
          task: "Editing cart.ts and checkout.ts",
          tools: [
            {
              id: "github",
              calls: [...githubCalls, { id: "c9", status: "queued", input: "gh pr list" }],
            },
            {
              id: "shell",
              calls: [{ id: "c3", status: "running", input: "pnpm test --watch", at: 76000 }],
            },
          ],
        },
        { ...agents[1]!, tools: [{ id: "github" }] },
      ],
      tools: tools.map((tool) => ({ ...tool })),
    }));
    flush();

    expect(container.querySelector(".ui-tamc__agent-tab")).toBe(tab);
    expect(container.querySelector('.ui-tamc__tool[data-tool="github"]')).toBe(github);
    expect(container.querySelector('.ui-tamc__tool[data-tool="shell"]')).toBe(shell);
    expect(container.querySelector(".ui-tamc__call")).toBe(callRow);
    expect(callRow.querySelector(".ui-tamc__spin")).toBe(spin);
    expect(github.querySelector(".ui-tamc__count")).toHaveTextContent("3×");
    expect(container.querySelector(".ui-tamc__call-text")).toHaveTextContent("pnpm test --watch");
  });

  it("keeps path and glint nodes when a stream tick rebuilds every row", async () => {
    const getter = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => 680,
    });
    try {
      const [state, setState] = createSignal({ agents, tools });
      const { container } = render(() => (
        <ToolAccessMap
          agents={state().agents}
          tools={state().tools}
          defaultAgent="coder"
          renderTime={renderTime}
        />
      ));
      flush();

      const base = container.querySelector(".ui-tamc__base");
      const runningGroup = container.querySelector(".ui-tamc__line--top")?.closest("g");
      const glint = container.querySelector(".ui-tamc__glint");
      expect(base).not.toBeNull();
      expect(runningGroup).not.toBeNull();
      expect(glint).not.toBeNull();

      setState(() => ({
        agents: [
          {
            ...agents[0]!,
            tools: [
              { id: "github", calls: [...githubCalls, { id: "c9", status: "queued", input: "x" }] },
              {
                id: "shell",
                calls: [{ id: "c3", status: "running", input: "pnpm test", at: 76000 }],
              },
            ],
          },
          { ...agents[1]!, tools: [{ id: "github" }] },
        ],
        tools: tools.map((tool) => ({ ...tool })),
      }));
      flush();

      expect(container.querySelector(".ui-tamc__base")).toBe(base);
      expect(container.querySelector(".ui-tamc__line--top")?.closest("g")).toBe(runningGroup);
      expect(container.querySelector(".ui-tamc__glint")).toBe(glint);
    } finally {
      if (getter) Object.defineProperty(HTMLElement.prototype, "clientWidth", getter);
      else Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
    }
  });

  it("stacks the tools when the map is narrow", () => {
    const getter = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => 480,
    });
    try {
      const { container } = render(() => (
        <ToolAccessMap agents={agents} tools={tools} defaultAgent="coder" renderTime={renderTime} />
      ));
      flush();
      const root = container.querySelector(".ui-tamc");
      expect(root).toHaveAttribute("data-narrow");
      const tool = container.querySelector<HTMLElement>(".ui-tamc__tool");
      expect(tool?.style.left).toBe("");
    } finally {
      if (getter) Object.defineProperty(HTMLElement.prototype, "clientWidth", getter);
      else Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
    }
  });

  it("renders only an empty stage without agents", () => {
    const { container } = render(() => <ToolAccessMap agents={[]} tools={[]} />);
    flush();

    expect(screen.getByText("No agents yet")).toBeInTheDocument();
    expect(screen.getByText("0/0 tools")).toBeInTheDocument();
    expect(screen.getByRole("tabpanel")).toBeInTheDocument();
    expect(container.querySelector(".ui-tamc__card")).toBeNull();
  });
});
