import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/conflict-radar/conflict-radar.css";
import { cssText } from "../lib/css";

export interface WatchAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: TemplateRef<unknown>;
  status?: "running" | "done";
}

export interface WatchEdit {
  agentId: string;
  lines: [number, number];
  summary?: string;
  active?: boolean;
}

export interface WatchFile {
  path: string;
  edits: WatchEdit[];
}

export interface ConflictRadarProps {
  agents: WatchAgent[];
  files: WatchFile[];
  title?: string;
  resolved?: Record<string, string>;
  onResolve?: (path: string, agentId: string) => void;
  onMerge?: () => void;
  className?: string;
}

type BarRole = "none" | "edit" | "conflict" | "kept" | "lost";

interface Span {
  agentId: string;
  span: [number, number] | null;
  summary?: string;
  active?: boolean;
}

interface CleanFile {
  path: string;
  edits: Span[];
}

interface Overlap {
  agents: string[];
  from: number;
  to: number;
}

interface BoardEntry {
  file: CleanFile;
  conflict: Overlap | null;
  pick: string | undefined;
  state: "conflict" | "settled" | "clean";
}

interface Stats {
  files: number;
  conflicts: number;
  kept: number;
}

const TIP_WORD: Record<BarRole, string> = {
  none: "",
  edit: "Changed",
  conflict: "Conflict",
  kept: "Kept",
  lost: "Left out",
};

const KPI_WORD = {
  files: ["File", "Files"],
  conflicts: ["Conflict", "Conflicts"],
  kept: ["Kept", "Kept"],
} as const;

const num = (value: number): string => value.toLocaleString("en-US");

const plural = (value: number, word: string, many = `${word}s`): string =>
  `${num(value)} ${value === 1 ? word : many}`;

const lineRange = ([from, to]: [number, number]): string =>
  from === to ? `line ${num(from)}` : `lines ${num(from)}–${num(to)}`;

/** A pair's line span, ordered; null when neither end is a number. */
function spanOf(lines: WatchEdit["lines"] | undefined): [number, number] | null {
  if (!Array.isArray(lines)) return null;
  const first = lines[0];
  const second = lines[1];
  const low = Number.isFinite(first) ? first : second;
  const high = Number.isFinite(second) ? second : first;
  if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
  return [Math.min(low, high), Math.max(low, high)];
}

function splitPath(path: string): [string, string] {
  const cut = path.lastIndexOf("/") + 1;
  return [path.slice(0, cut), path.slice(cut)];
}

/** Every agent whose lines cross someone else's on this file, with the joined span. */
function overlaps(edits: Span[]): Overlap | null {
  const agents = new Set<string>();
  let from = Number.POSITIVE_INFINITY;
  let to = Number.NEGATIVE_INFINITY;
  edits.forEach((edit, index) => {
    for (const other of edits.slice(index + 1)) {
      if (!edit.span || !other.span) continue;
      if (edit.agentId === other.agentId) continue;
      if (edit.span[0] > other.span[1] || other.span[0] > edit.span[1]) continue;
      agents.add(edit.agentId).add(other.agentId);
      from = Math.min(from, edit.span[0], other.span[0]);
      to = Math.max(to, edit.span[1], other.span[1]);
    }
  });
  return agents.size > 0 ? { agents: [...agents], from, to } : null;
}

function initialsOf(agent: WatchAgent): string {
  const initials = agent.name
    .trim()
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word))
    .filter((word) => !/^(jr|sr|ii|iii|iv)\.?$/i.test(word));
  const letters =
    (initials.length > 1 ? [initials[0], initials[initials.length - 1]] : initials)
      .map((word) => (word ?? "").charAt(0))
      .join("")
      .toUpperCase() ||
    agent.name.charAt(0) ||
    "?";
  return letters;
}

