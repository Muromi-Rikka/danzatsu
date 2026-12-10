import {
  Fragment,
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui-vue/dropdown-menu";
import "@danzatsu/agent-ui-core/css/commit-trail/commit-trail.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export interface TrackAuthor {
  name: string;
  agent?: boolean;
  color?: string;
  avatar?: VNode | string | number | null;
}

export interface TrackCommit {
  id: string;
  message: string;
  author: TrackAuthor;
  coAuthor?: TrackAuthor;
  time?: number | Date | string;
  tag?: string;
  kind?: string;
  files?: number;
  added?: number;
  removed?: number;
  body?: string;
  commits?: TrackCommit[];
  pending?: boolean;
}

export interface CommitTrailLabels {
  title: string;
  empty: string;
  committing: string;
  untitled: string;
  copy: string;
  copied: string;
  with: string;
  now: string;
  switchBranch: string;
  file: string;
  branch: string;
  commits: (n: number) => string;
  files: (n: number) => string;
  landed: (who: string, message: string) => string;
}

export interface CommitTrailProps {
  commits: TrackCommit[];
  refs?: Record<string, string>;
  kinds?: Record<string, { label?: string; color?: string }>;
  branches?: string[];
  branch?: string;
  defaultBranch?: string;
  onBranchChange?: (branch: string) => void;
  open?: string | null;
  defaultOpen?: string | null;
  onOpenChange?: (id: string | null) => void;
  expanded?: string[];
  defaultExpanded?: string[];
  onExpandedChange?: (ids: string[]) => void;
  hasMore?: boolean;
  maxHeight?: number;
  locale?: string;
  labels?: Partial<CommitTrailLabels>;
  className?: string;
}

const KIND_LABELS: Record<string, string> = {
  feat: "Feature",
  fix: "Fix",
  refactor: "Refactor",
  perf: "Perf",
  docs: "Docs",
  test: "Tests",
  chore: "Chore",
  release: "Release",
  merge: "Merge",
};

const KIND_VARS = new Set(Object.keys(KIND_LABELS));

const DEFAULT_LABELS: CommitTrailLabels = {
  title: "Commits",
  empty: "No commits yet",
  committing: "Committing",
  untitled: "No message",
  copy: "Copy hash",
  copied: "Copied",
  with: "with",
  now: "now",
  switchBranch: "Switch branch",
  file: "File",
  branch: "Branch",
  commits: (n) => `${n} ${n === 1 ? "commit" : "commits"}`,
  files: (n) => `${n} ${n === 1 ? "file" : "files"}`,
  landed: (who, message) => `${who} committed: ${message}`,
};

const NO_EXPANDED: string[] = [];
const NO_BRANCHES: string[] = [];

function stampOf(time: TrackCommit["time"]): number | null {
  if (time === undefined) return null;
  if (time instanceof Date) return time.getTime();
  if (typeof time === "number") return Number.isFinite(time) ? time : null;
  if (typeof time === "string" && /^\d{4}-\d{2}-\d{2}/.test(time)) {
    const parsed = Date.parse(time);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

function ago(ms: number, nowWord: string): string {
  const total = Math.max(0, ms / 1_000);
  if (total < 45) return nowWord;
  const minutes = Math.round(total / 60);
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  if (days < 30) return `${Math.floor(days / 7)}w`;
  if (days < 365) return `${Math.floor(days / 30)}mo`;
  return `${Math.floor(days / 365)}y`;
}

function fullDate(ms: number, locale: string): string {
  return new Date(ms).toLocaleString(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function normalizeCommits(commits: TrackCommit[], depth = 0): TrackCommit[] {
  return (Array.isArray(commits) ? commits : [])
    .filter(
      (commit) =>
        commit !== null &&
        typeof commit === "object" &&
        typeof commit.id === "string" &&
        commit.id.length > 0,
    )
    .map((commit) => {
      const next = Object.assign({}, commit);
      next.message = (commit.message ?? "").replace(/\s+/g, " ").trim();
      next.author =
        commit.author && typeof commit.author === "object"
          ? Object.assign({}, commit.author, { name: (commit.author.name ?? "").trim() })
          : { name: "" };
      next.commits = depth === 0 ? normalizeCommits(commit.commits ?? [], 1) : undefined;
      return next;
    });
}

const isFile = (name: string) => /\.[a-z0-9]{1,6}$/i.test(name);
const plain = (message: string) => message.replaceAll("`", "");

function useTouch(): () => boolean {
  const touch = shallowRef(false);
  onMounted(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const query = window.matchMedia("(hover: none) and (pointer: coarse)");
    const update = () => {
      touch.value = query.matches;
    };
    update();
    query.addEventListener?.("change", update);
    onScopeDispose(() => query.removeEventListener?.("change", update));
  });
  return () => touch.value;
}

/** One row of trail after `index`, stopping at the next pending, open or expanded row. */
function rowsAfter(
  list: TrackCommit[],
  index: number,
  openBranches: string[],
  openId: string | null,
): number {
  let rows = 0;
  for (let at = index + 1; at < list.length && rows < 1; at += 1) {
    rows += 1;
    const commit = list[at]!;
    if (
      commit.pending ||
      ((commit.commits?.length ?? 0) > 0 && openBranches.includes(commit.id)) ||
      openId === commit.id
    ) {
      break;
    }
  }
  return rows;
}

function CaretIcon(): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      width: "12",
      height: "12",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9" })],
  );
}

function CheckIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", width: "16", height: "16" }, [
    h("path", { d: "M5 8.3L7 10.2L11 6", pathLength: 1 }),
  ]);
}

function RunningIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", width: "16", height: "16" }, [
    h("circle", { class: "ui-cmtc__track", cx: "8", cy: "8", r: "6.25" }),
    h("circle", { class: "ui-cmtc__arc", cx: "8", cy: "8", r: "6.25" }),
  ]);
}

function RefIcon({ file }: { file: boolean }): VNode {
  const children = file
    ? [
        h("path", { d: "M8 7L16 7" }),
        h("path", { d: "M8 11L12 11" }),
        h("path", {
          d: "M13 21.5V21C13 18.1716 13 16.7574 13.8787 15.8787C14.7574 15 16.1716 15 19 15H19.5M20 13.3431V10C20 6.22876 20 4.34315 18.8284 3.17157C17.6569 2 15.7712 2 12 2C8.22877 2 6.34315 2 5.17157 3.17157C4 4.34314 4 6.22876 4 10L4 14.5442C4 17.7892 4 19.4117 4.88607 20.5107C5.06508 20.7327 5.26731 20.9349 5.48933 21.1139C6.58831 22 8.21082 22 11.4558 22C12.1614 22 12.5141 22 12.8372 21.886C12.9044 21.8623 12.9702 21.835 13.0345 21.8043C13.3436 21.6564 13.593 21.407 14.0919 20.9081L18.8284 16.1716C19.4065 15.5935 19.6955 15.3045 19.8478 14.9369C20 14.5694 20 14.1606 20 13.3431Z",
        }),
      ]
    : [
        h("path", {
          d: "M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5",
        }),
        h("path", { d: "M5 7L5 17" }),
        h("path", { d: "M7 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0" }),
        h("path", { d: "M21 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0" }),
        h("path", { d: "M7 19a2 2 0 1 1-4 0a2 2 0 1 1 4 0" }),
      ];
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      width: "11",
      height: "11",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    children,
  );
}

function CopyIcon(): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      width: "13",
      height: "13",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M7.5 14.5C7.5 11.2002 7.5 9.55025 8.52513 8.52513C9.55025 7.5 11.2002 7.5 14.5 7.5C17.7998 7.5 19.4497 7.5 20.4749 8.52513C21.5 9.55025 21.5 11.2002 21.5 14.5C21.5 17.7998 21.5 19.4497 20.4749 20.4749C19.4497 21.5 17.7998 21.5 14.5 21.5C11.2002 21.5 9.55025 21.5 8.52513 20.4749C7.5 19.4497 7.5 17.7998 7.5 14.5Z",
      }),
      h("path", {
        d: "M7.5 16.5C6.10355 16.5 5.40533 16.5 4.84402 16.3036C3.83866 15.9518 3.0482 15.1613 2.69641 14.156C2.5 13.5947 2.5 12.8964 2.5 11.5V9.5C2.5 6.20017 2.5 4.55025 3.52513 3.52513C4.55025 2.5 6.20017 2.5 9.5 2.5H11.5C12.8964 2.5 13.5947 2.5 14.156 2.69641C15.1613 3.0482 15.9518 3.83866 16.3036 4.84402C16.5 5.40533 16.5 6.10355 16.5 7.5",
      }),
    ],
  );
}

function TickIcon(): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      width: "12",
      height: "12",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M5 12.5L9.5 17L19 7" })],
  );
}

const CELLS = [0, 1, 2, 3, 4, 5, 6, 7, 8];

