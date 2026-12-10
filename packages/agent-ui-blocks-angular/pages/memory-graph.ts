import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  signal,
  TemplateRef,
  viewChild,
  ViewChild,
} from "@angular/core";
import { MemoryGraph } from "@danzatsu/agent-ui-blocks-angular/memory-graph";
import type { Memory, MemoryTool } from "@danzatsu/agent-ui-blocks-angular/memory-graph";

const NOW = Date.now();
const MINUTE = 60_000;
const learnedAt = (month: number, day: number) => new Date(2026, month - 1, day).getTime();

const TOOLS: MemoryTool[] = [
  {
    id: "github",
    name: "GitHub",
    access: "Read & write",
    scope: "lumen/web",
    note: "Opened PR #482",
    used: NOW - 42 * MINUTE,
    calls: 318,
  },
  {
    id: "linear",
    name: "Linear",
    access: "Read",
    scope: "Redesign",
    note: "Listed the redesign issues",
    used: NOW - 180 * MINUTE,
    calls: 96,
  },
  {
    id: "notion",
    name: "Notion",
    access: "Read",
    scope: "Design wiki",
    note: "Read the standup notes",
    used: NOW - 1560 * MINUTE,
    calls: 71,
  },
  {
    id: "figma",
    name: "Figma",
    access: "Read",
    scope: "Lumen files",
    note: "Looked at the latest drafts",
    used: NOW - 300 * MINUTE,
    calls: 44,
  },
  {
    id: "vercel",
    name: "Vercel",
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

interface Beat {
  at: number;
  use?: string[];
  recall?: string[];
  learn?: Memory;
}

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

@Component({
  selector: "dz-page",
  imports: [MemoryGraph],
  template: `
    <div
      #host
      class="mg-demo"
      [attr.data-fading]="fading() ? '' : null"
      (pointerdown)="stop($event)"
      (keydown)="stop($event)"
      (pointerenter)="paused = true"
      (pointerleave)="paused = false"
    >
      <dz-memory-graph
        title="What Assistant knows and can reach"
        [agent]="agent"
        [memories]="memories()"
        [tools]="displayTools()"
        [using]="using()"
        [recalling]="recalling()"
        [now]="now"
        [catalog]="catalog"
        (onAddTool)="addTool($event)"
        (onAddFiles)="addFiles($event)"
        (onForget)="forget($event)"
      />
    </div>

    <ng-template #githubLogo>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-mgc-strong, #181717)"
      >
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        />
      </svg>
    </ng-template>
    <ng-template #linearLogo>
      <svg viewBox="0 0 24 24" fill="#5E6AD2" aria-hidden="true">
        <path
          d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z"
        />
      </svg>
    </ng-template>
    <ng-template #notionLogo>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-mgc-strong, #000)"
      >
        <path
          d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"
        />
      </svg>
    </ng-template>
    <ng-template #figmaLogo>
      <svg viewBox="0 0 38 57" aria-hidden="true">
        <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE" />
        <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83" />
        <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262" />
        <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E" />
        <path d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z" fill="#A259FF" />
      </svg>
    </ng-template>
    <ng-template #vercelLogo>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-mgc-strong, #000)"
      >
        <path d="M24 22.525H0l12-21.05 12 21.05z" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  @ViewChild("githubLogo", { read: TemplateRef, static: true })
  private githubLogo!: TemplateRef<unknown>;
  @ViewChild("linearLogo", { read: TemplateRef, static: true })
  private linearLogo!: TemplateRef<unknown>;
  @ViewChild("notionLogo", { read: TemplateRef, static: true })
  private notionLogo!: TemplateRef<unknown>;
  @ViewChild("figmaLogo", { read: TemplateRef, static: true })
  private figmaLogo!: TemplateRef<unknown>;
  @ViewChild("vercelLogo", { read: TemplateRef, static: true })
  private vercelLogo!: TemplateRef<unknown>;

  protected readonly now = NOW;
  protected readonly memories = signal<Memory[]>(MEMORIES);
  protected readonly tools = signal<MemoryTool[]>(TOOLS);
  protected readonly displayTools = computed<MemoryTool[]>(() => {
    const logos: Record<string, TemplateRef<unknown>> = {
      github: this.githubLogo,
      linear: this.linearLogo,
      notion: this.notionLogo,
      figma: this.figmaLogo,
      vercel: this.vercelLogo,
    };
    return this.tools().map((tool) => ({ ...tool, logo: logos[tool.id] }));
  });
  protected readonly using = signal<string[]>([]);
  protected readonly recalling = signal<string[]>([]);
  protected readonly fading = signal(false);
  protected readonly round = signal(0);
  protected readonly catalog = CATALOG;
  protected readonly agent = { id: "assistant", name: "Assistant", subtitle: "Personal assistant" };

  protected paused = false;
  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private readonly host = viewChild<ElementRef<HTMLDivElement>>("host");
  private stopped = false;

  constructor() {
    effect((onCleanup) => {
      this.round();
      if (this.bare || this.stopped) return;
      const timers: number[] = [];
      const later = (run: () => void, delay: number) => {
        timers.push(window.setTimeout(run, delay));
      };
      for (const beat of BEATS) {
        later(() => {
          if (this.stopped) return;
          if (beat.use) this.using.set(beat.use);
          if (beat.recall) this.recalling.set(beat.recall);
          if (beat.learn) {
            const learned = beat.learn;
            this.memories.update((current) => [...current, learned]);
          }
        }, beat.at);
      }
      const finish = () => {
        if (this.stopped) return;
        if (
          this.paused ||
          this.host()?.nativeElement.contains(document.activeElement) ||
          document.querySelector(".ui-mgc__card:popover-open")
        ) {
          later(finish, RETRY_MS);
          return;
        }
        this.fading.set(true);
        later(() => {
          if (this.stopped) return;
          this.memories.set(MEMORIES);
          this.recalling.set([]);
          this.using.set([]);
          this.tools.set(TOOLS);
          this.fading.set(false);
          this.round.update((value) => value + 1);
        }, FADE_MS);
      };
      later(finish, RESET_AT);
      onCleanup(() => {
        for (const timer of timers) window.clearTimeout(timer);
      });
    });
  }

  protected stop(event: Event): void {
    if (!event.isTrusted) return;
    this.stopped = true;
    this.fading.set(false);
  }

  protected addTool(tool: MemoryTool): void {
    this.tools.update((current) => [...current, tool]);
  }

  protected addFiles(files: File[]): void {
    this.memories.update((current) => [
      ...current,
      ...files.map((file, index) => ({
        id: `file-${Date.now()}-${index}`,
        tag: "File",
        text: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
        artifact: { name: file.name },
        source: "You added it just now",
        learned: Date.now(),
        uses: 0,
      })),
    ]);
  }

  protected forget(memory: Memory): void {
    this.memories.update((current) => current.filter((entry) => entry.id !== memory.id));
  }
}