@Component({
  selector: "dz-conflict-radar",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()">
      <div class="ui-crc__card" [attr.style]="cardStyle()">
        <header class="ui-crc__bar">
          <span class="ui-crc__radar">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle
                cx="8"
                cy="8"
                r="6.4"
                stroke="currentColor"
                stroke-width="1.3"
                opacity="0.45"
              />
              <circle
                cx="8"
                cy="8"
                r="3.3"
                stroke="currentColor"
                stroke-width="1.3"
                opacity="0.7"
              />
              <path
                d="M8 8 12.6 3.4"
                stroke="currentColor"
                stroke-width="1.3"
                stroke-linecap="round"
              />
              <circle cx="11.2" cy="10.6" r="1.3" fill="currentColor" />
            </svg>
          </span>
          <span class="ui-crc__title" [attr.title]="title()">{{ title() }}</span>
          <button
            type="button"
            class="ui-crc__merge"
            [attr.data-ready]="mergeReady() ? '' : null"
            [disabled]="!mergeReady()"
            (click)="onMerge.emit()"
          >
            <span>{{ mergeLabel() }}</span>
          </button>
        </header>

        <div class="ui-crc__grid" role="table" aria-label="Files by agent">
          <div class="ui-crc__row" data-head="" role="row">
            <span class="ui-crc__file" role="columnheader">
              <span class="ui-crc__sr">File</span>
              <ng-container *ngTemplateOutlet="legend; context: { place: 'head' }" />
            </span>
            <span class="ui-crc__cells">
              @for (agent of roster(); track agent.id; let index = $index) {
                <span
                  class="ui-crc__head"
                  role="columnheader"
                  [attr.data-status]="isWorking(agent) ? 'running' : 'done'"
                  [attr.data-last]="index === roster().length - 1 ? 'true' : null"
                >
                  <ng-container *ngTemplateOutlet="avatar; context: { $implicit: agent }" />
                  <span class="ui-crc__hname" [attr.title]="agent.name">{{ agent.name }}</span>
                  <span class="ui-crc__sr">{{ isWorking(agent) ? ", working" : ", done" }}</span>
                  <span class="ui-crc__kpi" aria-hidden="true">
                    <span class="ui-crc__kpitop">
                      <ng-container *ngTemplateOutlet="avatar; context: { $implicit: agent }" />
                      <b>{{ agent.name }}</b>
                      <span class="ui-crc__kpistate">{{
                        isWorking(agent) ? "Working" : "Done"
                      }}</span>
                    </span>
                    @if (agent.model) {
                      <span class="ui-crc__kpimodel">{{ agent.model }}</span>
                    }
                    <span class="ui-crc__kpis">
                      @for (key of kpiKeys; track key) {
                        <span
                          [attr.data-kpi]="key"
                          [attr.data-zero]="statsOf(agent.id)[key] === 0 ? 'true' : null"
                        >
                          <b>{{ num(statsOf(agent.id)[key]) }}</b>{{
                            kpiWord[key][statsOf(agent.id)[key] === 1 ? 0 : 1]
                          }}
                        </span>
                      }
                    </span>
                  </span>
                </span>
              }
            </span>
          </div>

          @for (entry of board(); track entry.file.path; let index = $index) {
            @if (entry.conflict) {
              <button
                type="button"
                role="row"
                class="ui-crc__row"
                [attr.data-state]="entry.state"
                [attr.data-alt]="index % 2 === 1 ? 'true' : null"
                [attr.aria-pressed]="shown()?.file?.path === entry.file.path"
                (click)="focusPath.set(entry.file.path)"
              >
                <ng-container
                  *ngTemplateOutlet="rowBody; context: { entry: entry, index: index }"
                />
              </button>
            } @else {
              <div
                role="row"
                class="ui-crc__row"
                [attr.data-state]="entry.state"
                [attr.data-alt]="index % 2 === 1 ? 'true' : null"
              >
                <ng-container
                  *ngTemplateOutlet="rowBody; context: { entry: entry, index: index }"
                />
              </div>
            }
          }

          <ng-container *ngTemplateOutlet="legend; context: { place: 'foot' }" />
        </div>

        <section class="ui-crc__pick" aria-live="polite">
          @if (shown()?.conflict; as conflict) {
            <div class="ui-crc__phead">
              <span class="ui-crc__ptitle">
                {{ shown()!.state === "settled" ? "Settled" : "Pick a way" }}
              </span>
              <span
                class="ui-crc__where"
                [attr.title]="
                  (shown()!.file.path === '' ? 'the file' : shown()!.file.path) +
                  ' · ' +
                  lineRange([conflict.from, conflict.to])
                "
              >
                {{ splitPath(shown()!.file.path)[1] }}
                {{ " · " }}
                {{ lineRange([conflict.from, conflict.to]) }}
              </span>
            </div>
            <div
              class="ui-crc__ways"
              role="radiogroup"
              [attr.aria-label]="'Ways to settle ' + shown()!.file.path"
            >
              @for (agentId of conflict.agents; track agentId) {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="shown()!.pick === agentId"
                  class="ui-crc__way"
                  [attr.data-lost]="
                    shown()!.pick !== undefined && shown()!.pick !== agentId ? '' : null
                  "
                  (click)="settle(shown()!.file.path, agentId)"
                >
                  <span class="ui-crc__wtop">
                    <ng-container
                      *ngTemplateOutlet="avatar; context: { $implicit: agentOr(agentId) }"
                    />
                    <span class="ui-crc__wname" [attr.title]="agentOr(agentId).name">
                      {{ agentOr(agentId).name }}
                    </span>
                    @if (shown()!.pick === agentId) {
                      <span class="ui-crc__kept">
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 12 12"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="m2.8 6.3 2.1 2.1 4.3-4.6"
                            stroke="currentColor"
                            stroke-width="1.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                        </svg>
                        {{ " Kept" }}
                      </span>
                    }
                  </span>
                  <span class="ui-crc__summary" [attr.title]="summaryOf(shown()!.file, agentId)">
                    {{ waySummary(shown()!.file, agentId) }}
                  </span>
                </button>
              }
            </div>
          } @else {
            <div class="ui-crc__calm">{{ calm() }}</div>
          }
        </section>
      </div>
    </div>

    <ng-template #legend let-place="place">
      <span class="ui-crc__legend" [attr.data-place]="place" aria-hidden="true">
        <span>
          <span class="ui-crc__bar-s" data-role="edit" data-key=""></span>
          Changed
        </span>
        <span>
          <span class="ui-crc__bar-s" data-role="conflict" data-key=""></span>
          Conflict
        </span>
        <span>
          <span class="ui-crc__bar-s" data-role="kept" data-key=""></span>
          Kept
        </span>
      </span>
    </ng-template>

    <ng-template #avatar let-agent>
      @if (agent.avatar) {
        <span class="ui-crc__avatar" data-logo="">
          <ng-container *ngTemplateOutlet="agent.avatar" />
        </span>
      } @else {
        <span class="ui-crc__avatar">{{ initialsOf(agent) }}</span>
      }
    </ng-template>

    <ng-template #rowBody let-entry="entry" let-index="index">
      <span class="ui-crc__file" role="cell">
        <span class="ui-crc__dot" [attr.data-state]="entry.state" aria-hidden="true"></span>
        <span class="ui-crc__sr">{{
          entry.state === "conflict" ? "Conflict: " : entry.state === "settled" ? "Settled: " : ""
        }}</span>
        <span class="ui-crc__path" [attr.title]="entry.file.path">
          <span class="ui-crc__dir">{{ splitPath(entry.file.path)[0] }}</span>
          <span class="ui-crc__fname">{{ splitPath(entry.file.path)[1] }}</span>
        </span>
      </span>
      <span class="ui-crc__cells">
        @if (cellsOf(entry).length > 1) {
          <span
            class="ui-crc__link"
            [attr.style]="linkStyle(cellsOf(entry))"
            aria-hidden="true"
          ></span>
        }
        @for (agent of roster(); track agent.id; let at = $index) {
          <span
            class="ui-crc__cell"
            role="cell"
            [attr.data-last]="at === roster().length - 1 ? 'true' : null"
          >
            <span
              class="ui-crc__bar-s"
              [attr.data-role]="roleOf(entry, agent)"
              [attr.data-active]="writingOf(entry, agent) ? '' : null"
            ></span>
            @if (editOf(entry.file, agent.id); as edit) {
              <span class="ui-crc__tip" [attr.data-role]="roleOf(entry, agent)">
                <span class="ui-crc__tiptop">
                  <b>{{ agent.name }}</b>
                  <span class="ui-crc__tipstate">{{
                    writingOf(entry, agent) ? "Writing…" : tipWord[roleOf(entry, agent)]
                  }}</span>
                </span>
                @if (tipMeta(entry, agent); as meta) {
                  <span class="ui-crc__tipmeta">{{ meta }}</span>
                }
              </span>
            }
          </span>
        }
      </span>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConflictRadar {
  readonly agents = input.required<WatchAgent[]>();
  readonly files = input.required<WatchFile[]>();
  readonly title = input("Parallel work");
  readonly resolved = input<Record<string, string>>();
  readonly className = input("");

  readonly onResolve = output<{ path: string; agentId: string }>();
  readonly onMerge = output<void>();

  private readonly ownPicks = signal<Record<string, string>>({});
  private readonly focusPath = signal<string | null>(null);
  private closeTimer = 0;
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tipWord = TIP_WORD;
  protected readonly kpiWord = KPI_WORD;
  protected readonly kpiKeys = ["files", "conflicts", "kept"] as const;
  protected readonly lineRange = lineRange;
  protected readonly splitPath = splitPath;
  protected readonly num = num;

  protected readonly rootClass = computed(() => cn("ui-crc", this.className()));

  protected readonly picks = computed(() => this.resolved() ?? this.ownPicks());

  protected readonly roster = computed<WatchAgent[]>(() => {
    const out: WatchAgent[] = [];
    for (const agent of this.agents() ?? []) {
      if (!agent) continue;
      if (out.some((entry) => entry.id === agent.id)) continue;
      out.push({ ...agent, name: agent.name.trim() || agent.id });
    }
    return out;
  });

  protected readonly rows = computed<CleanFile[]>(() => {
    const rows: CleanFile[] = [];
    for (const file of this.files() ?? []) {
      if (!file) continue;
      const edits: Span[] = [];
      for (const edit of file.edits ?? []) {
        if (!edit || !this.roster().some((agent) => agent.id === edit.agentId)) continue;
        edits.push({
          agentId: edit.agentId,
          summary: edit.summary,
          active: edit.active,
          span: spanOf(edit.lines),
        });
      }
      const existing = rows.find((row) => row.path === file.path);
      if (existing) existing.edits.push(...edits);
      else rows.push({ path: file.path ?? "", edits });
    }
    return rows;
  });

  protected readonly board = computed<BoardEntry[]>(() =>
    this.rows().map((row) => {
      const conflict = overlaps(row.edits);
      const pick =
        conflict &&
        this.picks()[row.path] !== undefined &&
        conflict.agents.includes(this.picks()[row.path]!)
          ? this.picks()[row.path]
          : undefined;
      const state: BoardEntry["state"] = conflict ? (pick ? "settled" : "conflict") : "clean";
      return { file: row, conflict, pick, state };
    }),
  );

  protected readonly open = computed(() =>
    this.board().filter((entry) => entry.state === "conflict"),
  );

  protected readonly overlapping = computed(() => this.board().filter((entry) => entry.conflict));

  protected readonly shown = computed<BoardEntry | undefined>(() => {
    const path = this.focusPath();
    return (
      this.board().find((entry) => entry.conflict && entry.file.path === path) ??
      this.open()[0] ??
      this.overlapping()[this.overlapping().length - 1]
    );
  });

  protected readonly stillRunning = computed(
    () => this.roster().filter((agent) => agent.status !== "done").length,
  );

  protected readonly branches = computed(
    () =>
      this.roster().filter((agent) =>
        this.board().some((entry) => entry.file.edits.some((edit) => edit.agentId === agent.id)),
      ).length,
  );

  protected readonly mergeReady = computed(
    () => this.open().length === 0 && this.stillRunning() === 0 && this.branches() > 0,
  );

  protected readonly mergeLabel = computed(() => {
    const open = this.open().length;
    if (open) return `${plural(open, "conflict")} to settle`;
    if (this.stillRunning()) return `Waiting for ${plural(this.stillRunning(), "agent")}`;
    if (this.branches()) return `Merge ${plural(this.branches(), "branch", "branches")}`;
    return "Nothing to merge";
  });

  protected readonly calm = computed(() => {
    if (this.stillRunning()) return `Watching ${plural(this.stillRunning(), "agent")} for overlaps`;
    if (this.branches() > 1) return "No overlaps – the branches merge cleanly";
    if (this.branches()) return "No overlaps – the branch merges cleanly";
    return "No changes yet";
  });

  protected readonly cardStyle = computed(() => cssText({ "--ui-crc-n": this.roster().length }));

  constructor() {
    this.destroyRef.onDestroy(() => window.clearTimeout(this.closeTimer));
  }

  protected isWorking(agent: WatchAgent): boolean {
    return agent.status !== "done";
  }

  protected initialsOf(agent: WatchAgent): string {
    return initialsOf(agent);
  }

  protected named(agentId: string): WatchAgent | undefined {
    return this.roster().find((agent) => agent.id === agentId);
  }

  protected agentOr(agentId: string): WatchAgent {
    return this.named(agentId) ?? { id: agentId, name: agentId };
  }

  protected statsOf(agentId: string): Stats {
    const touched = this.board().filter((entry) =>
      entry.file.edits.some((edit) => edit.agentId === agentId),
    );
    return {
      files: touched.length,
      conflicts: touched.filter(
        (entry) => entry.state === "conflict" && entry.conflict?.agents.includes(agentId),
      ).length,
      kept: touched.filter((entry) => entry.pick === agentId).length,
    };
  }

  protected cellsOf(entry: BoardEntry): number[] {
    return entry.conflict
      ? entry.conflict.agents
          .map((agentId) => this.roster().findIndex((agent) => agent.id === agentId))
          .filter((at) => at >= 0)
      : [];
  }

  protected linkStyle(cells: number[]): string {
    return cssText({ "--a": Math.min(...cells), "--b": Math.max(...cells) });
  }

  protected editOf(file: CleanFile, agentId: string): Span | undefined {
    return file.edits.find((entry) => entry.agentId === agentId);
  }

  protected roleOf(entry: BoardEntry, agent: WatchAgent): BarRole {
    const edit = this.editOf(entry.file, agent.id);
    if (!edit) return "none";
    const clashing = entry.conflict?.agents.includes(agent.id) ?? false;
    if (entry.pick && clashing) return entry.pick === agent.id ? "kept" : "lost";
    return clashing ? "conflict" : "edit";
  }

  protected writingOf(entry: BoardEntry, agent: WatchAgent): boolean {
    return Boolean(this.editOf(entry.file, agent.id)?.active) && !entry.pick;
  }

  protected tipMeta(entry: BoardEntry, agent: WatchAgent): string | undefined {
    const edit = this.editOf(entry.file, agent.id);
    const clashing = entry.conflict?.agents.includes(agent.id) ?? false;
    const others =
      clashing && !entry.pick
        ? entry
            .conflict!.agents.filter((agentId) => agentId !== agent.id)
            .map((agentId) => this.named(agentId)?.name ?? agentId)
        : [];
    if (!edit?.span && others.length === 0) return undefined;
    const parts: string[] = [];
    if (edit?.span) parts.push(lineRange(edit.span).replace(/^l/, "L"));
    if (others.length > 0) parts.push(`overlaps ${others.join(", ")}`);
    return parts.join(" · ");
  }

  protected summaryOf(file: CleanFile, agentId: string): string | undefined {
    return this.editOf(file, agentId)?.summary;
  }

  protected waySummary(file: CleanFile, agentId: string): string {
    const edit = this.editOf(file, agentId);
    return edit?.summary || (edit?.span ? `Changes ${lineRange(edit.span)}` : "Changes this file");
  }

  protected settle(path: string, agentId: string): void {
    if (this.resolved() === undefined) {
      this.ownPicks.update((current) => ({ ...current, [path]: agentId }));
    }
    this.onResolve.emit({ path, agentId });
    this.focusPath.set(path);
    window.clearTimeout(this.closeTimer);
    this.closeTimer = window.setTimeout(() => this.focusPath.set(null), 700);
  }
}
