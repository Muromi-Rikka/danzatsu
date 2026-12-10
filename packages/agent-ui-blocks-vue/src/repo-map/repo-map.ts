import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useId,
  watch,
  type PropType,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import "@danzatsu/agent-ui-core/css/repo-map/repo-map.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export interface RepoEdit {
  agent: string;
  added?: number;
  removed?: number;
}

export interface RepoFile {
  path: string;
  lines: number;
  edits?: RepoEdit[];
}

export type RepoAction = "edit" | "read";

export interface RepoAgent {
  id: string;
  name: string;
  color?: string;
  file?: string;
  action?: RepoAction;
  task?: string;
}

export interface RepoMapProps {
  files: RepoFile[];
  agents: RepoAgent[];
  title?: string;
  branch?: string;
  depth?: number;
  className?: string;
}

const PALETTE = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(95, 200, 138, 0.9)",
  "rgba(242, 138, 46, 0.9)",
  "rgba(236, 72, 153, 0.85)",
  "rgba(20, 184, 166, 0.9)",
];

const AREA_PADDING = 2;
const FOLDER_INSET = 3;
const FOLDER_HEAD = 22;
const FOLDER_FOOT = 3;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Weighted {
  weight: number;
}

function aspectOf(box: Box): number {
  if (box.w <= 0 || box.h <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(box.w / box.h, box.h / box.w);
}

/**
 * Weighted binary treemap: at every cut pick the split whose two halves are the squarest,
 * slicing the longer axis so areas stay proportional to weight.
 */
function partition<T extends Weighted>(
  items: readonly T[],
  box: Box,
  emit: (item: T, slice: Box) => void,
): void {
  if (items.length === 0 || box.w <= 0 || box.h <= 0) return;
  if (items.length === 1) {
    emit(items[0]!, box);
    return;
  }
  const total = items.reduce((sum, item) => sum + Math.max(1, item.weight), 0);
  if (total <= 0) return;
  const vertical = box.w >= box.h;
  let bestCut = 1;
  let bestScore = Number.POSITIVE_INFINITY;
  let leading = 0;
  for (let cut = 1; cut < items.length; cut += 1) {
    leading += Math.max(1, items[cut - 1]!.weight);
    const share = leading / total;
    const score = vertical
      ? Math.max(
          aspectOf({ x: 0, y: 0, w: box.w * share, h: box.h }),
          aspectOf({ x: 0, y: 0, w: box.w * (1 - share), h: box.h }),
        )
      : Math.max(
          aspectOf({ x: 0, y: 0, w: box.w, h: box.h * share }),
          aspectOf({ x: 0, y: 0, w: box.w, h: box.h * (1 - share) }),
        );
    if (score < bestScore) {
      bestScore = score;
      bestCut = cut;
    }
  }
  const ratio =
    items.slice(0, bestCut).reduce((sum, item) => sum + Math.max(1, item.weight), 0) / total;
  if (vertical) {
    const w = box.w * ratio;
    partition(items.slice(0, bestCut), { x: box.x, y: box.y, w, h: box.h }, emit);
    partition(items.slice(bestCut), { x: box.x + w, y: box.y, w: box.w - w, h: box.h }, emit);
  } else {
    const h = box.h * ratio;
    partition(items.slice(0, bestCut), { x: box.x, y: box.y, w: box.w, h }, emit);
    partition(items.slice(bestCut), { x: box.x, y: box.y + h, w: box.w, h: box.h - h }, emit);
  }
}

function groupOf(path: string, depth: number): string {
  const parts = path.split("/");
  if (parts.length <= 1) return "/";
  return parts.slice(0, Math.min(Math.max(1, depth), parts.length - 1)).join("/");
}

function baseName(path: string): string {
  const parts = path.split("/");
  return parts.at(-1) ?? path;
}

function dirName(path: string): string {
  const index = path.lastIndexOf("/");
  return index < 0 ? "" : path.slice(0, index + 1);
}

function fnv1a(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.codePointAt(index) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

const Mark = defineComponent({
  name: "RepoMark",
  props: {
    id: { type: String, required: true },
    busy: { type: Boolean, default: false },
  },
  setup(props) {
    return () => {
      const bits = fnv1a(props.id) & 0x1ff;
      return h(
        "span",
        { class: "ui-rpmc__mark", "data-busy": props.busy ? "" : undefined, "aria-hidden": "true" },
        Array.from({ length: 9 }, (_, cell) =>
          h("i", {
            key: cell,
            "data-on": (bits >> cell) & 1 ? "" : undefined,
            style: { animationDelay: `${(Math.floor(cell / 3) + (cell % 3)) * 120}ms` },
          }),
        ),
      );
    };
  },
});

interface FolderBox extends Box {
  name: string;
}

interface TileBox extends Box {
  file: RepoFile;
  index: number;
}

interface PinBox extends Box {
  agent: RepoAgent;
  path: string;
}

interface Layout {
  folders: FolderBox[];
  tiles: TileBox[];
  pins: PinBox[];
}

function layoutMap(
  files: readonly RepoFile[],
  agents: readonly RepoAgent[],
  depth: number,
  width: number,
  height: number,
): Layout {
  const folders: FolderBox[] = [];
  const tiles: TileBox[] = [];
  const pins: PinBox[] = [];
  if (width <= 0 || height <= 0) return { folders, tiles, pins };

  const groups = new Map<string, RepoFile[]>();
  for (const file of files) {
    const name = groupOf(file.path, depth);
    const bucket = groups.get(name);
    if (bucket) bucket.push(file);
    else groups.set(name, [file]);
  }
  const inner: Box = {
    x: AREA_PADDING,
    y: AREA_PADDING,
    w: Math.max(0, width - AREA_PADDING * 2),
    h: Math.max(0, height - AREA_PADDING * 2),
  };
  const groupList = [...groups.entries()].map(([name, bucket]) => ({
    name,
    bucket,
    weight: bucket.reduce((sum, file) => sum + Math.max(1, file.lines), 0),
  }));

  const boxes = new Map<string, Box>();
  partition(groupList, inner, (group, box) => {
    folders.push({ name: group.name, ...box });
    const body: Box = {
      x: box.x + FOLDER_INSET,
      y: box.y + FOLDER_HEAD,
      w: Math.max(0, box.w - FOLDER_INSET * 2),
      h: Math.max(0, box.h - FOLDER_HEAD - FOLDER_FOOT),
    };
    partition(
      group.bucket.map((file) => ({ file, weight: Math.max(1, file.lines) })),
      body,
      (entry, slice) => {
        tiles.push({ ...slice, file: entry.file, index: tiles.length });
        boxes.set(entry.file.path, slice);
      },
    );
  });

  const seats = new Map<string, number>();
  const perFile = new Map<string, number>();
  for (const agent of agents) {
    if (agent.file) perFile.set(agent.file, (perFile.get(agent.file) ?? 0) + 1);
  }
  for (const agent of agents) {
    if (!agent.file) continue;
    const slice = boxes.get(agent.file);
    if (!slice) continue;
    const seat = seats.get(agent.file) ?? 0;
    seats.set(agent.file, seat + 1);
    const count = perFile.get(agent.file) ?? 1;
    const big = slice.w >= 30 && slice.h >= 28;
    const spread = count > 1 ? Math.max(6, Math.min(22, (slice.w - 34) / (count - 1))) : 0;
    const x = big ? slice.x + 6 + seat * spread : slice.x + slice.w / 2 - 11 + seat * spread;
    const y = big ? slice.y + slice.h - 28 : slice.y + slice.h / 2 - 11;
    pins.push({
      x: Math.max(2, Math.min(x, width - 24)),
      y: Math.max(2, Math.min(y, height - 24)),
      w: 22,
      h: 22,
      agent,
      path: agent.file,
    });
  }

  return { folders, tiles, pins };
}

export const RepoMap = defineComponent({
  name: "RepoMap",
  inheritAttrs: false,
  props: {
    files: { type: Array as PropType<RepoFile[]>, required: true },
    agents: { type: Array as PropType<RepoAgent[]>, required: true },
    title: { type: String, default: "Repository" },
    branch: { type: String, default: undefined },
    depth: { type: Number, default: 2 },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const titleId = useId();
    const areaRef = shallowRef<HTMLElement | null>(null);
    const tipRef = shallowRef<HTMLElement | null>(null);
    const tileNodes: Array<HTMLElement | null> = [];
    const seen = new Map<string, string>();
    const size = shallowRef({ width: 0, height: 0 });
    const selected = shallowRef<string | null>(null);
    const tip = shallowRef<string | null>(null);
    const active = shallowRef(0);
    const notice = shallowRef("");
    let observer: ResizeObserver | undefined;

    onBeforeUnmount(() => observer?.disconnect());

    const list = computed(() => {
      const unique = new Map<string, RepoFile>();
      for (const file of props.files) if (!unique.has(file.path)) unique.set(file.path, file);
      return [...unique.values()];
    });

    const byPath = computed(() => new Map(list.value.map((file) => [file.path, file])));
    const layout = computed(() =>
      layoutMap(
        list.value,
        props.agents,
        Math.max(1, props.depth),
        size.value.width,
        size.value.height,
      ),
    );
    // The stored index can outlive a shrinking map; clamp while rendering instead of in an effect.
    const activeTile = computed(() =>
      Math.min(active.value, Math.max(0, layout.value.tiles.length - 1)),
    );

    const measure = () => {
      const area = areaRef.value;
      if (!area) return;
      const rect = area.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      if (size.value.width !== width || size.value.height !== height) {
        size.value = { width, height };
      }
    };

    onMounted(() => {
      measure();
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(measure);
        if (areaRef.value) observer.observe(areaRef.value);
      }
    });

    watch(
      () => props.agents,
      (agents) => {
        for (const agent of agents) {
          const key = `${agent.file ?? ""}:${agent.action ?? "edit"}`;
          if (seen.get(agent.id) === key) continue;
          const known = seen.has(agent.id);
          seen.set(agent.id, key);
          if (known && agent.file) {
            const verb = (agent.action ?? "edit") === "edit" ? "editing" : "reading";
            notice.value = `${agent.name} is ${verb} ${agent.file}`;
          }
        }
      },
    );

    const colorOf = (agent: RepoAgent, index: number): string | undefined =>
      agent.color ??
      (props.agents.length > 1 ? PALETTE[index % PALETTE.length] : "var(--ui-rpmc-blue)");

    const agentsIn = (path: string) => props.agents.filter((agent) => agent.file === path);
    const editingIn = (path: string) =>
      agentsIn(path).filter((agent) => (agent.action ?? "edit") === "edit");
    const readingIn = (path: string) => agentsIn(path).filter((agent) => agent.action === "read");
    const conflicts = computed(
      () => list.value.filter((file) => editingIn(file.path).length > 1).length,
    );
    const touched = (agent: RepoAgent) =>
      list.value.filter(
        (file) =>
          file.path === agent.file || (file.edits ?? []).some((edit) => edit.agent === agent.id),
      ).length;
    const changed = computed(
      () =>
        list.value.filter((file) => (file.edits?.length ?? 0) > 0 || agentsIn(file.path).length > 0)
          .length,
    );

    const describe = (file: RepoFile): string => {
      const editing = editingIn(file.path);
      const reading = readingIn(file.path);
      const edits = file.edits ?? [];
      const names = [
        ...new Set([
          ...edits.map((edit) => edit.agent),
          ...agentsIn(file.path).map((agent) => agent.id),
        ]),
      ]
        .map((id) => props.agents.find((agent) => agent.id === id)?.name ?? id)
        .join(", ");
      const added = edits.reduce((sum, edit) => sum + (edit.added ?? 0), 0);
      const removed = edits.reduce((sum, edit) => sum + (edit.removed ?? 0), 0);
      return (
        `${file.path}, ${file.lines} lines` +
        (editing.length > 1 ? ", conflict" : "") +
        (editing.length ? `, ${editing.map((agent) => agent.name).join(" and ")} editing` : "") +
        (reading.length ? `, ${reading.map((agent) => agent.name).join(" and ")} reading` : "") +
        (edits.length ? `, changed by ${names}, +${added} −${removed}` : "")
      );
    };

    const stateOf = (file: RepoFile): string => {
      const editing = editingIn(file.path).length;
      if (editing > 1) return "conflict";
      if (editing === 1) return "editing";
      if ((file.edits?.length ?? 0) > 0) return "changed";
      return "idle";
    };

    const tintOf = (file: RepoFile): string | undefined => {
      const editing = editingIn(file.path);
      const editingAgent = editing[0] ?? readingIn(file.path)[0];
      if (editingAgent) {
        const index = props.agents.findIndex((agent) => agent.id === editingAgent.id);
        return colorOf(editingAgent, index);
      }
      const last = (file.edits ?? []).at(-1);
      if (!last) return undefined;
      const owner = props.agents.find((agent) => agent.id === last.agent);
      const index = owner ? props.agents.findIndex((agent) => agent.id === owner.id) : -1;
      return PALETTE[index >= 0 ? index % PALETTE.length : 0];
    };

    const isDim = (file: RepoFile): boolean => {
      if (selected.value === null) return false;
      if (agentsIn(file.path).some((agent) => agent.id === selected.value)) return false;
      return !(file.edits ?? []).some((edit) => edit.agent === selected.value);
    };

    const focusTile = (index: number) => {
      const next = Math.max(0, Math.min(index, layout.value.tiles.length - 1));
      active.value = next;
      tileNodes[next]?.focus();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (layout.value.tiles.length === 0) return;
      const current = tileNodes.findIndex((node) => node === document.activeElement);
      const from = current < 0 ? activeTile.value : current;
      switch (event.key) {
        case "ArrowRight":
        case "ArrowDown":
          event.preventDefault();
          focusTile((from + 1) % layout.value.tiles.length);
          break;
        case "ArrowLeft":
        case "ArrowUp":
          event.preventDefault();
          focusTile((from - 1 + layout.value.tiles.length) % layout.value.tiles.length);
          break;
        case "Home":
          event.preventDefault();
          focusTile(0);
          break;
        case "End":
          event.preventDefault();
          focusTile(layout.value.tiles.length - 1);
          break;
        case "Escape":
          if (tip.value !== null) {
            event.preventDefault();
            tip.value = null;
          } else if (selected.value !== null) {
            event.preventDefault();
            selected.value = null;
          }
          break;
        default:
          break;
      }
    };

    const tipFile = computed(() =>
      tip.value === null ? null : (byPath.value.get(tip.value) ?? null),
    );
    const tipTile = computed(() =>
      tipFile.value
        ? layout.value.tiles.find((tile) => tile.file.path === tipFile.value!.path)
        : undefined,
    );

    const placeTip = () => {
      const el = tipRef.value;
      const tile = tipTile.value;
      if (!el || !tile) return;
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      const left = Math.max(
        4,
        Math.min(tile.x + tile.w / 2 - width / 2, size.value.width - width - 4),
      );
      const above = tile.y - height - 8;
      const below = tile.y + tile.h + 8;
      const top =
        above >= -40
          ? above
          : below + height <= size.value.height + 40
            ? below
            : Math.max(4, tile.y + 8);
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
    };
    watch([tipTile, size], placeTip, { flush: "post" });

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-rpmc", props.className, attrClass as string | undefined);
      return h(
        "section",
        {
          ...rest,
          class: classValue,
          "data-focus": tip.value !== null ? "" : undefined,
          "aria-labelledby": titleId,
          onKeydown: onKeyDown,
        },
        [
          h("header", { class: "ui-rpmc__bar" }, [
            h("span", { class: "ui-rpmc__icon", "aria-hidden": "true" }, [
              h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
                h("path", {
                  d: "M8 7H16.75C18.8567 7 19.91 7 20.6667 7.50559C20.9943 7.72447 21.2755 8.00572 21.4944 8.33329C22 9.08996 22 10.1433 22 12.25C22 15.7612 22 17.5167 21.1573 18.7779C20.7926 19.3238 20.3238 19.7926 19.7779 20.1573C18.5167 21 16.7612 21 13.25 21H12C7.28595 21 4.92893 21 3.46447 19.5355C2 18.0711 2 15.714 2 11V7.94427C2 6.12802 2 5.2199 2.38032 4.53848C2.65142 4.05275 3.05275 3.65142 3.53848 3.38032C4.2199 3 5.12802 3 6.94427 3C8.10789 3 8.6897 3 9.19897 3.19054C10.3617 3.62509 10.8417 4.68134 11.3664 5.73074L12 7",
                  stroke: "currentColor",
                  "stroke-width": "1.8",
                  "stroke-linecap": "round",
                }),
              ]),
            ]),
            h("span", { class: "ui-rpmc__title", id: titleId, dir: "auto", title: props.title }, [
              props.title || "Repository",
            ]),
            props.branch
              ? h("span", { class: "ui-rpmc__branch", title: props.branch }, [
                  h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
                    h("path", {
                      d: "M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5",
                      stroke: "currentColor",
                      "stroke-width": "1.8",
                      "stroke-linecap": "round",
                      "stroke-linejoin": "round",
                    }),
                    h("path", {
                      d: "M5 7L5 17",
                      stroke: "currentColor",
                      "stroke-width": "1.8",
                      "stroke-linecap": "round",
                      "stroke-linejoin": "round",
                    }),
                    h("path", {
                      d: "M7 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0",
                      stroke: "currentColor",
                      "stroke-width": "1.8",
                      "stroke-linecap": "round",
                      "stroke-linejoin": "round",
                    }),
                    h("path", {
                      d: "M21 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0",
                      stroke: "currentColor",
                      "stroke-width": "1.8",
                      "stroke-linecap": "round",
                      "stroke-linejoin": "round",
                    }),
                    h("path", {
                      d: "M7 19a2 2 0 1 1-4 0a2 2 0 1 1 4 0",
                      stroke: "currentColor",
                      "stroke-width": "1.8",
                      "stroke-linecap": "round",
                      "stroke-linejoin": "round",
                    }),
                  ]),
                  h("span", { dir: "auto" }, props.branch),
                ])
              : null,
            h("span", { class: "ui-rpmc__sum" }, [
              conflicts.value > 0
                ? h("span", { class: "ui-rpmc__sum-warn" }, [
                    conflicts.value === 1 ? "1 conflict" : `${conflicts.value} conflicts`,
                  ])
                : null,
              h("span", null, [
                h("b", null, changed.value),
                ` of ${list.value.length} ${list.value.length === 1 ? "file" : "files"} changed`,
              ]),
            ]),
            props.agents.length > 0
              ? h(
                  "span",
                  { class: "ui-rpmc__agents", role: "group", "aria-label": "Agents" },
                  props.agents.map((agent, index) => {
                    const color = colorOf(agent, index);
                    const pressed = selected.value === agent.id;
                    const counting = touched(agent);
                    const editing = (agent.action ?? "edit") === "edit";
                    return h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        key: agent.id,
                        className: "ui-rpmc__agent",
                        "aria-pressed": pressed,
                        "data-dim": selected.value !== null && !pressed ? "" : undefined,
                        title: [agent.name, agent.task].filter(Boolean).join(" – "),
                        style: color ? { "--ui-rpmc-c": color } : undefined,
                        onClick: () => {
                          selected.value = pressed ? null : agent.id;
                        },
                      },
                      () => [
                        h(Mark, { id: agent.id, busy: Boolean(agent.file) && editing }),
                        h("span", { class: "ui-rpmc__agent-name", dir: "auto" }, agent.name),
                        h("span", { class: "ui-rpmc__agent-n" }, counting),
                      ],
                    );
                  }),
                )
              : null,
          ]),
          h(
            "div",
            {
              class: "ui-rpmc__area",
              role: "group",
              "aria-labelledby": titleId,
              ref: areaRef,
              onMouseleave: () => {
                tip.value = null;
              },
            },
            [
              list.value.length === 0
                ? h("p", { class: "ui-rpmc__empty" }, "No files yet")
                : [
                    layout.value.folders.length >= 2
                      ? layout.value.folders.map((folder) =>
                          h(
                            "div",
                            {
                              key: folder.name,
                              class: "ui-rpmc__folder",
                              "aria-hidden": "true",
                              "data-dim":
                                selected.value !== null &&
                                !list.value.some(
                                  (file) =>
                                    groupOf(file.path, props.depth) === folder.name && !isDim(file),
                                )
                                  ? ""
                                  : undefined,
                              style: {
                                "--x": `${folder.x}px`,
                                "--y": `${folder.y}px`,
                                "--w": `${folder.w}px`,
                                "--h": `${folder.h}px`,
                              },
                            },
                            [
                              folder.w >= 72 && folder.h >= 56
                                ? h(
                                    "span",
                                    {
                                      class: "ui-rpmc__folder-name",
                                      dir: "auto",
                                      title: folder.name,
                                    },
                                    folder.name,
                                  )
                                : null,
                            ],
                          ),
                        )
                      : null,
                    layout.value.tiles.map((tile) => {
                      const state = stateOf(tile.file);
                      const tint = tintOf(tile.file);
                      const here = agentsIn(tile.file.path).length;
                      const editing = editingIn(tile.file.path).length;
                      const reading = readingIn(tile.file.path).length > 0 && editing === 0;
                      const dim = isDim(tile.file);
                      const showName = tile.w >= 56 && tile.h >= (here > 0 ? 50 : 28);
                      const showLines = showName && tile.h >= (here > 0 ? 66 : 44);
                      const edits = tile.file.edits ?? [];
                      const added = edits.reduce((sum, edit) => sum + (edit.added ?? 0), 0);
                      const removed = edits.reduce((sum, edit) => sum + (edit.removed ?? 0), 0);
                      return h(
                        "div",
                        {
                          key: tile.file.path,
                          role: "img",
                          tabindex: tile.index === activeTile.value ? 0 : -1,
                          ref: (node: unknown) => {
                            tileNodes[tile.index] = node as HTMLElement | null;
                          },
                          class: "ui-rpmc__tile",
                          "data-state": state,
                          "data-read": reading ? "" : undefined,
                          "data-dim": dim ? "" : undefined,
                          "aria-label": describe(tile.file),
                          style: {
                            "--x": `${tile.x}px`,
                            "--y": `${tile.y}px`,
                            "--w": `${tile.w}px`,
                            "--h": `${tile.h}px`,
                            ...(tint ? { "--ui-rpmc-c": tint } : {}),
                          },
                          onMouseenter: () => {
                            tip.value = tile.file.path;
                          },
                          onFocusin: () => {
                            active.value = tile.index;
                            tip.value = tile.file.path;
                          },
                          onFocusout: () => {
                            if (tip.value === tile.file.path) tip.value = null;
                          },
                        },
                        [
                          tint && state !== "idle"
                            ? h("span", { class: "ui-rpmc__fill", "aria-hidden": "true" })
                            : null,
                          state === "editing"
                            ? h("span", { class: "ui-rpmc__sheen", "aria-hidden": "true" })
                            : null,
                          h("span", { class: "ui-rpmc__label", "aria-hidden": "true" }, [
                            h(
                              "span",
                              {
                                class: "ui-rpmc__name",
                                "data-show": showName ? "" : undefined,
                                dir: "auto",
                              },
                              baseName(tile.file.path),
                            ),
                            h(
                              "span",
                              { class: "ui-rpmc__lines", "data-show": showLines ? "" : undefined },
                              [
                                state === "conflict"
                                  ? "Conflict"
                                  : edits.length > 0
                                    ? [
                                        h("span", { class: "ui-rpmc__add" }, [
                                          `+${formatCount(added)}`,
                                        ]),
                                        h("span", { class: "ui-rpmc__del" }, [
                                          `−${formatCount(removed)}`,
                                        ]),
                                      ]
                                    : `${formatCount(tile.file.lines)} lines`,
                              ],
                            ),
                          ]),
                        ],
                      );
                    }),
                    layout.value.pins.map((pin) => {
                      const color = colorOf(
                        pin.agent,
                        props.agents.findIndex((agent) => agent.id === pin.agent.id),
                      );
                      const editing = (pin.agent.action ?? "edit") === "edit";
                      const dim =
                        selected.value !== null &&
                        pin.agent.id !== selected.value &&
                        !isDim(byPath.value.get(pin.path) ?? { path: pin.path, lines: 0 });
                      return h(
                        "span",
                        {
                          key: `${pin.path}-${pin.agent.id}`,
                          class: "ui-rpmc__pin",
                          "data-action": pin.agent.action ?? "edit",
                          "data-dim": dim ? "" : undefined,
                          title: `${pin.agent.name} – ${editing ? "editing" : "reading"} ${pin.path}`,
                          "aria-hidden": "true",
                          style: {
                            ...(color ? { "--ui-rpmc-c": color } : {}),
                            transform: `translate(${pin.x}px, ${pin.y}px)`,
                          },
                        },
                        [h(Mark, { id: pin.agent.id, busy: editing })],
                      );
                    }),
                    tipFile.value && tipTile.value
                      ? h("div", { ref: tipRef, class: "ui-rpmc__tip", role: "tooltip" }, [
                          h("span", { class: "ui-rpmc__tip-path", dir: "auto" }, [
                            dirName(tipFile.value.path)
                              ? h("span", { class: "ui-rpmc__tip-dir" }, [
                                  dirName(tipFile.value.path),
                                ])
                              : null,
                            h("b", null, baseName(tipFile.value.path)),
                          ]),
                          h("span", { class: "ui-rpmc__tip-meta" }, [
                            `${formatCount(tipFile.value.lines)} lines`,
                          ]),
                          agentsIn(tipFile.value.path).map((agent) => {
                            const color = colorOf(
                              agent,
                              props.agents.findIndex((entry) => entry.id === agent.id),
                            );
                            return h(
                              "span",
                              {
                                class: "ui-rpmc__tip-row",
                                key: agent.id,
                                style: color ? { "--ui-rpmc-c": color } : undefined,
                              },
                              [
                                h(Mark, {
                                  id: agent.id,
                                  busy: (agent.action ?? "edit") === "edit",
                                }),
                                h("bdi", { class: "ui-rpmc__tip-who" }, agent.name),
                                h("span", { class: "ui-rpmc__tip-what" }, [
                                  (agent.action ?? "edit") === "edit"
                                    ? editingIn(tipFile.value!.path).length > 1
                                      ? "Conflict"
                                      : "Editing"
                                    : "Reading",
                                ]),
                              ],
                            );
                          }),
                          [...new Set((tipFile.value.edits ?? []).map((edit) => edit.agent))].map(
                            (agentId) => {
                              const edits = (tipFile.value!.edits ?? []).filter(
                                (edit) => edit.agent === agentId,
                              );
                              const added = edits.reduce((sum, edit) => sum + (edit.added ?? 0), 0);
                              const removed = edits.reduce(
                                (sum, edit) => sum + (edit.removed ?? 0),
                                0,
                              );
                              const owner = props.agents.find((entry) => entry.id === agentId);
                              const color = owner
                                ? colorOf(
                                    owner,
                                    props.agents.findIndex((entry) => entry.id === agentId),
                                  )
                                : undefined;
                              return h(
                                "span",
                                {
                                  class: "ui-rpmc__tip-row",
                                  key: `ed-${agentId}`,
                                  style: color ? { "--ui-rpmc-c": color } : undefined,
                                },
                                [
                                  h(Mark, { id: agentId }),
                                  h("bdi", { class: "ui-rpmc__tip-who" }, [
                                    props.agents.find((entry) => entry.id === agentId)?.name ??
                                      agentId,
                                  ]),
                                  h("span", { class: "ui-rpmc__tip-what" }, [
                                    h("span", { class: "ui-rpmc__add" }, [
                                      `+${formatCount(added)}`,
                                    ]),
                                    h("span", { class: "ui-rpmc__del" }, [
                                      `−${formatCount(removed)}`,
                                    ]),
                                  ]),
                                ],
                              );
                            },
                          ),
                          editingIn(tipFile.value!.path).length > 1
                            ? h("span", { class: "ui-rpmc__tip-warn" }, [
                                "Two agents are editing this file at once",
                              ])
                            : null,
                        ])
                      : null,
                  ],
            ],
          ),
          h("div", { class: "ui-rpmc__sr", "aria-live": "polite" }, notice.value),
        ],
      );
    };
  },
});
