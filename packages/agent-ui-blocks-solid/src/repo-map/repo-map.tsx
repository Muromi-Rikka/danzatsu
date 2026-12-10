import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
} from "solid-js";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/repo-map/repo-map.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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

function Mark(props: { id: string; busy?: boolean }) {
  const bits = () => fnv1a(props.id) & 0x1ff;
  return (
    <span class="ui-rpmc__mark" data-busy={props.busy ? "" : undefined} aria-hidden="true">
      <For each={Array.from({ length: 9 }, (_, cell) => cell)}>
        {(cell) => (
          <i
            data-on={(bits() >> cell) & 1 ? "" : undefined}
            style={{ "animation-delay": `${(Math.floor(cell / 3) + (cell % 3)) * 120}ms` }}
          />
        )}
      </For>
    </span>
  );
}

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

type TipFile = RepoFile | null;

export function RepoMap(props: RepoMapProps) {
  const titleId = createUniqueId();
  let areaRef: HTMLDivElement | undefined;
  const tileRefs: (HTMLDivElement | undefined)[] = [];
  let tipRef: HTMLDivElement | undefined;
  const seen = new Map<string, string>();
  const [size, setSize] = createSignal({ width: 0, height: 0 });
  const [selected, setSelected] = createSignal<string | null>(null);
  const [tip, setTip] = createSignal<string | null>(null);
  const [active, setActive] = createSignal(0);
  const [notice, setNotice] = createSignal("");

  const list = createMemo(() => {
    const unique = new Map<string, RepoFile>();
    for (const file of props.files) if (!unique.has(file.path)) unique.set(file.path, file);
    return [...unique.values()];
  });

  const byPath = createMemo(() => new Map(list().map((file) => [file.path, file])));
  const depthValue = () => (props.depth === undefined ? 2 : props.depth);
  const layout = createMemo(() =>
    layoutMap(list(), props.agents, Math.max(1, depthValue()), size().width, size().height),
  );
  // The stored index can outlive a shrinking map; clamp while rendering instead of in an effect.
  const activeTile = () => Math.min(active(), Math.max(0, layout().tiles.length - 1));

  onSettled(() => {
    const area = areaRef;
    if (!area) return undefined;
    const measure = () => {
      const rect = area.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      setSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  });

  createEffect(
    () => props.agents,
    (agents) => {
      for (const agent of agents) {
        const key = `${agent.file ?? ""}:${agent.action ?? "edit"}`;
        if (seen.get(agent.id) === key) continue;
        const known = seen.has(agent.id);
        seen.set(agent.id, key);
        if (known && agent.file) {
          const verb = (agent.action ?? "edit") === "edit" ? "editing" : "reading";
          setNotice(() => `${agent.name} is ${verb} ${agent.file}`);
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
  const conflicts = () => list().filter((file) => editingIn(file.path).length > 1).length;
  const touched = (agent: RepoAgent) =>
    list().filter(
      (file) =>
        file.path === agent.file || (file.edits ?? []).some((edit) => edit.agent === agent.id),
    ).length;
  const changed = () =>
    list().filter((file) => (file.edits?.length ?? 0) > 0 || agentsIn(file.path).length > 0).length;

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
    const current = selected();
    if (current === null) return false;
    if (agentsIn(file.path).some((agent) => agent.id === current)) return false;
    return !(file.edits ?? []).some((edit) => edit.agent === current);
  };

  const focusTile = (index: number) => {
    const next = Math.max(0, Math.min(index, layout().tiles.length - 1));
    setActive(() => next);
    tileRefs[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent & { currentTarget: HTMLElement }) => {
    if (layout().tiles.length === 0) return;
    const current = tileRefs.findIndex((node) => node === document.activeElement);
    const from = current < 0 ? activeTile() : current;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        focusTile((from + 1) % layout().tiles.length);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        focusTile((from - 1 + layout().tiles.length) % layout().tiles.length);
        break;
      case "Home":
        event.preventDefault();
        focusTile(0);
        break;
      case "End":
        event.preventDefault();
        focusTile(layout().tiles.length - 1);
        break;
      case "Escape":
        if (tip() !== null) {
          event.preventDefault();
          setTip(() => null);
        } else if (selected() !== null) {
          event.preventDefault();
          setSelected(() => null);
        }
        break;
      default:
        break;
    }
  };

  const tipFile = (): TipFile => {
    const name = tip();
    return name === null ? null : (byPath().get(name) ?? null);
  };
  const tipTile = () => {
    const file = tipFile();
    return file ? layout().tiles.find((tile) => tile.file.path === file.path) : undefined;
  };

  createEffect(
    () => [tipTile(), size()] as const,
    ([tile, dims]) => {
      const el = tipRef;
      if (!el || !tile) return;
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      const left = Math.max(4, Math.min(tile.x + tile.w / 2 - width / 2, dims.width - width - 4));
      const above = tile.y - height - 8;
      const below = tile.y + tile.h + 8;
      const top =
        above >= -40 ? above : below + height <= dims.height + 40 ? below : Math.max(4, tile.y + 8);
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
    },
  );

  return (
    <section
      class={cn("ui-rpmc", props.className)}
      data-focus={tip() !== null ? "" : undefined}
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
    >
      <header class="ui-rpmc__bar">
        <span class="ui-rpmc__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M8 7H16.75C18.8567 7 19.91 7 20.6667 7.50559C20.9943 7.72447 21.2755 8.00572 21.4944 8.33329C22 9.08996 22 10.1433 22 12.25C22 15.7612 22 17.5167 21.1573 18.7779C20.7926 19.3238 20.3238 19.7926 19.7779 20.1573C18.5167 21 16.7612 21 13.25 21H12C7.28595 21 4.92893 21 3.46447 19.5355C2 18.0711 2 15.714 2 11V7.94427C2 6.12802 2 5.2199 2.38032 4.53848C2.65142 4.05275 3.05275 3.65142 3.53848 3.38032C4.2199 3 5.12802 3 6.94427 3C8.10789 3 8.6897 3 9.19897 3.19054C10.3617 3.62509 10.8417 4.68134 11.3664 5.73074L12 7"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
            />
          </svg>
        </span>
        <span
          class="ui-rpmc__title"
          id={titleId}
          dir="auto"
          title={props.title === undefined ? "Repository" : props.title}
        >
          {props.title || "Repository"}
        </span>
        <Show when={props.branch}>
          <span class="ui-rpmc__branch" title={props.branch}>
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d="M5 7L5 17"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d="M7 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d="M21 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d="M7 19a2 2 0 1 1-4 0a2 2 0 1 1 4 0"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <span dir="auto">{props.branch}</span>
          </span>
        </Show>
        <span class="ui-rpmc__sum">
          {conflicts() > 0 ? (
            <span class="ui-rpmc__sum-warn">
              {conflicts() === 1 ? "1 conflict" : `${conflicts()} conflicts`}
            </span>
          ) : null}
          <span>
            <b>{changed()}</b>
            {` of ${list().length} ${list().length === 1 ? "file" : "files"} changed`}
          </span>
        </span>
        {props.agents.length > 0 ? (
          <span class="ui-rpmc__agents" role="group" aria-label="Agents">
            <For each={props.agents} keyed={(agent) => agent.id}>
              {(agent, index) => {
                const color = () => colorOf(agent(), index());
                const pressed = () => selected() === agent().id;
                const counting = () => touched(agent());
                const editing = (): boolean => (agent().action ?? "edit") === "edit";
                return (
                  <Button
                    unstyled
                    type="button"
                    class="ui-rpmc__agent"
                    aria-pressed={pressed() ? "true" : "false"}
                    data-dim={selected() !== null && !pressed() ? "" : undefined}
                    title={[agent().name, agent().task].filter(Boolean).join(" – ")}
                    style={color() ? withVars({ "--ui-rpmc-c": color()! }) : undefined}
                    onClick={() => setSelected(pressed() ? null : agent().id)}
                  >
                    <Mark id={agent().id} busy={Boolean(agent().file) && editing()} />
                    <span class="ui-rpmc__agent-name" dir="auto">
                      {agent().name}
                    </span>
                    <span class="ui-rpmc__agent-n">{counting()}</span>
                  </Button>
                );
              }}
            </For>
          </span>
        ) : null}
      </header>
      <div
        class="ui-rpmc__area"
        role="group"
        aria-labelledby={titleId}
        ref={(node) => {
          areaRef = node;
        }}
        onMouseLeave={() => setTip(() => null)}
      >
        <Show when={list().length > 0} fallback={<p class="ui-rpmc__empty">No files yet</p>}>
          <Show when={layout().folders.length >= 2}>
            <For each={layout().folders} keyed={(folder) => folder.name}>
              {(folder) => {
                const dim = () =>
                  selected() !== null &&
                  !list().some(
                    (file) => groupOf(file.path, depthValue()) === folder().name && !isDim(file),
                  );
                return (
                  <div
                    class="ui-rpmc__folder"
                    aria-hidden="true"
                    data-dim={dim() ? "" : undefined}
                    style={withVars({
                      "--x": `${folder().x}px`,
                      "--y": `${folder().y}px`,
                      "--w": `${folder().w}px`,
                      "--h": `${folder().h}px`,
                    })}
                  >
                    {folder().w >= 72 && folder().h >= 56 ? (
                      <span class="ui-rpmc__folder-name" dir="auto" title={folder().name}>
                        {folder().name}
                      </span>
                    ) : null}
                  </div>
                );
              }}
            </For>
          </Show>
          <For each={layout().tiles} keyed={(tile) => tile.file.path}>
            {(tile) => {
              const metrics = createMemo(() => {
                const editing = editingIn(tile().file.path).length;
                const here = agentsIn(tile().file.path).length;
                const edits = tile().file.edits ?? [];
                return {
                  state: stateOf(tile().file),
                  tint: tintOf(tile().file),
                  dim: isDim(tile().file),
                  showName: tile().w >= 56 && tile().h >= (here > 0 ? 50 : 28),
                  showLines:
                    tile().w >= 56 &&
                    tile().h >= (here > 0 ? 50 : 28) &&
                    tile().h >= (here > 0 ? 66 : 44),
                  reading: readingIn(tile().file.path).length > 0 && editing === 0,
                  added: edits.reduce((sum, edit) => sum + (edit.added ?? 0), 0),
                  removed: edits.reduce((sum, edit) => sum + (edit.removed ?? 0), 0),
                  edits: edits.length,
                };
              });
              onSettled(() => () => {
                tileRefs[tile().index] = undefined;
              });
              return (
                <div
                  role="img"
                  tabindex={tile().index === activeTile() ? 0 : -1}
                  ref={(node) => {
                    tileRefs[tile().index] = node;
                  }}
                  class="ui-rpmc__tile"
                  data-state={metrics().state}
                  data-read={metrics().reading ? "" : undefined}
                  data-dim={metrics().dim ? "" : undefined}
                  aria-label={describe(tile().file)}
                  style={withVars({
                    "--x": `${tile().x}px`,
                    "--y": `${tile().y}px`,
                    "--w": `${tile().w}px`,
                    "--h": `${tile().h}px`,
                    ...(metrics().tint ? { "--ui-rpmc-c": metrics().tint! } : {}),
                  })}
                  onMouseEnter={() => setTip(() => tile().file.path)}
                  onFocusIn={() => {
                    setActive(() => tile().index);
                    setTip(() => tile().file.path);
                  }}
                  onFocusOut={() =>
                    setTip((current) => (current === tile().file.path ? null : current))
                  }
                >
                  {metrics().tint && metrics().state !== "idle" ? (
                    <span class="ui-rpmc__fill" aria-hidden="true"></span>
                  ) : null}
                  {metrics().state === "editing" ? (
                    <span class="ui-rpmc__sheen" aria-hidden="true"></span>
                  ) : null}
                  <span class="ui-rpmc__label" aria-hidden="true">
                    <span
                      class="ui-rpmc__name"
                      data-show={metrics().showName ? "" : undefined}
                      dir="auto"
                    >
                      {baseName(tile().file.path)}
                    </span>
                    <span class="ui-rpmc__lines" data-show={metrics().showLines ? "" : undefined}>
                      {metrics().state === "conflict" ? (
                        "Conflict"
                      ) : metrics().edits > 0 ? (
                        <>
                          <span class="ui-rpmc__add">+{formatCount(metrics().added)}</span>
                          <span class="ui-rpmc__del">−{formatCount(metrics().removed)}</span>
                        </>
                      ) : (
                        `${formatCount(tile().file.lines)} lines`
                      )}
                    </span>
                  </span>
                </div>
              );
            }}
          </For>
          <For each={layout().pins} keyed={(pin) => pin.path + ":" + pin.agent.id}>
            {(pin) => {
              const color = () =>
                colorOf(
                  pin().agent,
                  props.agents.findIndex((agent) => agent.id === pin().agent.id),
                );
              const editing = (): boolean => (pin().agent.action ?? "edit") === "edit";
              const dim = () =>
                selected() !== null &&
                pin().agent.id !== selected() &&
                !isDim(byPath().get(pin().path) ?? { path: pin().path, lines: 0 });
              return (
                <span
                  class="ui-rpmc__pin"
                  data-action={pin().agent.action ?? "edit"}
                  data-dim={dim() ? "" : undefined}
                  title={`${pin().agent.name} – ${editing() ? "editing" : "reading"} ${pin().path}`}
                  aria-hidden="true"
                  style={withVars({
                    ...(color() ? { "--ui-rpmc-c": color()! } : {}),
                    transform: `translate(${pin().x}px, ${pin().y}px)`,
                  })}
                >
                  <Mark id={pin().agent.id} busy={editing()} />
                </span>
              );
            }}
          </For>
          <Show when={tipTile() ? tipFile() : false}>
            {(file) => (
              <div
                ref={(node) => {
                  tipRef = node;
                }}
                class="ui-rpmc__tip"
                role="tooltip"
              >
                <span class="ui-rpmc__tip-path" dir="auto">
                  {dirName(file().path) ? (
                    <span class="ui-rpmc__tip-dir">{dirName(file().path)}</span>
                  ) : null}
                  <b>{baseName(file().path)}</b>
                </span>
                <span class="ui-rpmc__tip-meta">{formatCount(file().lines)} lines</span>
                <For each={agentsIn(file().path)} keyed={(agent) => agent.id}>
                  {(agent) => {
                    const color = () =>
                      colorOf(
                        agent(),
                        props.agents.findIndex((entry) => entry.id === agent().id),
                      );
                    return (
                      <span
                        class="ui-rpmc__tip-row"
                        style={color() ? withVars({ "--ui-rpmc-c": color()! }) : undefined}
                      >
                        <Mark id={agent().id} busy={(agent().action ?? "edit") === "edit"} />
                        <bdi class="ui-rpmc__tip-who">{agent().name}</bdi>
                        <span class="ui-rpmc__tip-what">
                          {(agent().action ?? "edit") === "edit"
                            ? editingIn(file().path).length > 1
                              ? "Conflict"
                              : "Editing"
                            : "Reading"}
                        </span>
                      </span>
                    );
                  }}
                </For>
                <For
                  each={[...new Set((file().edits ?? []).map((edit) => edit.agent))]}
                  keyed={(agentId) => agentId}
                >
                  {(agentId) => {
                    const edits = () =>
                      (file().edits ?? []).filter((edit) => edit.agent === agentId());
                    const added = () => edits().reduce((sum, edit) => sum + (edit.added ?? 0), 0);
                    const removed = () =>
                      edits().reduce((sum, edit) => sum + (edit.removed ?? 0), 0);
                    const owner = () => props.agents.find((entry) => entry.id === agentId());
                    const color = () =>
                      owner()
                        ? colorOf(
                            owner()!,
                            props.agents.findIndex((entry) => entry.id === agentId()),
                          )
                        : undefined;
                    return (
                      <span
                        class="ui-rpmc__tip-row"
                        style={color() ? withVars({ "--ui-rpmc-c": color()! }) : undefined}
                      >
                        <Mark id={agentId()} />
                        <bdi class="ui-rpmc__tip-who">
                          {props.agents.find((entry) => entry.id === agentId())?.name ?? agentId()}
                        </bdi>
                        <span class="ui-rpmc__tip-what">
                          <span class="ui-rpmc__add">+{formatCount(added())}</span>
                          <span class="ui-rpmc__del">−{formatCount(removed())}</span>
                        </span>
                      </span>
                    );
                  }}
                </For>
                {editingIn(file().path).length > 1 ? (
                  <span class="ui-rpmc__tip-warn">Two agents are editing this file at once</span>
                ) : null}
              </div>
            )}
          </Show>
        </Show>
      </div>
      <div class="ui-rpmc__sr" aria-live="polite">
        {notice()}
      </div>
    </section>
  );
}
