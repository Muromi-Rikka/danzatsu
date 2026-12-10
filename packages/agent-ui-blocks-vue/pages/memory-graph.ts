import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import {
  MemoryGraph,
  type Memory,
  type MemoryTool,
} from "@danzatsu/agent-ui-blocks-vue/memory-graph";

const NOW = Date.now();
const MINUTE = 60_000;
const learnedAt = (month: number, day: number) => new Date(2026, month - 1, day).getTime();

const Mark = (props: { color: string }) =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", { cx: "12", cy: "12", r: "9", fill: props.color }),
  ]);

const TOOLS: MemoryTool[] = [
  {
    id: "github",
    name: "GitHub",
    logo: h(Mark, { color: "#181717" }),
    access: "Read & write",
    scope: "lumen/web",
    note: "Opened PR #482",
    used: NOW - 42 * MINUTE,
    calls: 318,
  },
  {
    id: "linear",
    name: "Linear",
    logo: h(Mark, { color: "#5E6AD2" }),
    access: "Read",
    scope: "Redesign",
    note: "Listed the redesign issues",
    used: NOW - 180 * MINUTE,
    calls: 96,
  },
  {
    id: "notion",
    name: "Notion",
    logo: h(Mark, { color: "#000" }),
    access: "Read",
    scope: "Design wiki",
    note: "Read the standup notes",
    used: NOW - 1560 * MINUTE,
    calls: 71,
  },
  {
    id: "figma",
    name: "Figma",
    logo: h(Mark, { color: "#0ACF83" }),
    access: "Read",
    scope: "Lumen files",
    note: "Looked at the latest drafts",
    used: NOW - 300 * MINUTE,
    calls: 44,
  },
  {
    id: "vercel",
    name: "Vercel",
    logo: h(Mark, { color: "#000" }),
    access: "Deploy",
    scope: "Previews",
    note: "Deployed a preview",
    used: NOW - 3000 * MINUTE,
    calls: 23,
  },
];

const MEMORIES: Memory[] = [
  {
    id: "f1",
    tag: "Preference",
    text: "Prefers short answers",
    artifact: { name: "Chat · Feedback", kind: "chat" },
    source: "You asked for it twice",
    learned: learnedAt(9, 5),
    uses: 63,
  },
  {
    id: "y1",
    tag: "About you",
    text: "Product designer at Lumen",
    artifact: { name: "maya-cv.pdf" },
    source: "From your profile",
    learned: learnedAt(9, 2),
    uses: 41,
  },
  {
    id: "p1",
    tag: "Project",
    text: "Redesign ships Dec 4",
    artifact: { name: "kickoff-notes.docx" },
    via: "notion",
    source: "From the kickoff notes",
    learned: learnedAt(10, 6),
    uses: 17,
  },
  {
    id: "p5",
    tag: "Project",
    text: "Q4 design budget €48k",
    artifact: { name: "budget-q4.xlsx" },
    related: ["p1"],
    source: "From the budget sheet",
    learned: learnedAt(10, 28),
    uses: 5,
  },
];

const CATALOG: MemoryTool[] = [
  { id: "slack", name: "Slack", access: "Read", scope: "#redesign", note: "Just connected" },
  { id: "gmail", name: "Gmail", access: "Read", scope: "Inbox", note: "Just connected" },
  { id: "drive", name: "Google Drive", access: "Read", scope: "Lumen", note: "Just connected" },
];

const LEARNED_F4: Memory = {
  id: "f4",
  tag: "Preference",
  text: "Likes dark mockups",
  artifact: { name: "redesign-drafts.fig" },
  via: "figma",
  source: "Picked in the last three drafts",
  learned: learnedAt(11, 15),
  uses: 0,
};

const LEARNED_P4: Memory = {
  id: "p4",
  tag: "Project",
  text: "Redesign ships Dec 11",
  artifact: { name: "standup-nov-14.md" },
  via: "notion",
  replaces: "p1",
  related: ["p5"],
  source: "Lea moved it in today's standup",
  learned: learnedAt(11, 15),
  uses: 0,
};

