import { defineComponent, h, onMounted, onScopeDispose, shallowRef, watch } from "vue";
import {
  acceptSuggestion,
  AgentCursors,
  type CursorAgent,
  type CursorBlock,
  type CursorComment,
  type CursorState,
  type CursorSuggestion,
} from "@danzatsu/agent-ui-blocks-vue/agent-cursors";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const CoderLogo = () =>
  h(
    "svg",
    { viewBox: "-2 -2 29 29", "aria-hidden": "true" },
    [
      { x: 0, fill: "#FFD800" },
      { x: 1, fill: "#FFAF00" },
      { x: 2, fill: "#FF8205" },
      { x: 3, fill: "#FA500F" },
      { x: 4, fill: "#E10500" },
    ].map((row, index) =>
      h("rect", {
        key: row.x,
        x: `${row.x * 5}`,
        y: `${index * 5}`,
        width: "5",
        height: "5",
        fill: row.fill,
      }),
    ),
  );

const DOC_AGENTS: CursorAgent[] = [
  { id: "research", name: "Researcher", avatar: h(ModelMark, { vendor: "claude" }) },
  { id: "designer", name: "Designer", avatar: h(ModelMark, { vendor: "gemini" }) },
  { id: "coder", name: "Coder", avatar: CoderLogo() },
  { id: "writer", name: "Writer", avatar: h(ModelMark, { vendor: "openai" }) },
];

const TABLE_AGENTS: CursorAgent[] = [
  { id: "planner", name: "Planner", avatar: h(ModelMark, { vendor: "claude" }) },
  { id: "analyst", name: "Analyst", avatar: h(ModelMark, { vendor: "gemini" }) },
  { id: "ops", name: "Ops", avatar: CoderLogo() },
  { id: "reviewer", name: "Reviewer", avatar: h(ModelMark, { vendor: "openai" }) },
];

const DOC_BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "Pulse 2.0 – launch brief" },
  {
    id: "why",
    text: "Teams lose about 40% of their week to status updates. Pulse turns that work into a short daily brief, so nobody has to write one.",
  },
  {
    id: "hero",
    kind: "image",
    loading: true,
    width: 0.5,
    float: "left",
    alt: "Hero image, still rendering",
  },
  {
    id: "beside",
    text: "The hero is the brief itself: one calm screen a team lead reads on Monday morning. Short, current and written from the work, so the week starts without a status meeting.",
  },
  { id: "h-roll", kind: "heading", text: "Rollout" },
  {
    id: "code",
    kind: "code",
    text: 'const rollout = {\n  waitlist: "Nov 3",\n  everyone: "second week of November",\n};',
  },
  {
    id: "ship",
    text: "Launch week: one short post, a demo video and an email to the waitlist.",
  },
  { id: "h-what", kind: "heading", text: "What ships" },
  { id: "i1", kind: "item", text: "Daily briefs for every project, written from the work itself" },
  { id: "i2", kind: "item", text: "Nudges when a task has been quiet for too long" },
];

const ROW = (row: number, cells: Array<string | [string, "gray" | "blue" | "amber"]>) =>
  cells.map((cell, index) =>
    typeof cell === "string"
      ? { id: `t-${row}-${index}`, text: cell }
      : { id: `t-${row}-${index}`, text: cell[0], tone: cell[1] },
  );

const TABLE_BLOCKS: CursorBlock[] = [
  { id: "t-title", kind: "title", text: "Pulse 2.0 – launch tasks" },
  {
    id: "tasks",
    kind: "table",
    addRow: true,
    rows: [
      ROW(0, ["Task", "Owner", "Due", "Status"]),
      ROW(1, ["Write the launch post", "Writer", "Nov 3", ["Doing", "blue"]]),
      ROW(2, ["Record the demo video", "Designer", "Nov 5", ["To do", "gray"]]),
      ROW(3, ["Email the waitlist", "Ops", "Nov 12", ["To do", "gray"]]),
      ROW(4, ["Live Q&A", "—", "Nov 14", ["Idea", "amber"]]),
    ],
  },
];

const TITLE = "Product / Launches";
const TABS = [
  { id: "doc", label: "Doc" },
  { id: "table", label: "Table" },
];

const DOC_COMMENT_TEXT =
  'Should waitlist and everyone share one date format? I\'d use "Nov 3" everywhere.';
const SOURCE_NOTE = "Q3 survey of 1,240 teams: 38%, not 40%.";

interface DocState {
  blocks: CursorBlock[];
  suggestions: CursorSuggestion[];
  comments: CursorComment[];
  cursors: Record<string, CursorState | null>;
}

const DOC_START: DocState = {
  blocks: DOC_BLOCKS,
  suggestions: [],
  comments: [{ id: "n0", agent: "coder", block: "code", x: 0.025, y: 12, text: DOC_COMMENT_TEXT }],
  cursors: {},
};

const TABLE_START: DocState = {
  blocks: TABLE_BLOCKS,
  suggestions: [],
  comments: [],
  cursors: {},
};

