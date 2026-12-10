import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Renderer2,
  TemplateRef,
  computed,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import type { AfterViewInit } from "@angular/core";
import { Button as UiButton } from "@ui-sdk/angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-findings/agent-findings.css";

export type FindingStatus = "running" | "done" | "failed" | "waiting";
export type FindingSeverity = "critical" | "warning" | "note";

export interface FindingAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: TemplateRef<unknown>;
  step?: string;
  done: number;
  total: number;
  status?: FindingStatus;
}

export interface Finding {
  id: string;
  agentId: string;
  title: string;
  severity: FindingSeverity;
  location?: string;
  at: number | Date | string;
}

export interface AgentFindingsProps {
  agents: FindingAgent[];
  findings: Finding[];
  title?: string;
  rows?: number;
  now?: number;
  onOpen?: (finding: Finding) => void;
  className?: string;
}

/** The feed is a fixed 40px row stack; the CSS keeps `--ui-afc-row` in sync. */
const ROW = 40;
/** Marks (2 × 10px) + digit gaps (2 × 4px) + the 10px gap between the two totals. */
const FOUND_BASE = 38;

const WORD: Record<FindingSeverity, string> = {
  critical: "Critical",
  warning: "Warning",
  note: "Note",
};

/** The pixel mark fills in more squares the more severe the finding is. */
const MARK_FILL: Record<FindingSeverity, readonly [number, number, number, number]> = {
  critical: [1, 1, 1, 0.6],
  warning: [1, 0.6, 0.6, 0.3],
  note: [0.6, 0.3, 0.3, 0.3],
};

let nextId = 0;

/** Seconds since the finding, as the chunk writes it: now, 12s, 4m, 2h, 3d. */
function atLabel(at: number, now: number): string {
  if (!Number.isFinite(at) || !Number.isFinite(now)) return "";
  const total = Math.max(0, Math.round((now - at) / 1000));
  if (total < 5) return "now";
  if (total < 60) return `${total}s`;
  if (total < 3_600) return `${Math.floor(total / 60)}m`;
  if (total < 86_400) return `${Math.floor(total / 3_600)}h`;
  return `${Math.floor(total / 86_400)}d`;
}

function stampOf(at: Finding["at"]): number {
  if (at instanceof Date) return at.getTime();
  if (typeof at === "number") return at;
  if (typeof at === "string") return Date.parse(at);
  return Number.NaN;
}

function severityOf(value: string): FindingSeverity {
  return value === "critical" || value === "warning" ? value : "note";
}

function countOf(value: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const named = words.filter((word) => /^[\p{L}\p{N}]/u.test(word));
  if (named.length > 0) {
    const picked = named.length > 1 ? [named[0]!, named[named.length - 1]!] : named;
    return picked
      .map((word) => Array.from(word)[0])
      .join("")
      .toUpperCase();
  }
  return words.length > 0 ? (Array.from(words[0]!)[0] ?? "") : "";
}

interface Entry {
  key: string;
  src: Finding;
  id: string;
  agentId: string;
  title: string;
  severity: FindingSeverity;
  location?: string;
  at: number;
}

interface Agent {
  id: string;
  key: string;
  name: string;
  model?: string;
  avatar?: TemplateRef<unknown>;
  step?: string;
  done: number;
  total: number;
  status?: FindingStatus;
}

function entriesOf(findings: Finding[]): Entry[] {
  const seen = new Map<string, number>();
  return (Array.isArray(findings) ? findings : [])
    .filter((item) => item !== null && typeof item === "object")
    .map((item) => {
      const id = item.id;
      const count = seen.get(id) ?? 0;
      seen.set(id, count + 1);
      return {
        key: count > 0 ? `${id}#${count}` : id,
        src: item,
        id,
        agentId: item.agentId,
        title: item.title,
        severity: severityOf(item.severity),
        location: item.location,
        at: stampOf(item.at),
      };
    });
}

