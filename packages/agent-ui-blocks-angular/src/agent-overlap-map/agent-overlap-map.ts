import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-overlap-map/agent-overlap-map.css";
import { cssText } from "../lib/css";

export type OverlapSeverity = "high" | "medium" | "low";

export interface OverlapPerson {
  id: string;
  name: string;
  note?: string;
}

export interface OverlapSide {
  personId: string;
  agentName: string;
  harness?: string;
}

export interface OverlapConflict {
  id: string;
  label: string;
  title: string;
  severity: OverlapSeverity;
  sides: OverlapSide[];
}

export interface OverlapHarness {
  name?: string;
  logo?: TemplateRef<unknown>;
}

export interface AgentOverlapMapProps {
  people: OverlapPerson[];
  conflicts: OverlapConflict[];
  harnesses?: Record<string, OverlapHarness>;
  selectedConflictId?: string | null;
  selectedPersonId?: string | null;
  highlightedConflictId?: string | null;
  onSelectConflict?: (id: string | null) => void;
  onSelectPerson?: (id: string | null) => void;
  onHighlightConflict?: (id: string | null) => void;
  height?: number;
  title?: string;
  className?: string;
}

const SEVERITY_WORD: Record<OverlapSeverity, string> = {
  high: "Needs a decision",
  medium: "Heads-up",
  low: "Minor",
};

const NO_HARNESSES: Record<string, OverlapHarness> = {};
const FALLBACK_WIDTH = 640;
const AGENT_ROW = 44;
const BADGE_ROW = 40;
const PAD = 34;
const COLUMN = 196;

const MARK_COLOR = [
  "rgba(166, 81, 240, 0.85)",
  "var(--ui-aomc-agent)",
  "rgba(238, 62, 158, 0.78)",
  "rgba(166, 81, 240, 0.85)",
  "rgba(95, 200, 138, 0.8)",
  "rgba(242, 138, 46, 0.82)",
  "rgba(20, 179, 240, 0.8)",
  "rgba(20, 179, 240, 0.8)",
  "var(--ui-aomc-agent)",
];

interface AgentEntry {
  key: string;
  person: OverlapPerson;
  agentName: string;
  harness?: OverlapHarness;
  conflicts: OverlapConflict[];
}

const CELL_DELAY = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const DOT_SLOTS = CELL_DELAY.map((delay, slot) => ({ slot, delay }));

/** Nine cells lit in a pattern derived from the agent, so people stay recognisable. */
function markPattern(seed: string): boolean[] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return Array.from({ length: 9 }, (_, index) => ((hash >>> (index * 3)) & 7) > 2);
}

function firstWord(name: string): string {
  for (const word of name.trim().split(/\s+/)) {
    if (/\p{L}/u.test(word)) return word;
  }
  return name.trim();
}

function severityOf(conflicts: OverlapConflict[]): OverlapSeverity {
  if (conflicts.some((entry) => entry.severity === "high")) return "high";
  if (conflicts.some((entry) => entry.severity === "medium")) return "medium";
  return "low";
}

interface DrawerSpot {
  top: number;
  up: boolean;
}