const RATES: Record<string, number> = {
  research: 0.011,
  designer: 0.016,
  coder: 0.008,
  writer: 0.006,
  planner: 0.012,
  analyst: 0.009,
  ops: 0.007,
  reviewer: 0.005,
};

const position = (blocks: CursorBlock[], id: string, needle: string): number => {
  const block = blocks.find((entry) => entry.id === id);
  return (block?.text ?? "").indexOf(needle);
};

type CursorPatch = {
  block: string;
  at?: number;
  in?: string;
  select?: number;
  point?: string;
  doing?: string;
  typing?: boolean;
};

type Action = [number, () => void];

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const tab = shallowRef("doc");
    const doc = shallowRef<DocState>(DOC_START);
    const costs = shallowRef<Record<string, { cost: number }>>({});
    const round = shallowRef(0);
    let stopped = false;
    let costTimer: number | undefined;

    const updateDoc = (run: (current: DocState) => DocState) => {
      doc.value = run(doc.value);
    };

    onMounted(() => {
      if (stopped || bare) return;
      costTimer = window.setInterval(() => {
        if (stopped) return;
        const next = { ...costs.value };
        for (const agent of [...DOC_AGENTS, ...TABLE_AGENTS]) {
          const state = doc.value.cursors[agent.id];
          if (!state) continue;
          const seen = next[agent.id] ?? { cost: 0.04 + Math.random() * 0.1 };
          next[agent.id] = { cost: seen.cost + RATES[agent.id]! * (state.typing ? 1.8 : 1) };
        }
        costs.value = next;
      }, 500);
    });

    onScopeDispose(() => {
      window.clearInterval(costTimer);
    });

    watch(
      round,
      () => {
        if (stopped || bare) return;
        const handles: number[] = [];
        const actions: Action[] = [];
        const push = (ms: number, run: () => void) => actions.push([ms, run]);
        const move = (agent: string, state: CursorPatch | null) =>
          updateDoc((current) => ({
            ...current,
            cursors: { ...current.cursors, [agent]: state },
          }));

        const typing = (
          start: number,
          agent: string,
          base: Omit<CursorSuggestion, "agent" | "insert">,
          insert: string,
          doing: string,
          gap: number,
        ) => {
          push(start, () =>
            updateDoc((current) => ({
              ...current,
              suggestions: [...current.suggestions, { ...base, agent, insert: "" }],
              cursors: {
                ...current.cursors,
                [agent]: { block: base.block, at: 0, in: base.id, doing, typing: true },
              },
            })),
          );
          for (let index = 0; index < insert.length; index += 1) {
            push(start + 260 + index * gap, () =>
              updateDoc((current) => ({
                ...current,
                suggestions: current.suggestions.some((entry) => entry.id === base.id)
                  ? current.suggestions.map((entry) =>
                      entry.id === base.id
                        ? { ...entry, insert: insert.slice(0, index + 1) }
                        : entry,
                    )
                  : current.suggestions,
                cursors: {
                  ...current.cursors,
                  [agent]: { block: base.block, at: index + 1, in: base.id, doing, typing: true },
                },
              })),
            );
          }
        };

        const writing = (
          start: number,
          agent: string,
          id: string,
          spot: { block: string; x?: number; y?: number },
          text: string,
          doing: string,
          gap: number,
        ) => {
          push(start, () =>
            updateDoc((current) => ({
              ...current,
              comments: [...current.comments, { id, agent, ...spot, text: "", open: true }],
              cursors: { ...current.cursors, [agent]: { block: id, at: 0, doing, typing: true } },
            })),
          );
          for (let index = 0; index < text.length; index += 1) {
            push(start + 360 + index * gap, () =>
              updateDoc((current) => ({
                ...current,
                comments: current.comments.map((entry) =>
                  entry.id === id ? { ...entry, text: text.slice(0, index + 1) } : entry,
                ),
                cursors: {
                  ...current.cursors,
                  [agent]: { block: id, at: index + 1, doing, typing: true },
                },
              })),
            );
          }
        };

        push(400, () =>
          move("research", {
            block: "why",
            at: position(DOC_BLOCKS, "why", "about 40%"),
            doing: "Checking the numbers",
          }),
        );
        push(650, () => move("designer", { block: "hero", doing: "Waiting for the render" }));
        push(900, () =>
          move("coder", {
            block: "code",
            at: position(DOC_BLOCKS, "code", SOURCE_NOTE),
            doing: "Reading the config",
          }),
        );
        push(1150, () =>
          move("writer", {
            block: "title",
            at: position(DOC_BLOCKS, "title", "brief"),
            doing: "Reading the brief",
          }),
        );
        push(1600, () =>
          move("research", {
            block: "why",
            at: position(DOC_BLOCKS, "why", "about 40%"),
            select: 9,
            doing: "Checking the numbers",
          }),
        );
        push(2000, () =>
          move("coder", {
            block: "code",
            at: position(DOC_BLOCKS, "code", SOURCE_NOTE),
            select: 23,
            doing: "Fixing the date",
          }),
        );
        push(2700, () =>
          move("designer", { block: "hero", point: "corner", doing: "Resizing the hero" }),
        );
        push(3200, () =>
          move("designer", {
            block: "hero",
            point: "corner",
            select: 1,
            doing: "Resizing the hero",
          }),
        );
        push(3550, () =>
          updateDoc((current) => ({
            ...current,
            blocks: current.blocks.map((block) =>
              block.id === "hero" ? { ...block, width: 0.36 } : block,
            ),
          })),
        );
        push(4300, () => move("designer", { block: "hero", doing: "Looks right" }));

        typing(
          2600,
          "research",
          {
            id: "r1",
            block: "why",
            at: position(DOC_BLOCKS, "why", "about 40%"),
            remove: 9,
            note: "Q3 survey of 1,240 teams",
          },
          "38%",
          "Fixing the number",
          170,
        );
        typing(
          3300,
          "coder",
          {
            id: "c1",
            block: "code",
            at: position(DOC_BLOCKS, "code", SOURCE_NOTE),
            remove: 23,
            note: "Matches the launch calendar",
          },
          "Nov 10",
          "Fixing the date",
          120,
        );
        push(2400, () =>
          move("writer", {
            block: "title",
            at: position(DOC_BLOCKS, "title", "brief"),
            select: 5,
            doing: "Finding a sharper title",
          }),
        );
        typing(
          4200,
          "writer",
          {
            id: "w1",
            block: "title",
            at: position(DOC_BLOCKS, "title", "brief"),
            remove: 5,
            note: "It's a plan with dates now, not a brief",
          },
          "plan",
          "Renaming",
          120,
        );

        writing(
          5400,
          "research",
          "n1",
          { block: "why", x: 0.025, y: 12 },
          SOURCE_NOTE,
          "Adding the source",
          36,
        );
        push(8064, () =>
          updateDoc((current) => ({
            ...current,
            comments: current.comments.map((entry) =>
              entry.id === "n1" ? { ...entry, open: false } : entry,
            ),
          })),
        );
        push(5600, () => move("designer", null));
        push(6300, () =>
          move("coder", {
            block: "code",
            at: position(DOC_BLOCKS, "code", "waitlist"),
            doing: "Checking the rest",
          }),
        );
        push(8300, () =>
          move("research", {
            block: "why",
            at: position(DOC_BLOCKS, "why", "daily brief"),
            doing: "Done",
          }),
        );
        push(8600, () => move("coder", null));
        push(9600, () => move("research", null));
        push(5150, () => move("writer", null));

        push(7600, () =>
          updateDoc((current) => {
            if (!current.suggestions.some((entry) => entry.id === "r1")) return current;
            const next = acceptSuggestion(current.blocks, current.suggestions, "r1");
            return { ...current, blocks: next.blocks, suggestions: next.suggestions };
          }),
        );
        push(12800, () => updateDoc((current) => ({ ...current, cursors: {} })));
        push(14400, () => {
          doc.value = DOC_START;
          costs.value = {};
          round.value += 1;
        });

        for (const [ms, run] of actions) {
          handles.push(
            window.setTimeout(() => {
              if (!stopped) run();
            }, ms),
          );
        }
        return () => {
          for (const handle of handles) window.clearTimeout(handle);
        };
      },
      { immediate: true },
    );

    const stop = () => {
      stopped = true;
    };

    const switchTab = (id: string) => {
      stop();
      tab.value = id;
      doc.value = id === "doc" ? DOC_START : TABLE_START;
      costs.value = {};
    };

    return () => {
      const agents = tab.value === "doc" ? DOC_AGENTS : TABLE_AGENTS;
      const withCost = agents.map((agent) => Object.assign({}, agent, costs.value[agent.id]));

      return h(
        "div",
        {
          onPointerdownCapture: stop,
          onPointercancelCapture: stop,
          onKeydownCapture: stop,
        },
        [
          h(AgentCursors, {
            title: TITLE,
            tabs: TABS,
            tab: tab.value,
            onTabChange: switchTab,
            agents: withCost,
            blocks: doc.value.blocks,
            suggestions: doc.value.suggestions,
            comments: doc.value.comments,
            cursors: doc.value.cursors,
            height: 620,
            onAccept: (suggestion: CursorSuggestion) => {
              updateDoc((current) => {
                const next = acceptSuggestion(current.blocks, current.suggestions, suggestion.id);
                return { ...current, blocks: next.blocks, suggestions: next.suggestions };
              });
            },
            onReject: (suggestion: CursorSuggestion) => {
              updateDoc((current) => ({
                ...current,
                suggestions: current.suggestions.filter((entry) => entry.id !== suggestion.id),
              }));
            },
            onAcceptAll: () => {
              updateDoc((current) =>
                current.suggestions.reduce((state, suggestion) => {
                  const next = acceptSuggestion(state.blocks, state.suggestions, suggestion.id);
                  return Object.assign({}, state, {
                    blocks: next.blocks,
                    suggestions: next.suggestions,
                  });
                }, current),
              );
            },
            onResolveComment: (comment: CursorComment) => {
              updateDoc((current) => ({
                ...current,
                comments: current.comments.filter((entry) => entry.id !== comment.id),
              }));
            },
            onReply: () => undefined,
          }),
        ],
      );
    };
  },
});
