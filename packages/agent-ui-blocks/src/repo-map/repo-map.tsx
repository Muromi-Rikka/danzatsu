"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import "@danzatsu/agent-ui-core/css/repo-map/repo-map.css";
import { Button } from "@danzatsu/agent-ui/button";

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

type StyleVars = CSSProperties & Record<`--${string}`, string | number>;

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

function Mark({ id, busy }: { id: string; busy?: boolean }) {
  const bits = fnv1a(id) & 0x1ff;
  return (
    <span className="ui-rpmc__mark" data-busy={busy ? "" : undefined} aria-hidden="true">
      {Array.from({ length: 9 }, (_, cell) => (
        <i
          key={cell}
          data-on={(bits >> cell) & 1 ? "" : undefined}
          style={{ animationDelay: `${(Math.floor(cell / 3) + (cell % 3)) * 120}ms` }}
        />
      ))}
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

export function RepoMap({
  files,
  agents,
  title = "Repository",
  branch,
  depth = 2,
  className,
}: RepoMapProps) {
  const titleId = useId();
  const areaRef = useRef<HTMLDivElement | null>(null);
  const tileRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const seen = useRef(new Map<string, string>());
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [selected, setSelected] = useState<string | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [notice, setNotice] = useState("");

  const list = useMemo(() => {
    const unique = new Map<string, RepoFile>();
    for (const file of files) if (!unique.has(file.path)) unique.set(file.path, file);
    return [...unique.values()];
  }, [files]);

  const byPath = useMemo(() => new Map(list.map((file) => [file.path, file])), [list]);
  const layout = useMemo(
    () => layoutMap(list, agents, Math.max(1, depth), size.width, size.height),
    [list, agents, depth, size.width, size.height],
  );
  // The stored index can outlive a shrinking map; clamp while rendering instead of in an effect.
  const activeTile = Math.min(active, Math.max(0, layout.tiles.length - 1));

  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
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
  }, []);

  useEffect(() => {
    for (const agent of agents) {
      const key = `${agent.file ?? ""}:${agent.action ?? "edit"}`;
      if (seen.current.get(agent.id) === key) continue;
      const known = seen.current.has(agent.id);
      seen.current.set(agent.id, key);
      if (known && agent.file) {
        const verb = (agent.action ?? "edit") === "edit" ? "editing" : "reading";
        setNotice(`${agent.name} is ${verb} ${agent.file}`);
      }
    }
  }, [agents]);

  const colorOf = (agent: RepoAgent, index: number): string | undefined =>
    agent.color ?? (agents.length > 1 ? PALETTE[index % PALETTE.length] : "var(--ui-rpmc-blue)");

  const agentsIn = (path: string) => agents.filter((agent) => agent.file === path);
  const editingIn = (path: string) =>
    agentsIn(path).filter((agent) => (agent.action ?? "edit") === "edit");
  const readingIn = (path: string) => agentsIn(path).filter((agent) => agent.action === "read");
  const conflicts = list.filter((file) => editingIn(file.path).length > 1).length;
  const touched = (agent: RepoAgent) =>
    list.filter(
      (file) =>
        file.path === agent.file || (file.edits ?? []).some((edit) => edit.agent === agent.id),
    ).length;
  const changed = list.filter(
    (file) => (file.edits?.length ?? 0) > 0 || agentsIn(file.path).length > 0,
  ).length;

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
      .map((id) => agents.find((agent) => agent.id === id)?.name ?? id)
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
      const index = agents.findIndex((agent) => agent.id === editingAgent.id);
      return colorOf(editingAgent, index);
    }
    const last = (file.edits ?? []).at(-1);
    if (!last) return undefined;
    const owner = agents.find((agent) => agent.id === last.agent);
    const index = owner ? agents.findIndex((agent) => agent.id === owner.id) : -1;
    return PALETTE[index >= 0 ? index % PALETTE.length : 0];
  };

  const isDim = (file: RepoFile): boolean => {
    if (selected === null) return false;
    if (agentsIn(file.path).some((agent) => agent.id === selected)) return false;
    return !(file.edits ?? []).some((edit) => edit.agent === selected);
  };

  const focusTile = (index: number) => {
    const next = Math.max(0, Math.min(index, layout.tiles.length - 1));
    setActive(next);
    tileRefs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (layout.tiles.length === 0) return;
    const current = tileRefs.current.findIndex((node) => node === document.activeElement);
    const from = current < 0 ? activeTile : current;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        focusTile((from + 1) % layout.tiles.length);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        focusTile((from - 1 + layout.tiles.length) % layout.tiles.length);
        break;
      case "Home":
        event.preventDefault();
        focusTile(0);
        break;
      case "End":
        event.preventDefault();
        focusTile(layout.tiles.length - 1);
        break;
      case "Escape":
        if (tip !== null) {
          event.preventDefault();
          setTip(null);
        } else if (selected !== null) {
          event.preventDefault();
          setSelected(null);
        }
        break;
      default:
        break;
    }
  };

  const tipFile = tip === null ? null : (byPath.get(tip) ?? null);
  const tipTile = tipFile
    ? layout.tiles.find((tile) => tile.file.path === tipFile.path)
    : undefined;

  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el || !tipTile) return;
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const left = Math.max(
      4,
      Math.min(tipTile.x + tipTile.w / 2 - width / 2, size.width - width - 4),
    );
    const above = tipTile.y - height - 8;
    const below = tipTile.y + tipTile.h + 8;
    const top =
      above >= -40
        ? above
        : below + height <= size.height + 40
          ? below
          : Math.max(4, tipTile.y + 8);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [tipTile, size.width, size.height]);

  return (
    <section
      className={cn("ui-rpmc", className)}
      data-focus={tip !== null ? "" : undefined}
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
    >
      <header className="ui-rpmc__bar">
        <span className="ui-rpmc__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M8 7H16.75C18.8567 7 19.91 7 20.6667 7.50559C20.9943 7.72447 21.2755 8.00572 21.4944 8.33329C22 9.08996 22 10.1433 22 12.25C22 15.7612 22 17.5167 21.1573 18.7779C20.7926 19.3238 20.3238 19.7926 19.7779 20.1573C18.5167 21 16.7612 21 13.25 21H12C7.28595 21 4.92893 21 3.46447 19.5355C2 18.0711 2 15.714 2 11V7.94427C2 6.12802 2 5.2199 2.38032 4.53848C2.65142 4.05275 3.05275 3.65142 3.53848 3.38032C4.2199 3 5.12802 3 6.94427 3C8.10789 3 8.6897 3 9.19897 3.19054C10.3617 3.62509 10.8417 4.68134 11.3664 5.73074L12 7"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </span>
        <span className="ui-rpmc__title" id={titleId} dir="auto" title={title}>
          {title || "Repository"}
        </span>
        {branch ? (
          <span className="ui-rpmc__branch" title={branch}>
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M5 7L5 17"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M7 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M21 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M7 19a2 2 0 1 1-4 0a2 2 0 1 1 4 0"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span dir="auto">{branch}</span>
          </span>
        ) : null}
        <span className="ui-rpmc__sum">
          {conflicts > 0 ? (
            <span className="ui-rpmc__sum-warn">
              {conflicts === 1 ? "1 conflict" : `${conflicts} conflicts`}
            </span>
          ) : null}
          <span>
            <b>{changed}</b>
            {` of ${list.length} ${list.length === 1 ? "file" : "files"} changed`}
          </span>
        </span>
        {agents.length > 0 ? (
          <span className="ui-rpmc__agents" role="group" aria-label="Agents">
            {agents.map((agent, index) => {
              const color = colorOf(agent, index);
              const pressed = selected === agent.id;
              const counting = touched(agent);
              const editing = (agent.action ?? "edit") === "edit";
              return (
                <Button
                  unstyled
                  type="button"
                  key={agent.id}
                  className="ui-rpmc__agent"
                  aria-pressed={pressed}
                  data-dim={selected !== null && !pressed ? "" : undefined}
                  title={[agent.name, agent.task].filter(Boolean).join(" – ")}
                  style={color ? ({ "--ui-rpmc-c": color } as StyleVars) : undefined}
                  onClick={() => setSelected(pressed ? null : agent.id)}
                >
                  <Mark id={agent.id} busy={Boolean(agent.file) && editing} />
                  <span className="ui-rpmc__agent-name" dir="auto">
                    {agent.name}
                  </span>
                  <span className="ui-rpmc__agent-n">{counting}</span>
                </Button>
              );
            })}
          </span>
        ) : null}
      </header>
      <div
        className="ui-rpmc__area"
        role="group"
        aria-labelledby={titleId}
        ref={areaRef}
        onMouseLeave={() => setTip(null)}
      >
        {list.length === 0 ? (
          <p className="ui-rpmc__empty">No files yet</p>
        ) : (
          <>
            {layout.folders.length >= 2
              ? layout.folders.map((folder) => (
                  <div
                    key={folder.name}
                    className="ui-rpmc__folder"
                    aria-hidden="true"
                    data-dim={
                      selected !== null &&
                      !list.some(
                        (file) => groupOf(file.path, depth) === folder.name && !isDim(file),
                      )
                        ? ""
                        : undefined
                    }
                    style={
                      {
                        "--x": `${folder.x}px`,
                        "--y": `${folder.y}px`,
                        "--w": `${folder.w}px`,
                        "--h": `${folder.h}px`,
                      } as StyleVars
                    }
                  >
                    {folder.w >= 72 && folder.h >= 56 ? (
                      <span className="ui-rpmc__folder-name" dir="auto" title={folder.name}>
                        {folder.name}
                      </span>
                    ) : null}
                  </div>
                ))
              : null}
            {layout.tiles.map((tile) => {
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
              return (
                <div
                  key={tile.file.path}
                  role="img"
                  tabIndex={tile.index === activeTile ? 0 : -1}
                  ref={(node) => {
                    tileRefs.current[tile.index] = node;
                  }}
                  className="ui-rpmc__tile"
                  data-state={state}
                  data-read={reading ? "" : undefined}
                  data-dim={dim ? "" : undefined}
                  aria-label={describe(tile.file)}
                  style={
                    {
                      "--x": `${tile.x}px`,
                      "--y": `${tile.y}px`,
                      "--w": `${tile.w}px`,
                      "--h": `${tile.h}px`,
                      ...(tint ? { "--ui-rpmc-c": tint } : {}),
                    } as StyleVars
                  }
                  onMouseEnter={() => setTip(tile.file.path)}
                  onFocus={() => {
                    setActive(tile.index);
                    setTip(tile.file.path);
                  }}
                  onBlur={() => setTip((current) => (current === tile.file.path ? null : current))}
                >
                  {tint && state !== "idle" ? (
                    <span className="ui-rpmc__fill" aria-hidden="true"></span>
                  ) : null}
                  {state === "editing" ? (
                    <span className="ui-rpmc__sheen" aria-hidden="true"></span>
                  ) : null}
                  <span className="ui-rpmc__label" aria-hidden="true">
                    <span
                      className="ui-rpmc__name"
                      data-show={showName ? "" : undefined}
                      dir="auto"
                    >
                      {baseName(tile.file.path)}
                    </span>
                    <span className="ui-rpmc__lines" data-show={showLines ? "" : undefined}>
                      {state === "conflict" ? (
                        "Conflict"
                      ) : edits.length > 0 ? (
                        <>
                          <span className="ui-rpmc__add">+{formatCount(added)}</span>
                          <span className="ui-rpmc__del">−{formatCount(removed)}</span>
                        </>
                      ) : (
                        `${formatCount(tile.file.lines)} lines`
                      )}
                    </span>
                  </span>
                </div>
              );
            })}
            {layout.pins.map((pin) => {
              const color = colorOf(
                pin.agent,
                agents.findIndex((agent) => agent.id === pin.agent.id),
              );
              const editing = (pin.agent.action ?? "edit") === "edit";
              const dim =
                selected !== null &&
                pin.agent.id !== selected &&
                !isDim(byPath.get(pin.path) ?? { path: pin.path, lines: 0 });
              return (
                <span
                  key={`${pin.path}-${pin.agent.id}`}
                  className="ui-rpmc__pin"
                  data-action={pin.agent.action ?? "edit"}
                  data-dim={dim ? "" : undefined}
                  title={`${pin.agent.name} – ${editing ? "editing" : "reading"} ${pin.path}`}
                  aria-hidden="true"
                  style={{
                    ...(color ? { "--ui-rpmc-c": color } : {}),
                    transform: `translate(${pin.x}px, ${pin.y}px)`,
                  }}
                >
                  <Mark id={pin.agent.id} busy={editing} />
                </span>
              );
            })}
            {tipFile && tipTile ? (
              <div ref={tipRef} className="ui-rpmc__tip" role="tooltip">
                <span className="ui-rpmc__tip-path" dir="auto">
                  {dirName(tipFile.path) ? (
                    <span className="ui-rpmc__tip-dir">{dirName(tipFile.path)}</span>
                  ) : null}
                  <b>{baseName(tipFile.path)}</b>
                </span>
                <span className="ui-rpmc__tip-meta">{formatCount(tipFile.lines)} lines</span>
                {agentsIn(tipFile.path).map((agent) => (
                  <span
                    className="ui-rpmc__tip-row"
                    key={agent.id}
                    style={(() => {
                      const color = colorOf(
                        agent,
                        agents.findIndex((entry) => entry.id === agent.id),
                      );
                      return (color ? { "--ui-rpmc-c": color } : {}) as StyleVars;
                    })()}
                  >
                    <Mark id={agent.id} busy={(agent.action ?? "edit") === "edit"} />
                    <bdi className="ui-rpmc__tip-who">{agent.name}</bdi>
                    <span className="ui-rpmc__tip-what">
                      {(agent.action ?? "edit") === "edit"
                        ? editingIn(tipFile.path).length > 1
                          ? "Conflict"
                          : "Editing"
                        : "Reading"}
                    </span>
                  </span>
                ))}
                {[...new Set((tipFile.edits ?? []).map((edit) => edit.agent))].map((agentId) => {
                  const edits = (tipFile.edits ?? []).filter((edit) => edit.agent === agentId);
                  const added = edits.reduce((sum, edit) => sum + (edit.added ?? 0), 0);
                  const removed = edits.reduce((sum, edit) => sum + (edit.removed ?? 0), 0);
                  const owner = agents.find((entry) => entry.id === agentId);
                  const color = owner
                    ? colorOf(
                        owner,
                        agents.findIndex((entry) => entry.id === agentId),
                      )
                    : undefined;
                  return (
                    <span
                      className="ui-rpmc__tip-row"
                      key={`ed-${agentId}`}
                      style={color ? ({ "--ui-rpmc-c": color } as StyleVars) : undefined}
                    >
                      <Mark id={agentId} />
                      <bdi className="ui-rpmc__tip-who">
                        {agents.find((entry) => entry.id === agentId)?.name ?? agentId}
                      </bdi>
                      <span className="ui-rpmc__tip-what">
                        <span className="ui-rpmc__add">+{formatCount(added)}</span>
                        <span className="ui-rpmc__del">−{formatCount(removed)}</span>
                      </span>
                    </span>
                  );
                })}
                {editingIn(tipFile.path).length > 1 ? (
                  <span className="ui-rpmc__tip-warn">
                    Two agents are editing this file at once
                  </span>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </div>
      <div className="ui-rpmc__sr" aria-live="polite">
        {notice}
      </div>
    </section>
  );
}
