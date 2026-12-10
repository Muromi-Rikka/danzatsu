import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { Button as UiButton } from "@ui-sdk/angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/repo-map/repo-map.css";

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

interface TileView {
  state: string;
  tint: string | undefined;
  here: number;
  editing: number;
  reading: boolean;
  dim: boolean;
  showName: boolean;
  showLines: boolean;
  edits: RepoEdit[];
  added: number;
  removed: number;
}

let nextId = 0;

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

@Component({
  selector: "dz-repo-map",
  imports: [UiButton],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section
      [attr.class]="rootClass()"
      [attr.data-focus]="tip() !== null ? '' : null"
      [attr.aria-labelledby]="titleId"
      (keydown)="onKeyDown($event)"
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
        <span class="ui-rpmc__title" [attr.id]="titleId" dir="auto" [attr.title]="title()">
          {{ title() || "Repository" }}
        </span>
        @if (branch()) {
          <span class="ui-rpmc__branch" [attr.title]="branch()">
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
            <span dir="auto">{{ branch() }}</span>
          </span>
        }
        <span class="ui-rpmc__sum">
          @if (conflicts() > 0) {
            <span class="ui-rpmc__sum-warn">
              {{ conflicts() === 1 ? "1 conflict" : conflicts() + " conflicts" }}
            </span>
          }
          <span>
            <b>{{ changed() }}</b>
            {{
              " of " + list().length + " " + (list().length === 1 ? "file" : "files") + " changed"
            }}
          </span>
        </span>
        @if (agents().length > 0) {
          <span class="ui-rpmc__agents" role="group" aria-label="Agents">
            @for (agent of agents(); track agent.id; let index = $index) {
              <button
                uiButton
                type="button"
                class="ui-rpmc__agent"
                [attr.aria-pressed]="selected() === agent.id ? 'true' : 'false'"
                [attr.data-dim]="selected() !== null && selected() !== agent.id ? '' : null"
                [attr.title]="agentTitle(agent)"
                [attr.style]="agentStyle(agent, index)"
                (action)="toggleAgent(agent.id)"
              >
                <span
                  class="ui-rpmc__mark"
                  [attr.data-busy]="agentBusy(agent) ? '' : null"
                  aria-hidden="true"
                >
                  @for (cell of markCells(agent.id); track $index) {
                    <i
                      [attr.data-on]="cell.on ? '' : null"
                      [style.animation-delay.ms]="cell.delay"
                    ></i>
                  }
                </span>
                <span class="ui-rpmc__agent-name" dir="auto">{{ agent.name }}</span>
                <span class="ui-rpmc__agent-n">{{ touched(agent) }}</span>
              </button>
            }
          </span>
        }
      </header>
      <div
        #area
        class="ui-rpmc__area"
        role="group"
        [attr.aria-labelledby]="titleId"
        (mouseleave)="tip.set(null)"
      >
        @if (list().length === 0) {
          <p class="ui-rpmc__empty">No files yet</p>
        } @else {
          @if (layout().folders.length >= 2) {
            @for (folder of layout().folders; track folder.name) {
              <div
                class="ui-rpmc__folder"
                aria-hidden="true"
                [attr.data-dim]="folderDim(folder) ? '' : null"
                [attr.style]="folderStyle(folder)"
              >
                @if (folder.w >= 72 && folder.h >= 56) {
                  <span class="ui-rpmc__folder-name" dir="auto" [attr.title]="folder.name">
                    {{ folder.name }}
                  </span>
                }
              </div>
            }
          }
          @for (tile of layout().tiles; track tile.file.path) {
            @let view = tileView(tile);
            <div
              role="img"
              [attr.tabindex]="tile.index === activeTile() ? 0 : -1"
              class="ui-rpmc__tile"
              [attr.data-state]="view.state"
              [attr.data-read]="view.reading ? '' : null"
              [attr.data-dim]="view.dim ? '' : null"
              [attr.aria-label]="describe(tile.file)"
              [attr.style]="tileStyle(tile, view.tint)"
              (mouseenter)="tip.set(tile.file.path)"
              (focus)="focusAt(tile.index)"
              (blur)="blurTile(tile.file.path)"
            >
              @if (view.tint && view.state !== "idle") {
                <span class="ui-rpmc__fill" aria-hidden="true"></span>
              }
              @if (view.state === "editing") {
                <span class="ui-rpmc__sheen" aria-hidden="true"></span>
              }
              <span class="ui-rpmc__label" aria-hidden="true">
                <span class="ui-rpmc__name" [attr.data-show]="view.showName ? '' : null" dir="auto">
                  {{ baseName(tile.file.path) }}
                </span>
                <span class="ui-rpmc__lines" [attr.data-show]="view.showLines ? '' : null">
                  @if (view.state === "conflict") {
                    Conflict
                  } @else if (view.edits.length > 0) {
                    <span class="ui-rpmc__add">+{{ fmt(view.added) }}</span>
                    <span class="ui-rpmc__del">−{{ fmt(view.removed) }}</span>
                  } @else {
                    {{ fmt(tile.file.lines) }} lines
                  }
                </span>
              </span>
            </div>
          }
          @for (pin of layout().pins; track pin.path + "-" + pin.agent.id) {
            <span
              class="ui-rpmc__pin"
              [attr.data-action]="pin.agent.action ?? 'edit'"
              [attr.data-dim]="pinDim(pin) ? '' : null"
              [attr.title]="pinTitle(pin)"
              aria-hidden="true"
              [attr.style]="pinStyle(pin)"
            >
              <span
                class="ui-rpmc__mark"
                [attr.data-busy]="(pin.agent.action ?? 'edit') === 'edit' ? '' : null"
                aria-hidden="true"
              >
                @for (cell of markCells(pin.agent.id); track $index) {
                  <i
                    [attr.data-on]="cell.on ? '' : null"
                    [style.animation-delay.ms]="cell.delay"
                  ></i>
                }
              </span>
            </span>
          }
          @if (tipFile(); as file) {
            @if (tipTile()) {
              <div
                #tip
                class="ui-rpmc__tip"
                role="tooltip"
                popover="manual"
                [attr.style]="tipStyle()"
              >
                <span class="ui-rpmc__tip-path" dir="auto">
                  @if (dirName(file.path)) {
                    <span class="ui-rpmc__tip-dir">{{ dirName(file.path) }}</span>
                  }
                  <b>{{ baseName(file.path) }}</b>
                </span>
                <span class="ui-rpmc__tip-meta">{{ fmt(file.lines) }} lines</span>
                @for (agent of tipAgents(); track agent.id) {
                  <span
                    class="ui-rpmc__tip-row"
                    [attr.style]="agentStyle(agent, agentIndexOf(agent))"
                  >
                    <span
                      class="ui-rpmc__mark"
                      [attr.data-busy]="(agent.action ?? 'edit') === 'edit' ? '' : null"
                      aria-hidden="true"
                    >
                      @for (cell of markCells(agent.id); track $index) {
                        <i
                          [attr.data-on]="cell.on ? '' : null"
                          [style.animation-delay.ms]="cell.delay"
                        ></i>
                      }
                    </span>
                    <bdi class="ui-rpmc__tip-who">{{ agent.name }}</bdi>
                    <span class="ui-rpmc__tip-what">
                      @if ((agent.action ?? "edit") === "edit") {
                        {{ editingIn(file.path).length > 1 ? "Conflict" : "Editing" }}
                      } @else {
                        Reading
                      }
                    </span>
                  </span>
                }
                @for (group of tipEditGroups(); track group.agentId) {
                  <span class="ui-rpmc__tip-row" [attr.style]="group.style">
                    <span class="ui-rpmc__mark" aria-hidden="true">
                      @for (cell of markCells(group.agentId); track $index) {
                        <i
                          [attr.data-on]="cell.on ? '' : null"
                          [style.animation-delay.ms]="cell.delay"
                        ></i>
                      }
                    </span>
                    <bdi class="ui-rpmc__tip-who">{{ group.name }}</bdi>
                    <span class="ui-rpmc__tip-what">
                      <span class="ui-rpmc__add">+{{ fmt(group.added) }}</span>
                      <span class="ui-rpmc__del">−{{ fmt(group.removed) }}</span>
                    </span>
                  </span>
                }
                @if (editingIn(file.path).length > 1) {
                  <span class="ui-rpmc__tip-warn"> Two agents are editing this file at once </span>
                }
              </div>
            }
          }
        }
      </div>
      <div class="ui-rpmc__sr" aria-live="polite">{{ notice() }}</div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RepoMap {
  readonly files = input.required<RepoFile[]>();
  readonly agents = input.required<RepoAgent[]>();
  readonly title = input("Repository");
  readonly branch = input<string>();
  readonly depth = input(2);
  readonly className = input("");

  protected readonly titleId = `dz-repo-map-${nextId++}`;

  private readonly area = viewChild<ElementRef<HTMLElement>>("area");
  private readonly tipEl = viewChild<ElementRef<HTMLElement>>("tip");
  private readonly seen = new Map<string, string>();

  protected readonly size = signal({ width: 0, height: 0 });
  protected readonly selected = signal<string | null>(null);
  protected readonly tip = signal<string | null>(null);
  protected readonly active = signal(0);
  protected readonly notice = signal("");

  protected readonly list = computed(() => {
    const unique = new Map<string, RepoFile>();
    for (const file of this.files()) if (!unique.has(file.path)) unique.set(file.path, file);
    return [...unique.values()];
  });

  private readonly byPath = computed(() => new Map(this.list().map((file) => [file.path, file])));

  protected readonly layout = computed(() =>
    layoutMap(
      this.list(),
      this.agents(),
      Math.max(1, this.depth()),
      this.size().width,
      this.size().height,
    ),
  );

  protected readonly activeTile = computed(() =>
    Math.min(this.active(), Math.max(0, this.layout().tiles.length - 1)),
  );

  protected readonly conflicts = computed(
    () => this.list().filter((file) => this.editingIn(file.path).length > 1).length,
  );

  protected readonly changed = computed(
    () =>
      this.list().filter(
        (file) => (file.edits?.length ?? 0) > 0 || this.agentsIn(file.path).length > 0,
      ).length,
  );

  protected readonly tipFile = computed(() => {
    const tip = this.tip();
    return tip === null ? null : (this.byPath().get(tip) ?? null);
  });

  protected readonly tipTile = computed(() => {
    const file = this.tipFile();
    return file ? this.layout().tiles.find((tile) => tile.file.path === file.path) : undefined;
  });

  protected readonly tipAgents = computed(() => {
    const file = this.tipFile();
    return file ? this.agentsIn(file.path) : [];
  });

  protected readonly tipEditGroups = computed(() => {
    const file = this.tipFile();
    if (!file) return [];
    return [...new Set((file.edits ?? []).map((edit) => edit.agent))].map((agentId) => {
      const edits = (file.edits ?? []).filter((edit) => edit.agent === agentId);
      const added = edits.reduce((sum, edit) => sum + (edit.added ?? 0), 0);
      const removed = edits.reduce((sum, edit) => sum + (edit.removed ?? 0), 0);
      const owner = this.agents().find((entry) => entry.id === agentId);
      const color = owner
        ? this.colorOf(
            owner,
            this.agents().findIndex((entry) => entry.id === agentId),
          )
        : undefined;
      return {
        agentId,
        name: owner?.name ?? agentId,
        added,
        removed,
        style: color ? cssText({ "--ui-rpmc-c": color }) : undefined,
      };
    });
  });

  protected readonly tipStyle = computed(() => {
    const tile = this.tipTile();
    if (!tile) return "";
    const el = this.tipEl()?.nativeElement;
    if (!el) return "";
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const size = this.size();
    const left = Math.max(4, Math.min(tile.x + tile.w / 2 - width / 2, size.width - width - 4));
    const above = tile.y - height - 8;
    const below = tile.y + tile.h + 8;
    const top =
      above >= -40 ? above : below + height <= size.height + 40 ? below : Math.max(4, tile.y + 8);
    return cssText({ left: `${left}px`, top: `${top}px` });
  });

  constructor() {
    effect((onCleanup) => {
      const area = this.area()?.nativeElement;
      if (!area) return;
      const measure = () => {
        const rect = area.getBoundingClientRect();
        const width = Math.round(rect.width);
        const height = Math.round(rect.height);
        this.size.update((prev) =>
          prev.width === width && prev.height === height ? prev : { width, height },
        );
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(area);
      onCleanup(() => observer.disconnect());
    });

    effect(() => {
      for (const agent of this.agents()) {
        const key = `${agent.file ?? ""}:${agent.action ?? "edit"}`;
        if (this.seen.get(agent.id) === key) continue;
        const known = this.seen.has(agent.id);
        this.seen.set(agent.id, key);
        if (known && agent.file) {
          const verb = (agent.action ?? "edit") === "edit" ? "editing" : "reading";
          this.notice.set(`${agent.name} is ${verb} ${agent.file}`);
        }
      }
    });

    effect((onCleanup) => {
      const el = this.tipEl()?.nativeElement;
      if (!this.tip() || !el || typeof el.showPopover !== "function") return;
      try {
        el.showPopover();
      } catch {
        /* the top layer is a nicety, not a requirement */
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
    });
  }

  protected rootClass(): string {
    return cn("ui-rpmc", this.className());
  }

  protected fmt(value: number): string {
    return formatCount(value);
  }

  protected baseName(path: string): string {
    return baseName(path);
  }

  protected dirName(path: string): string {
    return dirName(path);
  }

  protected colorOf(agent: RepoAgent, index: number): string | undefined {
    return (
      agent.color ??
      (this.agents().length > 1 ? PALETTE[index % PALETTE.length] : "var(--ui-rpmc-blue)")
    );
  }

  protected agentsIn(path: string): RepoAgent[] {
    return this.agents().filter((agent) => agent.file === path);
  }

  protected editingIn(path: string): RepoAgent[] {
    return this.agentsIn(path).filter((agent) => (agent.action ?? "edit") === "edit");
  }

  protected readingIn(path: string): RepoAgent[] {
    return this.agentsIn(path).filter((agent) => agent.action === "read");
  }

  protected touched(agent: RepoAgent): number {
    return this.list().filter(
      (file) =>
        file.path === agent.file || (file.edits ?? []).some((edit) => edit.agent === agent.id),
    ).length;
  }

  protected agentTitle(agent: RepoAgent): string {
    return [agent.name, agent.task].filter(Boolean).join(" – ");
  }

  protected agentIndexOf(agent: RepoAgent): number {
    return this.agents().findIndex((entry) => entry.id === agent.id);
  }

  protected agentBusy(agent: RepoAgent): boolean {
    return Boolean(agent.file) && (agent.action ?? "edit") === "edit";
  }

  protected markCells(id: string): { on: boolean; delay: number }[] {
    const bits = fnv1a(id) & 0x1ff;
    return Array.from({ length: 9 }, (_, cell) => ({
      on: Boolean((bits >> cell) & 1),
      delay: (Math.floor(cell / 3) + (cell % 3)) * 120,
    }));
  }

  protected describe(file: RepoFile): string {
    const editing = this.editingIn(file.path);
    const reading = this.readingIn(file.path);
    const edits = file.edits ?? [];
    const names = [
      ...new Set([
        ...edits.map((edit) => edit.agent),
        ...this.agentsIn(file.path).map((agent) => agent.id),
      ]),
    ]
      .map((id) => this.agents().find((agent) => agent.id === id)?.name ?? id)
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
  }

  protected stateOf(file: RepoFile): string {
    const editing = this.editingIn(file.path).length;
    if (editing > 1) return "conflict";
    if (editing === 1) return "editing";
    if ((file.edits?.length ?? 0) > 0) return "changed";
    return "idle";
  }

  protected tintOf(file: RepoFile): string | undefined {
    const editing = this.editingIn(file.path);
    const editingAgent = editing[0] ?? this.readingIn(file.path)[0];
    if (editingAgent) {
      const index = this.agents().findIndex((agent) => agent.id === editingAgent.id);
      return this.colorOf(editingAgent, index);
    }
    const last = (file.edits ?? []).at(-1);
    if (!last) return undefined;
    const owner = this.agents().find((agent) => agent.id === last.agent);
    const index = owner ? this.agents().findIndex((agent) => agent.id === owner.id) : -1;
    return PALETTE[index >= 0 ? index % PALETTE.length : 0];
  }

  protected isDim(file: RepoFile): boolean {
    const selected = this.selected();
    if (selected === null) return false;
    if (this.agentsIn(file.path).some((agent) => agent.id === selected)) return false;
    return !(file.edits ?? []).some((edit) => edit.agent === selected);
  }

  protected tileView(tile: TileBox): TileView {
    const file = tile.file;
    const state = this.stateOf(file);
    const tint = this.tintOf(file);
    const here = this.agentsIn(file.path).length;
    const editing = this.editingIn(file.path).length;
    const reading = this.readingIn(file.path).length > 0 && editing === 0;
    const dim = this.isDim(file);
    const edits = file.edits ?? [];
    const added = edits.reduce((sum, edit) => sum + (edit.added ?? 0), 0);
    const removed = edits.reduce((sum, edit) => sum + (edit.removed ?? 0), 0);
    return {
      state,
      tint,
      here,
      editing,
      reading,
      dim,
      showName: tile.w >= 56 && tile.h >= (here > 0 ? 50 : 28),
      showLines: tile.w >= 56 && tile.h >= (here > 0 ? 66 : 44),
      edits,
      added,
      removed,
    };
  }

  protected folderDim(folder: FolderBox): boolean {
    const selected = this.selected();
    if (selected === null) return false;
    return !this.list().some(
      (file) => groupOf(file.path, this.depth()) === folder.name && !this.isDim(file),
    );
  }

  protected agentStyle(agent: RepoAgent, index: number): string | undefined {
    const color = this.colorOf(agent, index);
    return color ? cssText({ "--ui-rpmc-c": color }) : undefined;
  }

  protected folderStyle(folder: FolderBox): string {
    return cssText({
      "--x": `${folder.x}px`,
      "--y": `${folder.y}px`,
      "--w": `${folder.w}px`,
      "--h": `${folder.h}px`,
    });
  }

  protected tileStyle(tile: TileBox, tint: string | undefined): string {
    return cssText({
      "--x": `${tile.x}px`,
      "--y": `${tile.y}px`,
      "--w": `${tile.w}px`,
      "--h": `${tile.h}px`,
      ...(tint ? { "--ui-rpmc-c": tint } : {}),
    });
  }

  protected pinDim(pin: PinBox): boolean {
    const selected = this.selected();
    return (
      selected !== null &&
      pin.agent.id !== selected &&
      !this.isDim(this.byPath().get(pin.path) ?? { path: pin.path, lines: 0 })
    );
  }

  protected pinTitle(pin: PinBox): string {
    const editing = (pin.agent.action ?? "edit") === "edit";
    return `${pin.agent.name} – ${editing ? "editing" : "reading"} ${pin.path}`;
  }

  protected pinStyle(pin: PinBox): string {
    const color = this.colorOf(
      pin.agent,
      this.agents().findIndex((agent) => agent.id === pin.agent.id),
    );
    return cssText({
      ...(color ? { "--ui-rpmc-c": color } : {}),
      transform: `translate(${pin.x}px, ${pin.y}px)`,
    });
  }

  protected toggleAgent(id: string): void {
    this.selected.update((current) => (current === id ? null : id));
  }

  protected focusAt(index: number): void {
    this.active.set(index);
    this.tip.set(this.layout().tiles[index]?.file.path ?? null);
  }

  protected blurTile(path: string): void {
    this.tip.update((current) => (current === path ? null : current));
  }

  private nodes(): HTMLElement[] {
    const area = this.area()?.nativeElement;
    return area ? [...area.querySelectorAll<HTMLElement>(".ui-rpmc__tile")] : [];
  }

  protected focusTile(index: number): void {
    const tiles = this.layout().tiles;
    if (tiles.length === 0) return;
    const next = Math.max(0, Math.min(index, tiles.length - 1));
    this.active.set(next);
    this.nodes()[next]?.focus();
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const tiles = this.layout().tiles;
    if (tiles.length === 0) return;
    const nodes = this.nodes();
    const current = nodes.indexOf(document.activeElement as HTMLElement);
    const from = current < 0 ? this.activeTile() : current;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        this.focusTile((from + 1) % tiles.length);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        this.focusTile((from - 1 + tiles.length) % tiles.length);
        break;
      case "Home":
        event.preventDefault();
        this.focusTile(0);
        break;
      case "End":
        event.preventDefault();
        this.focusTile(tiles.length - 1);
        break;
      case "Escape":
        if (this.tip() !== null) {
          event.preventDefault();
          this.tip.set(null);
        } else if (this.selected() !== null) {
          event.preventDefault();
          this.selected.set(null);
        }
        break;
      default:
        break;
    }
  }
}