/** The chunk's name hash: a 31-multiply seed retried until at least five cells light. */
function markBits(name: string): number[] {
  let seed = 0;
  for (const character of name) seed = (seed * 31 + character.charCodeAt(0)) >>> 0 || 0;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const value = (seed >> ((attempt % 26) & 63)) & 63;
    const cells = [0, 1, 2].flatMap((bit) => {
      const on = (value >> (bit * 2)) & 1;
      return [on, (value >> (bit * 2 + 1)) & 1, on];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

/** The 3×3 pixel glyph an agent gets before its name — deterministic per name. */
function AgentMark({ name, color }: { name: string; color?: string }): VNode {
  const bits = markBits(name);
  return h(
    "span",
    {
      class: "ui-cmtc__mark",
      "aria-hidden": "true",
      style: color ? withVars({ "--ui-cmtc-mark": color }) : undefined,
    },
    CELLS.map((cell) => h("i", { key: cell, "data-on": bits[cell] ? "" : undefined })),
  );
}

/** The light that runs up the last stretch of trail into a commit still being written. */
function Spark({ rows, row }: { rows: number; row: number }): VNode | null {
  if (rows < 1) return null;
  const span = rows * row - 8;
  const d = `M9 ${span} V0`;
  return h(
    "svg",
    {
      class: "ui-cmtc__spark",
      viewBox: `0 0 28 ${span}`,
      width: "28",
      height: span,
      "aria-hidden": "true",
      style: withVars({ "--len": span, "--tail": 28 }),
    },
    Array.from({ length: 14 }, (_, slice) =>
      h("path", {
        key: `${span}-${14 - slice}`,
        d,
        class: "ui-cmtc__slice",
        style: withVars({
          "--k": (14 - slice) * 2,
          opacity: (slice + 1) / 14,
          strokeDasharray: "2 9999",
        }),
      }),
    ),
  );
}

type RefTip = { name: string; file: boolean; top: number; left: number; below: boolean };

function personOf(author: TrackAuthor): VNode {
  return h(
    "span",
    {
      class: "ui-cmtc__name",
      style: author.color ? withVars({ "--ui-cmtc-mark": author.color }) : undefined,
    },
    [
      author.agent
        ? AgentMark({ name: author.name })
        : author.avatar
          ? h("span", { class: "ui-cmtc__icon", "aria-hidden": "true" }, [author.avatar])
          : null,
      author.name,
    ],
  );
}

export const CommitTrail = defineComponent({
  name: "CommitTrail",
  inheritAttrs: false,
  props: {
    commits: { type: Array as PropType<TrackCommit[]>, required: true },
    refs: { type: Object as PropType<Record<string, string>>, default: undefined },
    kinds: {
      type: Object as PropType<Record<string, { label?: string; color?: string }>>,
      default: undefined,
    },
    branches: { type: Array as PropType<string[]>, default: () => NO_BRANCHES },
    branch: { type: String, default: undefined },
    defaultBranch: { type: String, default: undefined },
    onBranchChange: {
      type: Function as PropType<(branch: string) => void>,
      default: undefined,
    },
    open: { type: String as PropType<string | null>, default: undefined },
    defaultOpen: { type: String as PropType<string | null>, default: null },
    onOpenChange: {
      type: Function as PropType<(id: string | null) => void>,
      default: undefined,
    },
    expanded: { type: Array as PropType<string[]>, default: undefined },
    defaultExpanded: { type: Array as PropType<string[]>, default: () => NO_EXPANDED },
    onExpandedChange: {
      type: Function as PropType<(ids: string[]) => void>,
      default: undefined,
    },
    hasMore: { type: Boolean, default: undefined },
    maxHeight: { type: Number, default: undefined },
    locale: { type: String, default: "en-US" },
    labels: { type: Object as PropType<Partial<CommitTrailLabels>>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = useId();
    const words = computed(() => ({ ...DEFAULT_LABELS, ...props.labels }));
    const [currentBranch, setBranch] = useChange(
      () => props.branch,
      props.defaultBranch ?? props.branches[0] ?? "",
      props.onBranchChange,
    );
    const [openId, setOpen] = useChange<string | null>(
      () => props.open,
      props.defaultOpen,
      props.onOpenChange,
    );
    const [openBranches, setOpenBranches] = useChange<string[]>(
      () => props.expanded,
      props.defaultExpanded,
      props.onExpandedChange,
    );
    const menuOpen = shallowRef(false);
    const copied = shallowRef<string | null>(null);
    const tip = shallowRef<RefTip | null>(null);
    const landed = shallowRef("");
    const entered = shallowRef<string[]>([]);
    const seenIds = shallowRef<Set<string> | null>(null);
    const seenBranch = shallowRef(currentBranch());
    const touch = useTouch();
    const clock = useNow(
      () => true,
      () => undefined,
    );
    const branchButton = shallowRef<HTMLElement | null>(null);
    const tipRef = shallowRef<HTMLElement | null>(null);
    const tipTimer = shallowRef<number | null>(null);
    const copyTimer = shallowRef<number | null>(null);
    let enterTimer: number | undefined;

    const items = computed(() => normalizeCommits(props.commits));
    const total = computed(() =>
      items.value.reduce(
        (sum, commit) =>
          sum +
          (commit.pending ? 0 : 1) +
          (commit.commits?.filter((sub) => !sub.pending).length ?? 0),
        0,
      ),
    );
    const pendingIds = computed(() =>
      items.value.filter((commit) => commit.pending).map((commit) => commit.id),
    );
    const pendingKey = computed(() => pendingIds.value.join("|"));
    const seenPending = shallowRef<string[]>(pendingIds.value);

    watch(
      [items, currentBranch],
      () => {
        const previous = seenBranch.value === currentBranch() ? seenIds.value : null;
        const ids = items.value.map((commit) => commit.id);
        const added = previous ? ids.filter((id) => !previous.has(id)) : [];
        seenIds.value = new Set(ids);
        seenBranch.value = currentBranch();
        if (added.length === 0) return;
        entered.value = added;
        if (enterTimer !== undefined) clearTimeout(enterTimer);
        enterTimer = window.setTimeout(() => {
          entered.value = [];
        }, 1_500);
      },
      { flush: "post" },
    );

    watch(
      [pendingKey, items],
      () => {
        const still = new Set(pendingIds.value);
        const landedIds = seenPending.value.filter((id) => !still.has(id));
        seenPending.value = pendingIds.value;
        if (landedIds.length === 0) return;
        const commit = items.value.find((item) => item.id === landedIds[0]);
        if (commit) landed.value = words.value.landed(commit.author.name, plain(commit.message));
      },
      { flush: "post" },
    );

    onScopeDispose(() => {
      if (enterTimer !== undefined) clearTimeout(enterTimer);
      if (tipTimer.value !== null) clearTimeout(tipTimer.value);
      if (copyTimer.value !== null) clearTimeout(copyTimer.value);
    });

    watch(
      tip,
      (value, _old, onCleanup) => {
        const el = tipRef.value;
        if (!value || !el) return;
        if (typeof el.showPopover === "function") {
          try {
            el.showPopover();
          } catch {
            /* the top layer is a nicety, not a requirement */
          }
        }
        onCleanup(() => {
          if (typeof el.hidePopover === "function") {
            try {
              el.hidePopover();
            } catch {
              /* already closed */
            }
          }
        });
      },
      { flush: "post" },
    );

    const kindOf = (kind?: string): { label: string; css: string } | null => {
      if (!kind) return null;
      const key = kind.trim().toLowerCase();
      const custom = props.kinds?.[key];
      const label = custom?.label ?? KIND_LABELS[key] ?? kind;
      const css =
        custom?.color ??
        (KIND_VARS.has(key) ? `var(--ui-cmtc-kind-${key})` : "var(--ui-cmtc-muted)");
      return { label, css };
    };

    const authorLabel = (commit: TrackCommit) =>
      commit.coAuthor
        ? `${commit.author.name} ${words.value.with} ${commit.coAuthor.name}`
        : commit.author.name;

    const timeLabel = (commit: TrackCommit): { rel: string; full: string | null } => {
      const stamp = stampOf(commit.time);
      if (stamp === null) {
        return { rel: typeof commit.time === "string" ? commit.time : "", full: null };
      }
      return { rel: ago(clock() - stamp, words.value.now), full: fullDate(stamp, props.locale) };
    };

    const toggleBranch = (commit: TrackCommit) => {
      const branches = openBranches();
      setOpenBranches(
        branches.includes(commit.id)
          ? branches.filter((id) => id !== commit.id)
          : [...branches, commit.id],
      );
    };

    const toggle = (commit: TrackCommit) => {
      if ((commit.commits?.length ?? 0) > 0) {
        toggleBranch(commit);
        return;
      }
      setOpen(openId() === commit.id ? null : commit.id);
    };

    const copyHash = async (id: string) => {
      try {
        await navigator.clipboard.writeText(id);
        copied.value = id;
        if (copyTimer.value !== null) clearTimeout(copyTimer.value);
        copyTimer.value = window.setTimeout(() => {
          copied.value = null;
        }, 1600);
      } catch {
        copied.value = null;
      }
    };

    const showTip = (event: PointerEvent, name: string, file: boolean) => {
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      if (tipTimer.value !== null) clearTimeout(tipTimer.value);
      tipTimer.value = window.setTimeout(() => {
        const below = rect.top < 34;
        tip.value = {
          name,
          file,
          below,
          top: below ? rect.bottom + 6 : rect.top - 30,
          left: Math.max(8, rect.left),
        };
      }, 400);
    };

    const hideTip = () => {
      if (tipTimer.value !== null) {
        clearTimeout(tipTimer.value);
        tipTimer.value = null;
      }
      tip.value = null;
    };

    const renderMessage = (message: string): Array<string | VNode> => {
      const parts = message.split(/(`[^`]+`)/);
      let offset = 0;
      return parts.map((part) => {
        const start = offset;
        offset += part.length;
        if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
          const name = part.slice(1, -1);
          const file = isFile(name);
          return h(
            "span",
            {
              key: `${start}-${part.length}`,
              class: "ui-cmtc__ref",
              onPointerenter: (event: PointerEvent) => {
                if (event.pointerType === "mouse") showTip(event, name, file);
              },
              onPointerleave: hideTip,
            },
            [RefIcon({ file }), h("span", { class: "ui-cmtc__ref-name" }, [name])],
          );
        }
        return h(Fragment, { key: `${start}-${part.length}` }, [part]);
      });
    };

    const renderInfo = (commit: TrackCommit): VNode => {
      const time = timeLabel(commit);
      const files =
        typeof commit.files === "number" && Number.isFinite(commit.files) && commit.files >= 0
          ? Math.round(commit.files)
          : null;
      const added =
        typeof commit.added === "number" && Number.isFinite(commit.added) && commit.added >= 0
          ? Math.round(commit.added)
          : null;
      const removed =
        typeof commit.removed === "number" && Number.isFinite(commit.removed) && commit.removed >= 0
          ? Math.round(commit.removed)
          : null;
      const body = typeof commit.body === "string" ? commit.body.trim() : "";
      const isCopied = copied.value === commit.id;
      return h("div", { class: "ui-cmtc__info" }, [
        h("p", { class: "ui-cmtc__line" }, [
          h("span", { class: "ui-cmtc__by", dir: "auto" }, [
            personOf(commit.author),
            commit.coAuthor
              ? h(Fragment, undefined, [
                  h("span", { class: "ui-cmtc__with" }, [words.value.with]),
                  personOf(commit.coAuthor),
                ])
              : null,
          ]),
          h("span", { class: "ui-cmtc__sep", "aria-hidden": "true" }, ["·"]),
          time.full ? h("span", { class: "ui-cmtc__date", dir: "auto" }, [time.full]) : null,
        ]),
        h("p", { class: "ui-cmtc__line" }, [
          h("code", { class: "ui-cmtc__hash", title: commit.id }, [commit.id.slice(0, 7)]),
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-cmtc__copy",
              "aria-label": isCopied ? words.value.copied : words.value.copy,
              title: isCopied ? words.value.copied : words.value.copy,
              "data-done": isCopied ? "" : undefined,
              onClick: () => void copyHash(commit.id),
            },
            { default: () => [CopyIcon()] },
          ),
          files === null
            ? null
            : h(Fragment, undefined, [
                h("span", { class: "ui-cmtc__sep", "aria-hidden": "true" }, ["·"]),
                h("span", undefined, [words.value.files(files)]),
              ]),
          added === null && removed === null
            ? null
            : h("span", { class: "ui-cmtc__diff", dir: "ltr" }, [
                added === null ? null : h("span", { class: "ui-cmtc__add" }, [`+${added}`]),
                removed === null ? null : h("span", { class: "ui-cmtc__del" }, [`−${removed}`]),
              ]),
        ]),
        body ? h("p", { class: "ui-cmtc__body", dir: "auto" }, [body]) : null,
      ]);
    };

    const renderSub = (sub: TrackCommit, parentIndex: number, subIndex: number): VNode => {
      const detailsId = `${uid}-${parentIndex}-${subIndex}`;
      const isOpen = openId() === sub.id;
      const time = timeLabel(sub);
      const kind = kindOf(sub.kind);
      const message = plain(sub.message);
      return h("li", { class: "ui-cmtc__sub", key: sub.id, "data-open": isOpen ? "" : undefined }, [
        h(
          Button,
          {
            unstyled: true,
            type: "button",
            className: "ui-cmtc__subrow",
            "data-cmtc-row": "",
            title: authorLabel(sub),
            "aria-expanded": isOpen,
            "aria-controls": detailsId,
            onClick: () => toggle(sub),
          },
          {
            default: () => [
              h("span", { class: "ui-cmtc__dot", "aria-hidden": "true" }),
              h(
                "span",
                {
                  class: "ui-cmtc__submsg",
                  title: message || undefined,
                  "data-untitled": message ? undefined : "",
                },
                [
                  h("bdi", undefined, [
                    message ? renderMessage(sub.message) : words.value.untitled,
                  ]),
                ],
              ),
              h("span", { class: "ui-cmtc__sr" }, [`– ${authorLabel(sub)}`]),
              kind
                ? h(
                    "span",
                    {
                      class: "ui-cmtc__kind",
                      title: kind.label,
                      style: withVars({ "--ui-cmtc-k": kind.css }),
                    },
                    [h("bdi", undefined, [kind.label])],
                  )
                : null,
              h("span", { class: "ui-cmtc__detail" }, [h("bdi", undefined, [time.rel])]),
            ],
          },
        ),
        h(
          "div",
          {
            class: "ui-cmtc__details",
            id: detailsId,
            "data-nested": "true",
            "data-open": isOpen ? "" : undefined,
            inert: !isOpen || undefined,
          },
          [h("div", { class: "ui-cmtc__details-in" }, [renderInfo(sub)])],
        ),
      ]);
    };

    const renderRow = (commit: TrackCommit, index: number): VNode => {
      const kind = kindOf(commit.kind);
      const time = timeLabel(commit);
      const isOpen = openId() === commit.id;
      const branchCommits = commit.commits ?? [];
      const hasBranch = branchCommits.length > 0;
      const branchOpen = openBranches().includes(commit.id);
      const detailsId = `${uid}-${index}`;
      const message = plain(commit.message);
      const previous = index > 0 ? items.value[index - 1] : undefined;
      const next = items.value[index + 1];
      const pendingAt = items.value.findIndex((item) => item.pending);
      const sparkRows =
        pendingAt >= 0 ? rowsAfter(items.value, pendingAt, openBranches(), openId()) : 0;
      const inSpark = (at: number) =>
        pendingAt >= 0 && at >= pendingAt && at < pendingAt + sparkRows;
      const rowAttrs = {
        "data-in": previous
          ? previous.pending || commit.pending || inSpark(index - 1)
            ? "off"
            : "on"
          : undefined,
        "data-out":
          !next && !props.hasMore
            ? undefined
            : commit.pending || next?.pending || inSpark(index)
              ? "off"
              : "on",
      };
      const entering = entered.value.includes(commit.id);

      if (commit.pending) {
        return h(
          "li",
          {
            class: "ui-cmtc__item",
            key: commit.id,
            ...rowAttrs,
            "data-pending": "",
            "data-enter": entering ? "" : undefined,
            style: withVars({ "--ui-cmtc-i": Math.min(index, 12) }),
          },
          [
            Spark({ rows: sparkRows, row: touch() ? 40 : 32 }),
            h(
              "div",
              {
                class: "ui-cmtc__row",
                role: "group",
                "aria-label": `${commit.author.name || "—"}: ${words.value.committing} – ${message}`,
                title: authorLabel(commit),
              },
              [
                h(
                  "span",
                  { class: "ui-cmtc__marker", "data-kind": "running", "aria-hidden": "true" },
                  [RunningIcon()],
                ),
                h(
                  "span",
                  {
                    class: "ui-cmtc__msg",
                    title: message || words.value.untitled,
                    "data-untitled": message ? undefined : "",
                  },
                  [
                    h("bdi", undefined, [
                      message ? renderMessage(commit.message) : words.value.committing,
                    ]),
                  ],
                ),
                h("span", { class: "ui-cmtc__sr" }, [` – ${authorLabel(commit)}`]),
                h("span", { class: "ui-cmtc__time" }, [
                  h("span", { class: "ui-cmtc__status" }, [words.value.committing]),
                ]),
              ],
            ),
          ],
        );
      }

      return h(
        "li",
        {
          class: "ui-cmtc__item",
          key: commit.id,
          ...rowAttrs,
          "data-open": isOpen ? "" : undefined,
          "data-expanded": hasBranch && branchOpen ? "true" : undefined,
          "data-enter": entering ? "" : undefined,
          style: withVars({ "--ui-cmtc-i": Math.min(index, 12) }),
        },
        [
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-cmtc__row",
              "data-cmtc-row": "",
              title: authorLabel(commit),
              "aria-expanded": hasBranch ? branchOpen : isOpen,
              "aria-controls": detailsId,
              onClick: () => toggle(commit),
            },
            {
              default: () => [
                h(
                  "span",
                  { class: "ui-cmtc__marker", "data-kind": "done", "aria-hidden": "true" },
                  [CheckIcon()],
                ),
                h(
                  "span",
                  {
                    class: "ui-cmtc__msg",
                    title: message || undefined,
                    "data-untitled": message ? undefined : "",
                  },
                  [
                    h("bdi", undefined, [
                      message ? renderMessage(commit.message) : words.value.untitled,
                    ]),
                  ],
                ),
                h("span", { class: "ui-cmtc__sr" }, [`– ${authorLabel(commit)}`]),
                commit.tag
                  ? h("span", { class: "ui-cmtc__tag", title: commit.tag }, [commit.tag])
                  : null,
                hasBranch
                  ? h(Fragment, undefined, [
                      h("span", { class: "ui-cmtc__fold", "aria-hidden": "true" }, [CaretIcon()]),
                      h("span", { class: "ui-cmtc__sr" }, [
                        `, ${words.value.commits(branchCommits.length)}`,
                      ]),
                    ])
                  : null,
                kind
                  ? h(
                      "span",
                      {
                        class: "ui-cmtc__kind",
                        title: kind.label,
                        style: withVars({ "--ui-cmtc-k": kind.css }),
                      },
                      [h("bdi", undefined, [kind.label])],
                    )
                  : null,
                h("span", { class: "ui-cmtc__time" }, [h("bdi", undefined, [time.rel])]),
              ],
            },
          ),
          hasBranch
            ? h(Fragment, undefined, [
                h("span", { class: "ui-cmtc__wire", "aria-hidden": "true" }, [
                  h(
                    "svg",
                    { class: "ui-cmtc__bend", viewBox: "0 0 28 14", width: "28", height: "14" },
                    [h("path", { d: "M9 0 C9 8 21 6 21 14" })],
                  ),
                  h("span", { class: "ui-cmtc__spine" }),
                  h(
                    "svg",
                    {
                      class: "ui-cmtc__bend ui-cmtc__bend--in",
                      viewBox: "0 0 28 14",
                      width: "28",
                      height: "14",
                    },
                    [h("path", { d: "M21 0 C21 8 9 6 9 14" })],
                  ),
                ]),
                h(
                  "div",
                  {
                    class: "ui-cmtc__subs",
                    id: detailsId,
                    "data-open": branchOpen ? "true" : undefined,
                    inert: !branchOpen || undefined,
                  },
                  [
                    h(
                      "ul",
                      {
                        class: "ui-cmtc__sublist",
                        "aria-label": message || words.value.commits(branchCommits.length),
                      },
                      branchCommits.map((sub, subIndex) => renderSub(sub, index, subIndex)),
                    ),
                  ],
                ),
              ])
            : h(
                "div",
                {
                  class: "ui-cmtc__details",
                  id: detailsId,
                  "data-open": isOpen ? "" : undefined,
                  inert: !isOpen || undefined,
                },
                [h("div", { class: "ui-cmtc__details-in" }, [renderInfo(commit)])],
              ),
        ],
      );
    };

    const onListKeyDown = (event: KeyboardEvent) => {
      const rows = Array.from(
        (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>("[data-cmtc-row]"),
      ).filter((row) => !row.closest("[inert]"));
      if (rows.length === 0) return;
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const index = active ? rows.indexOf(active) : -1;

      if (event.key === "Escape") {
        if (openId() !== null) {
          event.preventDefault();
          setOpen(null);
          return;
        }
        const item = active?.closest<HTMLElement>(".ui-cmtc__item");
        if (item && item.hasAttribute("data-expanded")) {
          const roster = Array.from(
            (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(".ui-cmtc__item"),
          );
          const position = roster.indexOf(item);
          const commit = position >= 0 ? items.value[position] : undefined;
          if (commit) {
            event.preventDefault();
            toggleBranch(commit);
          }
        }
        return;
      }

      const go = (nextIndex: number) => {
        event.preventDefault();
        rows[Math.max(0, Math.min(rows.length - 1, nextIndex))]?.focus();
      };
      if (event.key === "ArrowDown") go(index + 1);
      else if (event.key === "ArrowUp") go(index <= 0 ? 0 : index - 1);
      else if (event.key === "Home") go(0);
      else if (event.key === "End") go(rows.length - 1);
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const current = currentBranch();
      const open = openId();
      const menu = menuOpen.value;
      const branches = props.branches;

      const head = h("div", { class: "ui-cmtc__head" }, [
        h("span", { class: "ui-cmtc__switch" }, [
          branches.length > 1
            ? h(
                DropdownMenu,
                {
                  open: menu,
                  onOpenChange: (next: boolean) => {
                    menuOpen.value = next;
                  },
                },
                {
                  default: () => {
                    const branchContent = () => [
                      h("span", { class: "ui-cmtc__branch-name", dir: "auto" }, [current]),
                      h("span", { class: "ui-cmtc__chev" }, [CaretIcon()]),
                    ];
                    return [
                      h(
                        DropdownMenuTrigger,
                        { unstyled: true, asChild: true },
                        {
                          default: branchContent,
                          render: ({
                            props: partProps,
                            children,
                          }: {
                            props: Record<string, unknown>;
                            children?: unknown;
                          }) =>
                            h(
                              Button,
                              {
                                ...partProps,
                                unstyled: true,
                                type: "button",
                                className: "ui-cmtc__branch",
                                "aria-label": `${words.value.switchBranch}: ${current}`,
                                ref: (node: unknown) => {
                                  const instance = node as { $el?: HTMLElement } | null;
                                  branchButton.value =
                                    instance?.$el ?? (node as HTMLElement | null);
                                },
                              },
                              {
                                default: () => (children ? h(children as never) : branchContent()),
                              },
                            ),
                        },
                      ),
                      h(
                        DropdownMenuContent,
                        {
                          unstyled: true,
                          className: "ui-cmtc__menu",
                          "aria-label": words.value.switchBranch,
                        },
                        {
                          render: ({
                            props: partProps,
                            children,
                          }: {
                            props: Record<string, unknown>;
                            children?: unknown;
                          }) => h("div", partProps, [h(children as never)]),
                          default: () => [
                            h(
                              DropdownMenuRadioGroup,
                              {
                                value: current,
                                onValueChange: (name: string) => setBranch(name),
                              },
                              {
                                default: () =>
                                  branches.map((name) => {
                                    const isCurrent = name === current;
                                    return h(
                                      DropdownMenuRadioItem,
                                      {
                                        key: name,
                                        unstyled: true,
                                        closeOnSelect: true,
                                        value: name,
                                        className: "ui-cmtc__option",
                                      },
                                      {
                                        default: () => [
                                          h(
                                            "span",
                                            {
                                              class: "ui-cmtc__option-name",
                                              dir: "auto",
                                              title: name,
                                            },
                                            [name],
                                          ),
                                          isCurrent
                                            ? h("span", { class: "ui-cmtc__option-tick" }, [
                                                TickIcon(),
                                              ])
                                            : null,
                                        ],
                                      },
                                    );
                                  }),
                              },
                            ),
                          ],
                        },
                      ),
                    ];
                  },
                },
              )
            : h("span", { class: "ui-cmtc__branch", "data-static": "" }, [
                h("span", { class: "ui-cmtc__branch-name", dir: "auto" }, [
                  current || words.value.title,
                ]),
              ]),
        ]),
        h("span", { class: "ui-cmtc__count", dir: "auto" }, [words.value.commits(total.value)]),
      ]);

      const list = h(
        "ol",
        {
          class: "ui-cmtc__list",
          "aria-label": current ? `${words.value.title} – ${current}` : words.value.title,
          "data-more": props.hasMore ? "true" : undefined,
          onKeydown: onListKeyDown,
        },
        items.value.map((commit, index) => renderRow(commit, index)),
      );

      const tipValue = tip.value;

      const classValue = cn("ui-cmtc", props.className, attrClass as string | undefined);

      return h(
        "div",
        {
          ...rest,
          class: classValue || undefined,
          "data-open": open !== null ? "" : undefined,
          style:
            props.maxHeight === undefined
              ? undefined
              : withVars({ "--ui-cmtc-max": `${props.maxHeight}px` }),
        },
        [
          head,
          items.value.length === 0
            ? h("p", { class: "ui-cmtc__empty" }, [words.value.empty])
            : null,
          h("div", { class: "ui-cmtc__scroll", hidden: items.value.length === 0 }, [list]),
          tipValue
            ? h(
                "div",
                {
                  ref: tipRef,
                  class: "ui-cmtc__card-tip",
                  role: "tooltip",
                  popover: "manual",
                  "data-below": tipValue.below ? "" : undefined,
                  style: { top: `${tipValue.top}px`, left: `${tipValue.left}px` },
                },
                [
                  h("span", { class: "ui-cmtc__tip-icon" }, [RefIcon({ file: tipValue.file })]),
                  h("span", { class: "ui-cmtc__tip-name" }, [tipValue.name]),
                  h("span", { class: "ui-cmtc__tip-detail" }, [
                    props.refs?.[tipValue.name] ??
                      (tipValue.file ? words.value.file : words.value.branch),
                  ]),
                ],
              )
            : null,
          h("span", { class: "ui-cmtc__sr", role: "status", "aria-live": "polite" }, [
            landed.value,
          ]),
        ],
      );
    };
  },
});
