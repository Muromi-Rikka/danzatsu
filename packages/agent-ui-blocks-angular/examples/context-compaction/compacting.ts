import type { AfterViewInit } from "@angular/core";
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  ViewChild,
  effect,
  signal,
} from "@angular/core";
import { ContextCompaction } from "@danzatsu/agent-ui-blocks-angular/context-compaction";
import type { ContextEntry } from "@danzatsu/agent-ui-blocks-angular/context-compaction";

const LIMIT = 200_000;

function merge(list: ContextEntry[], ids: string[]): ContextEntry[] {
  const replaced = list.filter((entry) => ids.includes(entry.id));
  const at = list.findIndex((entry) => ids.includes(entry.id));
  if (at < 0 || replaced.length === 0) return list;
  const before = replaced.reduce((sum, entry) => sum + entry.tokens, 0);
  const summary: ContextEntry = {
    id: `sum-${replaced[0]?.id ?? at}`,
    kind: "summary",
    label: "Summary – bug found and fixed, all tests pass",
    tokens: Math.max(1200, Math.round(before * 0.03)),
    before,
    count: replaced.length,
    replaces: ids,
  };
  return [
    ...list.slice(0, at).filter((entry) => !ids.includes(entry.id)),
    summary,
    ...list.slice(at).filter((entry) => !ids.includes(entry.id)),
  ];
}

@Component({
  selector: "dz-example",
  imports: [ContextCompaction],
  template: `
    <dz-context-compaction
      [entries]="entries()"
      [limit]="limit"
      [threshold]="threshold"
      [compacting]="compacting()"
      title="Fix the cart total"
      model="Qwen 4 Pro"
      (onCompact)="startCompacting()"
    />

    <ng-template #github>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#24292f" />
        <path d="M7.5 8.5l4 3 4-3" stroke="#fff" stroke-width="1.5" fill="none" />
      </svg>
    </ng-template>
    <ng-template #linear>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 14l7 7L21 3" stroke="#5E6AD2" stroke-width="3" fill="none" />
      </svg>
    </ng-template>
    <ng-template #vercel>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l10 18H2z" fill="#111" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example implements AfterViewInit {
  @ViewChild("github", { read: TemplateRef }) protected github?: TemplateRef<unknown>;
  @ViewChild("linear", { read: TemplateRef }) protected linear?: TemplateRef<unknown>;
  @ViewChild("vercel", { read: TemplateRef }) protected vercel?: TemplateRef<unknown>;

  protected readonly limit = LIMIT;
  protected readonly threshold = 0.8;
  protected readonly entries = signal<ContextEntry[]>(this.all());
  protected readonly compacting = signal<string[]>([]);

  private readonly stage = signal<"fresh" | "merged" | "tail">("fresh");
  private readonly started = signal(false);

  constructor() {
    effect((onCleanup) => {
      const ids = this.compacting();
      if (ids.length === 0) return;
      const timer = window.setTimeout(() => {
        this.entries.update((list) => merge(list, ids));
        this.compacting.set([]);
        this.stage.set("merged");
      }, 1600);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      if (!this.started()) return;
      const stage = this.stage();
      const list = this.entries();
      if (stage === "fresh") {
        const timer = window.setTimeout(() => {
          const ids = list
            .filter((entry) => !["system", "tools", "summary"].includes(entry.kind))
            .map((entry) => entry.id);
          if (ids.length > 0) this.compacting.set(ids);
        }, 900);
        onCleanup(() => window.clearTimeout(timer));
        return;
      }
      if (stage === "merged") {
        const timer = window.setTimeout(() => {
          const tail = this.tail();
          if (!this.entries().some((entry) => entry.id === tail[0]?.id)) {
            this.entries.update((existing) => [...existing, ...tail]);
          }
          this.stage.set("tail");
        }, 700);
        onCleanup(() => window.clearTimeout(timer));
        return;
      }
      const timer = window.setTimeout(() => {
        this.entries.set(this.all());
        this.stage.set("fresh");
      }, 3600);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  ngAfterViewInit(): void {
    this.entries.update((list) => this.withIcons(list));
    this.started.set(true);
  }

  protected startCompacting(): void {
    if (this.compacting().length > 0) return;
    const ids = this.entries()
      .filter((entry) => !["system", "tools", "summary"].includes(entry.kind))
      .map((entry) => entry.id);
    if (ids.length > 0) this.compacting.set(ids);
  }

  private withIcons(list: ContextEntry[]): ContextEntry[] {
    const icons: Record<string, TemplateRef<unknown> | undefined> = {
      github: this.github,
      linear: this.linear,
      vercel: this.vercel,
    };
    return list.map((entry) =>
      entry.id === "tools"
        ? {
            ...entry,
            apps: (entry.apps ?? []).map((app) => ({
              ...app,
              icon: icons[app.name] ?? app.icon,
            })),
          }
        : entry,
    );
  }

  private all(): ContextEntry[] {
    return [...this.opening(), ...this.entered()];
  }

  private opening(): ContextEntry[] {
    return [
      { id: "sys", kind: "system", label: "System prompt", tokens: 3200 },
      {
        id: "tools",
        kind: "tools",
        label: "14 tools",
        tokens: 9800,
        apps: [
          { name: "github", icon: this.github },
          { name: "linear", icon: this.linear },
          { name: "vercel", icon: this.vercel },
        ],
        total: 14,
      },
    ];
  }

  private entered(): ContextEntry[] {
    return [
      {
        id: "u1",
        kind: "user",
        label: "The cart total is off by a cent – can you fix it?",
        tokens: 400,
      },
      { id: "a1", kind: "assistant", label: "Looking at how the cart adds up", tokens: 600 },
      { id: "t1", kind: "tool", label: "search_code · cart total", tokens: 6200 },
      { id: "f1", kind: "file", label: "src/cart/cart.ts", tokens: 18_400 },
      { id: "t2", kind: "tool", label: "read_file · pricing.ts", tokens: 14_100 },
      {
        id: "a2",
        kind: "assistant",
        label: "Rounding happens per line, not on the total",
        tokens: 1200,
      },
      { id: "f2", kind: "file", label: "src/cart/cart.test.ts", tokens: 22_600 },
      { id: "t3", kind: "tool", label: "run_tests · 48 tests, 2 failed", tokens: 26_300 },
      { id: "a3", kind: "assistant", label: "Both failures are on the discount path", tokens: 900 },
      { id: "f3", kind: "file", label: "src/cart/discounts.ts", tokens: 19_800 },
      { id: "t4", kind: "tool", label: "edit_file · cart.ts", tokens: 8700 },
      { id: "t5", kind: "tool", label: "run_tests · 48 tests passed", tokens: 27_400 },
      {
        id: "a4",
        kind: "assistant",
        label: "All 48 pass – rounding moved to the total",
        tokens: 1100,
      },
    ];
  }

  private tail(): ContextEntry[] {
    return [
      { id: "u2", kind: "user", label: "Nice. Round the tax line the same way?", tokens: 300 },
      { id: "a5", kind: "assistant", label: "On it – the tax sits in its own file", tokens: 700 },
      { id: "f4", kind: "file", label: "src/cart/tax.ts", tokens: 12_200 },
    ];
  }
}