type Beat = { at: number; use?: string[]; recall?: string[]; learn?: Memory };

const BEATS: Beat[] = [
  { at: 900, use: ["linear"], recall: ["f1"] },
  { at: 3000, use: [], recall: [] },
  { at: 3600, use: ["figma"] },
  { at: 4700, learn: LEARNED_F4 },
  { at: 5600, use: [] },
  { at: 7200, use: ["notion"] },
  { at: 8300, learn: LEARNED_P4 },
  { at: 9200, use: [] },
  { at: 11400, use: ["github"], recall: ["p4", "p5"] },
  { at: 14200, use: [], recall: [] },
];

const RESET_AT = 17_500;
const FADE_MS = 400;
const RETRY_MS = 500;

export default defineComponent({
  name: "DzPage",
  setup() {
    const memories = shallowRef<Memory[]>(MEMORIES);
    const tools = shallowRef<MemoryTool[]>(TOOLS);
    const using = shallowRef<string[]>([]);
    const recalling = shallowRef<string[]>([]);
    const fading = shallowRef(false);
    const host = shallowRef<HTMLElement | null>(null);
    let paused = false;
    let stopped = false;
    let round = 0;
    const timers: number[] = [];

    const later = (run: () => void, delay: number) => {
      timers.push(
        window.setTimeout(() => {
          run();
        }, delay),
      );
    };
    const clearTimers = () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
    };

    const storyboard = () => {
      clearTimers();
      for (const beat of BEATS) {
        later(() => {
          if (stopped) return;
          if (beat.use) using.value = beat.use;
          if (beat.recall) recalling.value = beat.recall;
          if (beat.learn) memories.value = [...memories.value, beat.learn];
        }, beat.at);
      }
      const finish = () => {
        if (stopped) return;
        if (
          paused ||
          host.value?.contains(document.activeElement) ||
          document.querySelector(".ui-mgc__card:popover-open")
        ) {
          later(finish, RETRY_MS);
          return;
        }
        fading.value = true;
        later(() => {
          if (stopped) return;
          memories.value = MEMORIES;
          recalling.value = [];
          using.value = [];
          tools.value = TOOLS;
          fading.value = false;
          round += 1;
          storyboard();
        }, FADE_MS);
      };
      later(finish, RESET_AT);
    };

    storyboard();
    onUnmounted(() => {
      stopped = true;
      clearTimers();
    });

    const stop = (event: Event) => {
      if (!event.isTrusted) return;
      stopped = true;
      fading.value = false;
    };

    return () =>
      h(
        "div",
        {
          ref: host,
          class: "mg-demo",
          "data-fading": fading.value ? "" : undefined,
          onPointerdownCapture: stop,
          onKeydownCapture: stop,
          onPointerenter: () => {
            paused = true;
          },
          onPointerleave: () => {
            paused = false;
          },
        },
        [
          h(MemoryGraph, {
            title: "What Assistant knows and can reach",
            agent: { id: "assistant", name: "Assistant", subtitle: "Personal assistant" },
            memories: memories.value,
            tools: tools.value,
            using: using.value,
            recalling: recalling.value,
            now: NOW,
            catalog: CATALOG,
            onAddTool: (tool: MemoryTool) => {
              tools.value = [...tools.value, tool];
            },
            onAddFiles: (files: File[]) => {
              memories.value = [
                ...memories.value,
                ...files.map((file, index) => ({
                  id: `file-${Date.now()}-${index}`,
                  tag: "File",
                  text: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
                  artifact: { name: file.name },
                  source: "You added it just now",
                  learned: Date.now(),
                  uses: 0,
                })),
              ];
            },
            onForget: (memory: Memory) => {
              memories.value = memories.value.filter((entry) => entry.id !== memory.id);
            },
          }),
        ],
      );
  },
});