function agentsOf(agents: FindingAgent[]): Agent[] {
  const seen = new Map<string, number>();
  return (Array.isArray(agents) ? agents : [])
    .filter((item) => item !== null && typeof item === "object")
    .map((item) => {
      const id = item.id;
      const count = seen.get(id) ?? 0;
      seen.set(id, count + 1);
      const total = countOf(item.total);
      const status =
        item.status === "running" || item.status === "done" || item.status === "failed"
          ? item.status
          : undefined;
      return {
        id,
        key: count > 0 ? `${id}#${count}` : id,
        name: (item.name ?? "").trim() || id || "Agent",
        model: item.model,
        avatar: item.avatar,
        step: item.step,
        total,
        done: Math.min(countOf(item.done), total),
        status,
      };
    });
}

@Component({
  selector: "span[dz-afc-avatar]",
  imports: [NgTemplateOutlet],
  host: {
    class: "ui-afc__avatar",
    "[attr.data-logo]": "show() ? '' : null",
  },
  template: `
    @if (show() && avatar()) {
      <ng-container *ngTemplateOutlet="avatar() ?? null" />
    } @else {
      {{ initials() }}
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class FindingAvatar implements AfterViewInit {
  readonly avatar = input<TemplateRef<unknown>>();
  readonly name = input.required<string>();

  private readonly failed = signal(false);
  protected readonly show = computed(() => this.avatar() !== undefined && !this.failed());
  protected readonly initials = computed(() => initialsOf(this.name()));

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);

  ngAfterViewInit(): void {
    this.renderer.listen(this.host.nativeElement, "error", () => this.failed.set(true), {
      capture: true,
    });
  }
}

@Component({
  selector: "dz-agent-findings",
  imports: [UiButton, FindingAvatar],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      [attr.class]="rootClass()"
      [attr.style]="rootStyle()"
      role="group"
      [attr.aria-labelledby]="titleId"
    >
      <div class="ui-afc__card">
        <header class="ui-afc__bar">
          <span class="ui-afc__spark">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
                fill="currentColor"
              />
              <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
            </svg>
          </span>
          <span class="ui-afc__title" [attr.id]="titleId" [attr.title]="title()">
            {{ title() }}
          </span>
          <span class="ui-afc__progress">{{ progress() }}</span>
          <span class="ui-afc__totals" [attr.aria-label]="totalsLabel()">
            <span data-severity="critical" [attr.data-zero]="critical() === 0 ? 'true' : null">
              <b>{{ fmt(critical()) }}</b>
              critical
            </span>
            <span data-severity="warning" [attr.data-zero]="warnings() === 0 ? 'true' : null">
              <b>{{ fmt(warnings()) }}</b>
              {{ warnings() === 1 ? " warning" : " warnings" }}
            </span>
          </span>
        </header>

        <ul class="ui-afc__agents" aria-label="Agents">
          @if (listed().length === 0) {
            <li class="ui-afc__none">No agents yet</li>
          }
          @for (agent of listed(); track agent.key) {
            @let status = statusOf(agent);
            @let step = stepOf(agent, status);
            @let counts = countsOf(agent.id);
            <li>
              <button
                uiButton
                type="button"
                class="ui-afc__agent"
                [attr.data-status]="status"
                [attr.aria-pressed]="only() === agent.id ? 'true' : 'false'"
                [attr.data-dim]="dimOf(agent) ? '' : null"
                [attr.title]="labelOf(agent)"
                (action)="toggleOnly(agent.id)"
              >
                <span dz-afc-avatar [avatar]="agent.avatar" [name]="agent.name"></span>
                <span class="ui-afc__who">
                  <span class="ui-afc__name" dir="auto">{{ agent.name }}</span>
                  @for (stepText of [step]; track stepText ?? "") {
                    <span class="ui-afc__step" dir="auto" [attr.title]="stepText ?? ''">{{
                      stepText
                    }}</span>
                  }
                </span>
                <span class="ui-afc__track" aria-hidden="true">
                  <span class="ui-afc__fill" [style.width.%]="shareOf(agent)"></span>
                </span>
                <span class="ui-afc__count"> {{ fmt(agent.done) }}/{{ fmt(agent.total) }} </span>
                <span class="ui-afc__found" [attr.aria-label]="foundLabel(counts)">
                  <span
                    data-severity="critical"
                    [attr.data-zero]="counts.crit === 0 ? 'true' : null"
                  >
                    @let crit = markFill("critical");
                    <svg
                      class="ui-afc__mark"
                      data-severity="critical"
                      width="10"
                      height="10"
                      viewBox="0 0 10 10"
                      aria-hidden="true"
                    >
                      <rect
                        x="0"
                        y="0"
                        width="4.5"
                        height="4.5"
                        rx="1"
                        fill="currentColor"
                        [attr.opacity]="crit[0]"
                      />
                      <rect
                        x="5.5"
                        y="0"
                        width="4.5"
                        height="4.5"
                        rx="1"
                        fill="currentColor"
                        [attr.opacity]="crit[1]"
                      />
                      <rect
                        x="0"
                        y="5.5"
                        width="4.5"
                        height="4.5"
                        rx="1"
                        fill="currentColor"
                        [attr.opacity]="crit[2]"
                      />
                      <rect
                        x="5.5"
                        y="5.5"
                        width="4.5"
                        height="4.5"
                        rx="1"
                        fill="currentColor"
                        [attr.opacity]="crit[3]"
                      />
                    </svg>
                    <b>{{ counts.crit > 999 ? "999+" : fmt(counts.crit) }}</b>
                  </span>
                  <span
                    data-severity="warning"
                    [attr.data-zero]="counts.warn === 0 ? 'true' : null"
                  >
                    @let warn = markFill("warning");
                    <svg
                      class="ui-afc__mark"
                      data-severity="warning"
                      width="10"
                      height="10"
                      viewBox="0 0 10 10"
                      aria-hidden="true"
                    >
                      <rect
                        x="0"
                        y="0"
                        width="4.5"
                        height="4.5"
                        rx="1"
                        fill="currentColor"
                        [attr.opacity]="warn[0]"
                      />
                      <rect
                        x="5.5"
                        y="0"
                        width="4.5"
                        height="4.5"
                        rx="1"
                        fill="currentColor"
                        [attr.opacity]="warn[1]"
                      />
                      <rect
                        x="0"
                        y="5.5"
                        width="4.5"
                        height="4.5"
                        rx="1"
                        fill="currentColor"
                        [attr.opacity]="warn[2]"
                      />
                      <rect
                        x="5.5"
                        y="5.5"
                        width="4.5"
                        height="4.5"
                        rx="1"
                        fill="currentColor"
                        [attr.opacity]="warn[3]"
                      />
                    </svg>
                    <b>{{ counts.warn > 999 ? "999+" : fmt(counts.warn) }}</b>
                  </span>
                </span>
              </button>
            </li>
          }
        </ul>

        <div class="ui-afc__feed-head">
          <span class="ui-afc__label">Latest findings</span>
          @if (filteredAgent()) {
            <button
              uiButton
              type="button"
              class="ui-afc__chip"
              [attr.aria-label]="'Show all agents (now only ' + filteredAgent()!.name + ')'"
              [attr.title]="filteredAgent()!.name"
              (action)="only.set(null)"
            >
              <span class="ui-afc__chip-name">{{ filteredAgent()!.name }}</span>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path
                  d="M2.5 2.5l5 5M7.5 2.5l-5 5"
                  stroke="currentColor"
                  stroke-width="1.4"
                  stroke-linecap="round"
                />
              </svg>
            </button>
          }
        </div>

        <ol class="ui-afc__feed" aria-live="polite" [attr.style]="feedStyle()">
          @if (feed().length === 0) {
            <li class="ui-afc__empty">Nothing found yet</li>
          }
          @for (item of feed(); track item.key; let index = $index) {
            @let out = index >= shownRows();
            @let agent = agentOf(item.agentId);
            <li
              class="ui-afc__slot"
              [attr.data-out]="out ? '' : null"
              [attr.aria-hidden]="out ? 'true' : null"
              [attr.style]="slotStyle(index)"
            >
              <button
                uiButton
                type="button"
                class="ui-afc__finding"
                [tabindex]="out ? -1 : 0"
                (action)="onOpen.emit(item.src)"
              >
                <span class="ui-afc__in">
                  @let fill = markFill(item.severity);
                  <svg
                    class="ui-afc__mark"
                    [attr.data-severity]="item.severity"
                    width="10"
                    height="10"
                    viewBox="0 0 10 10"
                    aria-hidden="true"
                  >
                    <rect
                      x="0"
                      y="0"
                      width="4.5"
                      height="4.5"
                      rx="1"
                      fill="currentColor"
                      [attr.opacity]="fill[0]"
                    />
                    <rect
                      x="5.5"
                      y="0"
                      width="4.5"
                      height="4.5"
                      rx="1"
                      fill="currentColor"
                      [attr.opacity]="fill[1]"
                    />
                    <rect
                      x="0"
                      y="5.5"
                      width="4.5"
                      height="4.5"
                      rx="1"
                      fill="currentColor"
                      [attr.opacity]="fill[2]"
                    />
                    <rect
                      x="5.5"
                      y="5.5"
                      width="4.5"
                      height="4.5"
                      rx="1"
                      fill="currentColor"
                      [attr.opacity]="fill[3]"
                    />
                  </svg>
                  <span class="ui-afc__sr">{{ WORD[item.severity] }}: </span>
                  <span class="ui-afc__ftitle" dir="auto" [attr.title]="item.title">{{
                    item.title
                  }}</span>
                  <span class="ui-afc__meta" [attr.title]="metaTitle(agent, item)">
                    @if (agent) {
                      <span class="ui-afc__who-name">{{ agent.name }}</span>
                    }
                    @if (agent && item.location) {
                      <span class="ui-afc__dot">·</span>
                    }
                    @if (item.location) {
                      <code>{{ item.location }}</code>
                    }
                  </span>
                  <span class="ui-afc__time">{{ atLabelOf(item.at) }}</span>
                </span>
              </button>
            </li>
          }
        </ol>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentFindings {
  readonly agents = input.required<FindingAgent[]>();
  readonly findings = input.required<Finding[]>();
  readonly title = input("Verification");
  readonly rows = input(4);
  readonly now = input<number>();
  readonly className = input("");

  readonly onOpen = output<Finding>();

  protected readonly titleId = `dz-agent-findings-${nextId++}`;
  protected readonly WORD = WORD;
  protected readonly only = signal<string | null>(null);
  private readonly clock = useNow(() => this.now() === undefined, this.now, 5_000);

  protected readonly listed = computed(() => agentsOf(this.agents()));
  protected readonly found = computed(() => entriesOf(this.findings()));
  protected readonly shownRows = computed(() => {
    const rows = this.rows();
    return typeof rows === "number" && Number.isFinite(rows) && rows >= 1 ? Math.floor(rows) : 4;
  });

  private readonly agentById = computed(
    () => new Map(this.listed().map((agent) => [agent.id, agent])),
  );

  protected readonly scored = computed(() =>
    this.found()
      .map((item) => ({ ...item, at: Number.isFinite(item.at) ? item.at : -Infinity }))
      .toSorted((left, right) => (right.at > left.at ? 1 : right.at < left.at ? -1 : 0)),
  );

  protected readonly filtered = computed(() => {
    const only = this.only();
    return only === null ? this.scored() : this.scored().filter((item) => item.agentId === only);
  });

  protected readonly feed = computed(() => this.filtered().slice(0, this.shownRows() + 1));

  protected readonly doneChecks = computed(() =>
    this.listed().reduce((sum, agent) => sum + agent.done, 0),
  );
  protected readonly totalChecks = computed(() =>
    this.listed().reduce((sum, agent) => sum + agent.total, 0),
  );
  protected readonly critical = computed(
    () => this.found().filter((item) => item.severity === "critical").length,
  );
  protected readonly warnings = computed(
    () => this.found().filter((item) => item.severity === "warning").length,
  );

  private readonly foundByAgent = computed(() => {
    const map = new Map<string, { crit: number; warn: number }>();
    for (const item of this.found()) {
      if (item.severity === "note") continue;
      const counts = map.get(item.agentId) ?? { crit: 0, warn: 0 };
      if (item.severity === "critical") counts.crit += 1;
      else counts.warn += 1;
      map.set(item.agentId, counts);
    }
    return map;
  });

  protected readonly countChars = computed(() =>
    this.listed().reduce(
      (widest, agent) =>
        Math.max(widest, `${formatCount(agent.done)}/${formatCount(agent.total)}`.length),
      1,
    ),
  );

  protected readonly foundChars = computed(() =>
    Math.max(
      1,
      ...this.listed().map((agent) => {
        const counts = this.foundByAgent().get(agent.id) ?? { crit: 0, warn: 0 };
        return Math.max(String(counts.crit).length, String(counts.warn).length);
      }),
    ),
  );

  protected readonly rootStyle = computed(() =>
    cssText({
      "--ui-afc-rows": this.shownRows(),
      "--ui-afc-count-w": `${this.countChars()}ch`,
      "--ui-afc-found-w": `calc(${FOUND_BASE}px + ${this.foundChars() * 2}ch)`,
    }),
  );

  protected readonly filteredAgent = computed(() => {
    const only = this.only();
    return only === null ? null : (this.agentById().get(only) ?? null);
  });

  protected rootClass(): string {
    return cn("ui-afc", this.className());
  }

  protected fmt(value: number): string {
    return formatCount(value);
  }

  protected progress(): string {
    const total = this.totalChecks();
    return total > 0
      ? `${formatCount(this.doneChecks())} of ${formatCount(total)} ${
          total === 1 ? "check" : "checks"
        }`
      : "";
  }

  protected totalsLabel(): string {
    return `${formatCount(this.critical())} critical, ${formatCount(this.warnings())} ${
      this.warnings() === 1 ? "warning" : "warnings"
    }`;
  }

  protected foundLabel(counts: { crit: number; warn: number }): string {
    return `${formatCount(counts.crit)} critical, ${formatCount(counts.warn)} ${
      counts.warn === 1 ? "warning" : "warnings"
    }`;
  }

  protected countsOf(id: string): { crit: number; warn: number } {
    return this.foundByAgent().get(id) ?? { crit: 0, warn: 0 };
  }

  protected markFill(severity: FindingSeverity): readonly [number, number, number, number] {
    return MARK_FILL[severity];
  }

  protected statusOf(agent: Agent): FindingStatus {
    return agent.status ? agent.status : agent.done >= agent.total ? "done" : "running";
  }

  protected stepOf(agent: Agent, status: FindingStatus): string | undefined {
    return status === "done" ? "All checks done" : status === "failed" ? "Stopped" : agent.step;
  }

  protected shareOf(agent: Agent): number {
    return agent.total > 0 ? Math.min(100, (agent.done / agent.total) * 100) : 0;
  }

  protected dimOf(agent: Agent): boolean {
    const only = this.only();
    return only !== null && only !== agent.id;
  }

  protected labelOf(agent: Agent): string {
    return agent.model ? `${agent.name} · ${agent.model}` : agent.name;
  }

  protected toggleOnly(id: string): void {
    this.only.update((current) => (current === id ? null : id));
  }

  protected agentOf(id: string): Agent | undefined {
    return this.agentById().get(id);
  }

  protected metaTitle(agent: Agent | undefined, item: Entry): string | undefined {
    return [agent?.name, item.location].filter(Boolean).join(" · ") || undefined;
  }

  protected atLabelOf(at: number): string {
    return atLabel(at, this.clock());
  }

  protected feedStyle(): string {
    return cssText({
      "--ui-afc-shown": Math.max(1, Math.min(this.feed().length, this.shownRows())),
    });
  }

  protected slotStyle(index: number): string {
    return cssText({ transform: `translateY(${index * ROW}px)` });
  }
}