@Component({
  selector: "dz-agent-overlap-map",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section #root [attr.class]="rootClass()" [attr.aria-label]="title()">
      <div class="ui-aomc__head">
        <span class="ui-aomc__title">
          <b>{{ title() }}</b>
          <span class="ui-aomc__count">{{ shown().length }}</span>
        </span>
        @if (shown().length > 0) {
          <ul class="ui-aomc__legend" aria-label="Severity">
            <li>
              <i class="ui-aomc__dot" data-severity="high" aria-hidden="true"></i>
              {{ severityWord.high }}
            </li>
            <li>
              <i class="ui-aomc__dot" data-severity="medium" aria-hidden="true"></i>
              {{ severityWord.medium }}
            </li>
            <li>
              <i class="ui-aomc__dot" data-severity="low" aria-hidden="true"></i>
              {{ severityWord.low }}
            </li>
          </ul>
        }
      </div>

      @if (shown().length === 0) {
        <p class="ui-aomc__empty">No overlaps right now – everyone’s agents are in sync</p>
      } @else {
        <div
          #map
          class="ui-aomc__map"
          [attr.data-narrow]="narrow() ? '' : null"
          [attr.data-lit]="mapLit() ? '' : null"
          [attr.style]="mapStyle()"
        >
          <svg
            class="ui-aomc__lines"
            [attr.width]="width()"
            [attr.height]="mapHeight()"
            [attr.viewBox]="'0 0 ' + width() + ' ' + mapHeight()"
            aria-hidden="true"
          >
            @for (conflict of shown(); track conflict.id; let badgeIndex = $index) {
              @for (side of conflict.sides; track side.personId + ":" + side.agentName) {
                @if (linePath(conflict, badgeIndex, side); as line) {
                  <path
                    class="ui-aomc__line"
                    [attr.data-severity]="conflict.severity"
                    [attr.data-lit]="line.lit ? '' : null"
                    [attr.pathLength]="conflict.severity === 'low' ? null : 1"
                    [attr.d]="line.d"
                  />
                }
              }
            }
          </svg>

          @for (agent of agents(); track agent.key; let index = $index) {
            <button
              type="button"
              [attr.class]="'ui-aomc__agent'"
              [attr.data-key]="'a:' + agent.person.id + agent.agentName"
              [attr.data-side]="leftAgents().includes(agent) ? 'left' : 'right'"
              [attr.data-lit]="near(agent) ? '' : null"
              [attr.data-near]="near(agent) ? '' : null"
              [attr.aria-expanded]="selectedAgent()?.key === agent.key"
              [attr.aria-label]="agentLabel(agent)"
              [attr.style]="agentStyle(agent, index)"
              (mouseenter)="hoverPerson.set(agent.person.id)"
              (mouseleave)="hoverPerson.set(null)"
              (focus)="hoverPerson.set(agent.person.id)"
              (blur)="hoverPerson.set(null)"
              (click)="pickAgent(agent, $event)"
            >
              <span
                class="ui-aomc__mark"
                aria-hidden="true"
                [attr.data-busy]="near(agent) ? '' : null"
              >
                @for (slot of dotSlots; track slot.slot) {
                  <i
                    [attr.data-on]="patternOf(agent.key)[slot.slot] ? '' : null"
                    [attr.style]="dotStyle(slot.delay)"
                  ></i>
                }
              </span>
              <span class="ui-aomc__who" dir="auto">{{ firstWordOf(agent.person.name) }}</span>
              <span class="ui-aomc__tool">
                @if (agent.harness?.logo; as logo) {
                  <span class="ui-aomc__logo">
                    <ng-container *ngTemplateOutlet="logo" />
                  </span>
                }
                <span dir="auto">{{ agent.harness?.name ?? agent.agentName }}</span>
              </span>
            </button>
          }

          @for (conflict of shown(); track conflict.id; let index = $index) {
            <button
              type="button"
              class="ui-aomc__badge"
              [attr.data-key]="'c:' + conflict.id"
              [attr.data-severity]="conflict.severity"
              [attr.data-end]="narrow() ? '' : null"
              [attr.data-lit]="badgeLit(conflict) ? '' : null"
              [attr.aria-expanded]="selectedConflict() === conflict.id"
              [attr.aria-label]="conflict.label + ' – ' + conflict.title"
              [attr.style]="badgeStyle(index)"
              (mouseenter)="point(conflict.id)"
              (mouseleave)="point(null)"
              (focus)="point(conflict.id)"
              (blur)="point(null)"
              (click)="
                pickConflict(selectedConflict() === conflict.id ? null : conflict.id, $event)
              "
            >
              <span dir="auto">{{ conflict.label }}</span>
            </button>
          }

          @if (selectedConflictEntry(); as entry) {
            <div
              class="ui-aomc__pop"
              [attr.data-up]="conflictSpot(entry).up ? '' : null"
              [attr.style]="
                drawerStyle(narrow() ? width() - 248 : width() / 2, conflictSpot(entry).top)
              "
              role="dialog"
              [attr.aria-label]="entry.label + ' details'"
            >
              <div class="ui-aomc__pop-head">
                <span class="ui-aomc__chip" [attr.data-severity]="entry.severity">
                  {{ entry.label }}
                </span>
                <span class="ui-aomc__pop-sev">{{ severityWord[entry.severity] }}</span>
              </div>
              <p class="ui-aomc__pop-text ui-aomc__pop-text--ink">{{ entry.title }}</p>
              <ul class="ui-aomc__pop-list ui-aomc__pop-list--agents">
                @for (side of entry.sides; track side.personId + ":" + side.agentName) {
                  <li>
                    <b>{{ personName(side.personId) }}</b>
                    <span class="ui-aomc__tool">
                      @if (harnessOf(side)?.logo; as logo) {
                        <span class="ui-aomc__logo">
                          <ng-container *ngTemplateOutlet="logo" />
                        </span>
                      }
                      <span dir="auto">{{ harnessName(side) ?? side.agentName }}</span>
                    </span>
                  </li>
                }
              </ul>
            </div>
          }

          @if (selectedAgent(); as agent) {
            <div
              class="ui-aomc__pop"
              [attr.data-up]="agentSpot(agent).up ? '' : null"
              [attr.style]="agentDrawerStyle(agent)"
              role="dialog"
              [attr.aria-label]="agent.person.name + '’s ' + agent.agentName"
            >
              <div class="ui-aomc__pop-head">
                <span class="ui-aomc__mark" aria-hidden="true">
                  @for (slot of dotSlots; track slot.slot) {
                    <i [attr.data-on]="patternOf(agent.key)[slot.slot] ? '' : null"></i>
                  }
                </span>
                <span class="ui-aomc__pop-name">
                  <b>{{ agent.person.name }}</b>
                  <span class="ui-aomc__tool">
                    @if (agent.harness?.logo; as logo) {
                      <span class="ui-aomc__logo">
                        <ng-container *ngTemplateOutlet="logo" />
                      </span>
                    }
                    <span dir="auto">{{ agent.harness?.name ?? agent.agentName }}</span>
                  </span>
                </span>
                <span class="ui-aomc__chip" [attr.data-severity]="severityOf(agent.conflicts)">
                  {{ agent.conflicts.length }} overlap{{ agent.conflicts.length === 1 ? "" : "s" }}
                </span>
              </div>
              @if (agent.person.note) {
                <p class="ui-aomc__pop-text">{{ agent.person.note }}</p>
              }
              <ul class="ui-aomc__pop-list">
                @for (conflict of agent.conflicts; track conflict.id) {
                  <li>
                    <span class="ui-aomc__chip" [attr.data-severity]="conflict.severity">
                      {{ conflict.label }}
                    </span>
                    <span dir="auto">{{ conflict.title }}</span>
                  </li>
                }
              </ul>
            </div>
          }
        </div>
      }

      @if (inSync().length > 0) {
        <p class="ui-aomc__sync">
          <span class="ui-aomc__mark" data-full="" aria-hidden="true">
            @for (slot of dotSlots; track slot.slot) {
              <i data-on="" [attr.style]="dotStyle(slot.delay)"></i>
            }
          </span>
          <span>{{ syncNames() }} {{ inSync().length === 1 ? "is" : "are" }} in sync</span>
        </p>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentOverlapMap {
  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  private readonly mapRef = viewChild<ElementRef<HTMLDivElement>>("map");

  readonly people = input.required<OverlapPerson[]>();
  readonly conflicts = input.required<OverlapConflict[]>();
  readonly harnesses = input<Record<string, OverlapHarness>>(NO_HARNESSES);
  readonly selectedConflictId = input<string | null>();
  readonly selectedPersonId = input<string | null>();
  readonly highlightedConflictId = input<string | null>();
  readonly height = input<number>();
  readonly title = input("Agent overlaps");
  readonly className = input("");

  readonly onSelectConflict = output<string | null>();
  readonly onSelectPerson = output<string | null>();
  readonly onHighlightConflict = output<string | null>();

  protected readonly openConflict = signal<string | null>(null);
  protected readonly openPerson = signal<string | null>(null);
  protected readonly hoverConflict = signal<string | null>(null);
  protected readonly hoverPerson = signal<string | null>(null);
  protected readonly mapWidth = signal(0);

  protected readonly severityWord = SEVERITY_WORD;
  protected readonly dotSlots = DOT_SLOTS;

  protected readonly rootClass = computed(() => cn("ui-aomc", this.className()));

  private opener: HTMLElement | null = null;

  protected readonly personById = computed(
    () => new Map(this.people().map((entry) => [entry.id, entry])),
  );

  protected readonly shown = computed(() =>
    this.conflicts().flatMap((conflict) => {
      const seen = new Set<string>();
      const sides = conflict.sides.filter((side) => {
        if (!this.personById().has(side.personId)) return false;
        const key = `${side.personId}:${side.agentName}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return sides.length === 0 ? [] : [{ ...conflict, sides }];
    }),
  );

  protected readonly agents = computed<AgentEntry[]>(() => {
    const out: AgentEntry[] = [];
    for (const person of this.people()) {
      const names = new Set<string>();
      for (const conflict of this.shown()) {
        for (const side of conflict.sides) {
          if (side.personId === person.id) names.add(side.agentName);
        }
      }
      for (const agentName of [...names].toSorted((left, right) => left.localeCompare(right))) {
        const involved = this.shown().filter((conflict) =>
          conflict.sides.some(
            (side) => side.personId === person.id && side.agentName === agentName,
          ),
        );
        const harnessKey = this.shown()
          .flatMap((conflict) => conflict.sides)
          .find((side) => side.personId === person.id && side.agentName === agentName)?.harness;
        out.push({
          key: `${person.id}:${agentName}`,
          person,
          agentName,
          harness: harnessKey === undefined ? undefined : this.harnesses()[harnessKey],
          conflicts: involved,
        });
      }
    }
    return out;
  });

  protected readonly inSync = computed(() =>
    this.people().filter(
      (person) =>
        !this.shown().some((conflict) =>
          conflict.sides.some((side) => side.personId === person.id),
        ),
    ),
  );

  protected readonly selectedConflict = computed(() => {
    const given = this.selectedConflictId();
    return given === undefined ? this.openConflict() : given;
  });

  protected readonly selectedPerson = computed(() => {
    const given = this.selectedPersonId();
    return given === undefined ? this.openPerson() : given;
  });

  protected readonly litConflict = computed(() => {
    const given = this.highlightedConflictId();
    return given === undefined ? this.hoverConflict() : given;
  });

  protected readonly width = computed(() => this.mapWidth() || FALLBACK_WIDTH);
  protected readonly narrow = computed(() => this.width() > 0 && this.width() < 560);

  protected readonly leftAgents = computed(() =>
    this.narrow() ? this.agents() : this.agents().slice(0, Math.ceil(this.agents().length / 2)),
  );

  protected readonly rightAgents = computed(() =>
    this.narrow() ? [] : this.agents().slice(Math.ceil(this.agents().length / 2)),
  );

  protected readonly columns = computed(() =>
    Math.max(this.leftAgents().length, this.rightAgents().length),
  );

  protected readonly mapHeight = computed(() =>
    Math.max(
      this.height() ?? 0,
      this.shown().length > 0 ? (this.shown().length - 1) * BADGE_ROW + PAD * 2 : 0,
      this.columns() > 0 ? (this.columns() - 1) * AGENT_ROW + PAD * 2 : 0,
    ),
  );

  protected readonly mapLit = computed(
    () => this.litConflict() !== null || this.hoverPerson() !== null,
  );

  protected readonly selectedConflictEntry = computed(() => {
    const id = this.selectedConflict();
    return id === null || id === undefined
      ? undefined
      : this.shown().find((entry) => entry.id === id);
  });

  protected readonly selectedAgent = computed(() => {
    const id = this.selectedPerson();
    return id === null || id === undefined
      ? undefined
      : this.agents().find((entry) => entry.person.id === id);
  });

  protected readonly syncNames = computed(() =>
    this.inSync()
      .map((person) => person.name)
      .join(", "),
  );

  constructor() {
    effect((onCleanup) => {
      const node = this.mapRef()?.nativeElement;
      if (!node || typeof ResizeObserver === "undefined") return undefined;
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) this.mapWidth.set(entry.contentRect.width);
      });
      observer.observe(node);
      this.mapWidth.set(node.clientWidth);
      onCleanup(() => observer.disconnect());
    });

    effect((onCleanup) => {
      if (this.selectedConflict() === null && this.selectedPerson() === null) return;
      const onKey = (event: KeyboardEvent): void => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        this.closeAll();
        this.opener?.focus();
      };
      const onDown = (event: PointerEvent): void => {
        const target = event.target;
        if (target instanceof Node && this.rootRef()?.nativeElement.contains(target)) return;
        this.closeAll();
      };
      document.addEventListener("keydown", onKey);
      document.addEventListener("pointerdown", onDown);
      onCleanup(() => {
        document.removeEventListener("keydown", onKey);
        document.removeEventListener("pointerdown", onDown);
      });
    });
  }

  protected badgeTop(index: number): number {
    return this.mapHeight() / 2 + (index - (this.shown().length - 1) / 2) * BADGE_ROW;
  }

  protected agentTop(index: number, count: number): number {
    return this.mapHeight() / 2 + (index - (count - 1) / 2) * AGENT_ROW;
  }

  protected patternOf(seed: string): boolean[] {
    return markPattern(seed);
  }

  protected firstWordOf(name: string): string {
    return firstWord(name);
  }

  protected severityOf(conflicts: OverlapConflict[]): OverlapSeverity {
    return severityOf(conflicts);
  }

  protected dotStyle(delay: number): string {
    return cssText({ animationDelay: `${delay}ms` });
  }

  protected mapStyle(): string {
    return cssText({ height: `${this.mapHeight()}px` });
  }

  protected agentStyle(agent: AgentEntry, index: number): string {
    const left = this.leftAgents().includes(agent);
    return cssText({
      left: `${left ? 0 : this.width() - COLUMN}px`,
      top: `${this.agentTop(
        left ? this.leftAgents().indexOf(agent) : this.rightAgents().indexOf(agent),
        left ? this.leftAgents().length : this.rightAgents().length,
      )}px`,
      width: `${COLUMN}px`,
      "--ui-aomc-m": MARK_COLOR[index % MARK_COLOR.length] ?? "var(--ui-aomc-agent)",
      animationDelay: `${index * 40}ms`,
    });
  }

  protected badgeStyle(index: number): string {
    const narrow = this.narrow();
    return cssText({
      left: narrow ? undefined : `${this.width() / 2}px`,
      right: narrow ? "0px" : undefined,
      top: `${this.badgeTop(index)}px`,
      maxWidth: "180px",
      animationDelay: `${160 + index * 50}ms`,
    });
  }

  protected agentLabel(agent: AgentEntry): string {
    return `${agent.person.name}’s ${agent.agentName}, ${agent.conflicts.length} overlap${
      agent.conflicts.length === 1 ? "" : "s"
    }`;
  }

  protected near(agent: AgentEntry): boolean {
    const selectedConflict = this.selectedConflictEntry();
    if (selectedConflict) {
      return selectedConflict.sides.some(
        (side) => side.personId === agent.person.id && side.agentName === agent.agentName,
      );
    }
    if (this.selectedPerson() !== null) return agent.person.id === this.selectedPerson();
    if (this.litConflict() !== null) {
      const entry = this.shown().find((conflict) => conflict.id === this.litConflict());
      return (
        entry?.sides.some(
          (side) => side.personId === agent.person.id && side.agentName === agent.agentName,
        ) ?? false
      );
    }
    if (this.hoverPerson() !== null) return agent.person.id === this.hoverPerson();
    return false;
  }

  protected badgeLit(conflict: OverlapConflict): boolean {
    return (
      this.litConflict() === conflict.id ||
      (this.hoverPerson() !== null &&
        conflict.sides.some((side) => side.personId === this.hoverPerson()))
    );
  }

  protected linePath(
    conflict: OverlapConflict,
    badgeIndex: number,
    side: OverlapSide,
  ): { d: string; lit: boolean } | null {
    const agent = this.agents().find(
      (entry) => entry.person.id === side.personId && entry.agentName === side.agentName,
    );
    if (!agent) return null;
    const left = this.leftAgents().includes(agent);
    const index = left ? this.leftAgents().indexOf(agent) : this.rightAgents().indexOf(agent);
    const count = left ? this.leftAgents().length : this.rightAgents().length;
    const startY = this.agentTop(index, count);
    const startX = this.narrow() ? COLUMN : left ? COLUMN : this.width() - COLUMN;
    const targetY = this.badgeTop(badgeIndex);
    const targetX = this.narrow() ? this.width() - 8 : this.width() / 2;
    const reach = targetX - startX;
    const bend = Math.abs(reach) * 0.55;
    const lit = this.litConflict() === conflict.id || this.hoverPerson() === agent.person.id;
    return {
      d: `M${startX} ${startY} C${startX + Math.sign(reach) * bend} ${startY} ${
        targetX - Math.sign(reach) * bend
      } ${targetY} ${targetX} ${targetY}`,
      lit,
    };
  }

  protected conflictSpot(entry: OverlapConflict): DrawerSpot {
    return this.drawerTop(this.badgeTop(this.shown().indexOf(entry)), 150);
  }

  protected drawerTop(anchor: number, minHeight: number): DrawerSpot {
    const below = anchor + 16;
    const up = below + minHeight > this.mapHeight();
    return { top: up ? anchor - 16 : below, up };
  }

  protected drawerStyle(left: number, top: number): string {
    return cssText({
      left: `${Math.max(6, Math.min(left, Math.max(6, this.width() - 246)))}px`,
      top: `${top}px`,
      maxWidth: "240px",
    });
  }

  protected agentSpot(agent: AgentEntry): DrawerSpot {
    const anchor =
      this.mapHeight() / 2 +
      (this.agents().indexOf(agent) - (this.agents().length - 1) / 2) * AGENT_ROW;
    const up = anchor + 150 > this.mapHeight();
    return { top: up ? anchor - 16 : anchor + 16, up };
  }

  protected agentDrawerStyle(agent: AgentEntry): string {
    const narrow = this.narrow();
    const side = this.leftAgents().includes(agent) ? "left" : "right";
    const left = narrow ? 8 : side === "left" ? COLUMN + 8 : this.width() - COLUMN - 248;
    return this.drawerStyle(left, this.agentSpot(agent).top);
  }

  protected personName(id: string): string {
    return this.personById().get(id)?.name ?? id;
  }

  protected harnessOf(side: OverlapSide): OverlapHarness | undefined {
    return side.harness === undefined ? undefined : this.harnesses()[side.harness];
  }

  protected harnessName(side: OverlapSide): string | undefined {
    return this.harnessOf(side)?.name;
  }

  protected pickConflict(id: string | null, event?: Event): void {
    if (event) this.opener = event.currentTarget as HTMLElement;
    if (this.selectedConflictId() === undefined) this.openConflict.set(id);
    if (id !== null) {
      if (this.selectedPersonId() === undefined) this.openPerson.set(null);
      this.onSelectPerson.emit(null);
    }
    this.onSelectConflict.emit(id);
  }

  protected pickPerson(id: string | null, event?: Event): void {
    if (event) this.opener = event.currentTarget as HTMLElement;
    if (this.selectedPersonId() === undefined) this.openPerson.set(id);
    if (id !== null) {
      if (this.selectedConflictId() === undefined) this.openConflict.set(null);
      this.onSelectConflict.emit(null);
    }
    this.onSelectPerson.emit(id);
  }

  protected pickAgent(agent: AgentEntry, event: Event): void {
    this.opener = event.currentTarget as HTMLElement;
    this.pickPerson(this.selectedAgent()?.key === agent.key ? null : agent.person.id);
  }

  protected point(id: string | null): void {
    if (this.highlightedConflictId() === undefined) this.hoverConflict.set(id);
    this.onHighlightConflict.emit(id);
  }

  protected closeAll(): void {
    if (this.selectedConflictId() === undefined) this.openConflict.set(null);
    if (this.selectedPersonId() === undefined) this.openPerson.set(null);
    this.onSelectConflict.emit(null);
    this.onSelectPerson.emit(null);
  }
}
