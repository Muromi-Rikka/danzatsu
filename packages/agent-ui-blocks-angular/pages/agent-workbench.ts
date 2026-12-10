import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { AgentWorkbench } from "@danzatsu/agent-ui-blocks-angular/agent-workbench";
import type {
  WorkbenchFile,
  WorkbenchStep,
  WorkbenchTool,
} from "@danzatsu/agent-ui-blocks-angular/agent-workbench";

const STEPS: WorkbenchStep[] = [
  { id: "s1", label: "Reading Ryan's request", at: "user" },
  { id: "s2", label: "Reading budget-q4.xlsx", at: "files" },
  { id: "s3", label: "Checking Marc's calendar next week", at: "calendar" },
  { id: "s4", label: "Booking Tue 10:30 – 11:00", at: "calendar" },
  { id: "s5", label: "Sharing budget-q4.xlsx with Marc", at: "drive" },
  { id: "s6", label: "Sending the invite to Marc", at: "gmail" },
];

const STEP_READING = ["", "budget", "", "", "", ""];

const DURATIONS = [1600, 2000, 2200, 1600, 1800, 2000];
const CYCLE = 3600;
const FADE = 400;

const FILES: Omit<WorkbenchFile, "logo">[] = [
  {
    id: "budget",
    name: "budget-q4.xlsx",
    meta: "48 KB",
    details: [
      { label: "Type", value: "Excel spreadsheet" },
      { label: "Sheets", value: "3" },
      { label: "Added by", value: "Ryan Brooks" },
      { label: "Added", value: "Today, 9:40" },
    ],
  },
  {
    id: "brief",
    name: "kickoff-brief.docx",
    meta: "6 pages",
    details: [
      { label: "Type", value: "Word document" },
      { label: "Size", value: "214 KB" },
      { label: "Added by", value: "Ryan Brooks" },
      { label: "Added", value: "Yesterday" },
    ],
  },
  {
    id: "contract",
    name: "vendor-contract.pdf",
    meta: "12 pages",
    details: [
      { label: "Type", value: "PDF" },
      { label: "Size", value: "1.2 MB" },
      { label: "Added by", value: "Ryan Brooks" },
      { label: "Added", value: "Mon" },
    ],
  },
];

const BASE_TOOLS: Omit<WorkbenchTool, "logo">[] = [
  {
    id: "gmail",
    name: "Gmail",
    scope: "Read & send · ryan@lumen.co",
    last: "Sent the weekly digest",
    when: "2h ago",
    details: [
      { label: "May", value: "Read, draft, send" },
      { label: "Account", value: "ryan@lumen.co" },
      { label: "Connected", value: "Mar 4" },
    ],
  },
  {
    id: "calendar",
    name: "Google Calendar",
    scope: "Read & book · Work",
    last: "Moved the design review",
    when: "Yesterday",
    details: [
      { label: "May", value: "Read, book, move" },
      { label: "Calendar", value: "Work" },
      { label: "Connected", value: "Feb 12" },
    ],
  },
  {
    id: "drive",
    name: "Google Drive",
    scope: "Read & share · Finance",
    last: "Found the Q3 report",
    when: "Mon",
    details: [
      { label: "May", value: "Read, share" },
      { label: "Folder", value: "Finance" },
      { label: "Connected", value: "Jan 30" },
    ],
  },
];

const AGENT = {
  id: "assistant",
  name: "Assistant",
  subtitle: "Works in your Google account",
  details: [
    { label: "Model", value: "Kimi K2.5" },
    { label: "Asks first", value: "Before it sends mail" },
    { label: "Started", value: "9:41 AM" },
  ],
};

const USER = {
  name: "Ryan Brooks",
  photo:
    "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'><rect width='40' height='40' fill='%23dbe7f6'/><circle cx='20' cy='15' r='7' fill='%23ffffff'/><path d='M5 40c0-8.3 6.7-13 15-13s15 4.7 15 13z' fill='%23ffffff'/></svg>",
  message: "Find 30 minutes with Marc next week and send him the Q4 budget before we meet.",
};

function past(text: string): string {
  return text
    .replace(/^Checking/, "Checked")
    .replace(/^Booking/, "Booked")
    .replace(/^Sharing/, "Shared")
    .replace(/^Sending/, "Sent");
}

@Component({
  selector: "dz-page",
  imports: [AgentWorkbench],
  template: `
    <div class="gallery-stack" (pointerdown)="stop()" (pointercancel)="stop()" (keydown)="stop()">
      <dz-agent-workbench
        title="Agent workbench"
        [user]="user"
        [agent]="agent"
        [steps]="shown()"
        [reading]="reading()"
        [done]="done()"
        [files]="files()"
        [tools]="tools()"
      />
    </div>

    <ng-template #excelLogo>
      <svg aria-hidden="true" viewBox="0 0 32 32">
        <path
          d="M19.581 15.35 8.512 13.4v14.409A1.192 1.192 0 0 0 9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5Z"
          fill="#185C37"
        ></path>
        <path
          d="M19.581 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 16l5.861 1.95L30 16V9.5Z"
          fill="#21A366"
        ></path>
        <path d="M8.512 9.5h11.069V16H8.512Z" fill="#107C41"></path>
        <path d="M28.806 3h-9.225v6.5H30V4.191A1.192 1.192 0 0 0 28.806 3Z" fill="#33C481"></path>
        <path d="M19.581 16H30v6.5H19.581Z" fill="#107C41"></path>
        <rect x="2" y="8" width="16" height="16" rx="1.19" fill="#107C41"></rect>
        <path
          d="m5.9 20.4 3.27-5.07-3-5.04h2.4l1.64 3.2c.15.3.25.53.3.68h.02c.1-.24.22-.46.34-.7l1.75-3.18h2.21l-3.07 5.01 3.15 5.1h-2.36l-1.89-3.54a2.86 2.86 0 0 1-.22-.47h-.03a2.2 2.2 0 0 1-.22.46l-1.95 3.55Z"
          fill="#fff"
        ></path>
      </svg>
    </ng-template>

    <ng-template #wordLogo>
      <svg aria-hidden="true" viewBox="0 0 32 32">
        <path
          d="M28.806 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 12.75 30 9.5V4.191A1.192 1.192 0 0 0 28.806 3Z"
          fill="#41A5EE"
        ></path>
        <path d="M30 9.5H8.512V16l11.069 1.95L30 16Z" fill="#2B7CD3"></path>
        <path d="M8.512 16v6.5l10.418 1.3L30 22.5V16Z" fill="#185ABD"></path>
        <path
          d="M9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5H8.512v5.309A1.192 1.192 0 0 0 9.705 29Z"
          fill="#103F91"
        ></path>
        <rect x="2" y="8" width="16" height="16" rx="1.19" fill="#185ABD"></rect>
        <path
          d="M7.05 19.1c.04.27.06.5.07.7h.03c.02-.19.05-.42.1-.69l.11-.6 1.24-5.33h1.6l1.29 5.25c.07.31.13.62.16.94h.03c.03-.31.07-.61.12-.91l1.03-5.28h1.46l-1.8 7.64h-1.71l-1.23-5.07a7.6 7.6 0 0 1-.12-.62 5.6 5.6 0 0 1-.06-.4h-.02l-.08.44c-.03.17-.07.36-.11.56l-1.15 5.09H6.39l-1.84-7.64h1.5l1.13 5.35c.03.11.05.25.07.42Z"
          fill="#fff"
        ></path>
      </svg>
    </ng-template>

    <ng-template #pdfLogo>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <rect x="2" y="2" width="20" height="20" rx="5" fill="#B30B00"></rect>
        <path
          d="M17.6 14.05c-.62-.63-2.3-.37-2.7-.32-.6-.57-1-1.27-1.15-1.52.21-.62.36-1.24.37-1.9 0-.57-.23-1.19-.87-1.19-.23 0-.45.14-.57.33-.28.48-.17 1.45.27 2.45a15.7 15.7 0 0 1-1.03 2.58c-.95.37-2.95 1.29-3.14 2.3-.06.3.04.6.27.79.23.18.5.25.78.25 1.13 0 2.26-1.55 3.03-2.89.65-.21 1.67-.52 2.69-.7 1.2 1.06 2.25 1.23 2.79 1.23.73 0 1-.32 1.08-.53.15-.37.03-.78-.1-.88Zm-.75.52c-.04.22-.26.37-.6.37-.08 0-.17-.01-.26-.04-.61-.15-1.18-.45-1.67-.85.41-.06 1.34-.15 2.01 0 .26.07.53.23.52.52Zm-4.22-5.13c.04-.07.12-.11.2-.11.21 0 .25.25.25.46-.02.48-.11.95-.27 1.41-.35-.92-.28-1.56-.18-1.76Zm-.04 4.39c.25-.48.6-1.37.73-1.74.28.47.75 1.02 1 1.27 0 .02-.98.21-1.73.47Zm-1.84 1.24c-.72 1.18-1.46 1.93-1.86 1.93a.38.38 0 0 1-.21-.06.32.32 0 0 1-.12-.28c.05-.43.88-1.05 2.19-1.59Z"
          fill="#fff"
        ></path>
      </svg>
    </ng-template>

    <ng-template #gmailLogo>
      <svg aria-hidden="true" viewBox="52 42 88 66">
        <path fill="#4285F4" d="M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6"></path>
        <path fill="#34A853" d="M120 108h14c3.32 0 6-2.69 6-6V59l-20 15"></path>
        <path fill="#FBBC04" d="M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2"></path>
        <path fill="#EA4335" d="M72 74V48l24 18 24-18v26L96 92"></path>
        <path fill="#C5221F" d="M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2"></path>
      </svg>
    </ng-template>

    <ng-template #calendarLogo>
      <svg aria-hidden="true" viewBox="0 0 200 200">
        <g transform="translate(3.75 3.75)">
          <path
            fill="#FFFFFF"
            d="M148.882 43.618l-47.368-5.263-57.895 5.263-5.264 52.632 5.263 52.632 52.632 6.579 52.632-6.579 5.263-53.947z"
          ></path>
          <path
            fill="#1A73E8"
            d="M65.211 125.276c-3.934-2.658-6.658-6.539-8.145-11.671l9.132-3.763c.829 3.158 2.276 5.605 4.342 7.342 2.053 1.737 4.553 2.592 7.474 2.592 2.987 0 5.553-.908 7.697-2.724s3.224-4.132 3.224-6.934c0-2.868-1.132-5.211-3.395-7.026s-5.105-2.724-8.5-2.724h-5.276v-9.039H76.5c2.921 0 5.382-.789 7.382-2.368 2-1.579 3-3.737 3-6.487 0-2.447-.895-4.395-2.684-5.855s-4.053-2.197-6.803-2.197c-2.684 0-4.816.711-6.395 2.145s-2.724 3.197-3.447 5.276l-9.039-3.763c1.197-3.395 3.395-6.395 6.618-8.987 3.224-2.592 7.342-3.895 12.342-3.895 3.697 0 7.026.711 9.974 2.145 2.947 1.434 5.263 3.421 6.934 5.947 1.671 2.539 2.5 5.382 2.5 8.539 0 3.224-.776 5.947-2.329 8.184-1.553 2.237-3.461 3.947-5.724 5.145v.539c2.987 1.25 5.421 3.158 7.342 5.724 1.908 2.566 2.868 5.632 2.868 9.211s-.908 6.776-2.724 9.579c-1.816 2.803-4.329 5.013-7.513 6.618-3.197 1.605-6.789 2.421-10.776 2.421-4.618.013-8.881-1.316-12.815-3.974z"
          ></path>
          <path
            fill="#1A73E8"
            d="M121.25 79.961l-9.974 7.25-5.013-7.605 17.987-12.974h6.895v61.197h-9.895z"
          ></path>
          <path
            fill="#EA4335"
            d="M148.882 196.25l47.368-47.368-23.684-10.526-23.684 10.526-10.526 23.684z"
          ></path>
          <path fill="#34A853" d="M33.092 172.566l10.526 23.684h105.263v-47.368H43.618z"></path>
          <path
            fill="#4285F4"
            d="M11.974-3.75C3.25-3.75-3.75 3.25-3.75 11.974v136.908l23.684 10.526 23.684-10.526V43.618h105.263l10.526-23.684L148.882-3.75z"
          ></path>
          <path
            fill="#188038"
            d="M-3.75 148.882v31.579c0 8.724 7.066 15.789 15.789 15.789h31.579v-47.368z"
          ></path>
          <path fill="#FBBC04" d="M148.882 43.618v105.263h47.368V43.618l-23.684-10.526z"></path>
          <path
            fill="#1967D2"
            d="M196.25 43.618V11.974c0-8.724-7.066-15.789-15.789-15.789h-31.579v47.368z"
          ></path>
        </g>
      </svg>
    </ng-template>

    <ng-template #driveLogo>
      <svg viewBox="0 0 24 24" fill="#1FA463" aria-hidden="true">
        <path
          d="M12.01 1.485c-2.082 0-3.754.02-3.743.047.01.02 1.708 3.001 3.774 6.62l3.76 6.574h3.76c2.081 0 3.753-.02 3.742-.047-.005-.02-1.708-3.001-3.775-6.62l-3.76-6.574zm-4.76 1.73a789.828 789.861 0 0 0-3.63 6.319L0 15.868l1.89 3.298 1.885 3.297 3.62-6.335 3.618-6.33-1.88-3.287C8.1 4.704 7.255 3.22 7.25 3.214zm2.259 12.653-.203.348c-.114.198-.96 1.672-1.88 3.287a423.93 423.948 0 0 1-1.698 2.97c-.01.026 3.24.042 7.222.042h7.244l1.796-3.157c.992-1.734 1.85-3.23 1.906-3.323l.104-.167h-7.249z"
        ></path>
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly user = USER;
  protected readonly agent = AGENT;

  protected readonly count = signal(1);
  protected readonly round = signal(0);
  protected stopped = false;

  private readonly excelLogo = viewChild<TemplateRef<unknown>>("excelLogo");
  private readonly wordLogo = viewChild<TemplateRef<unknown>>("wordLogo");
  private readonly pdfLogo = viewChild<TemplateRef<unknown>>("pdfLogo");
  private readonly gmailLogo = viewChild<TemplateRef<unknown>>("gmailLogo");
  private readonly calendarLogo = viewChild<TemplateRef<unknown>>("calendarLogo");
  private readonly driveLogo = viewChild<TemplateRef<unknown>>("driveLogo");

  protected readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";

  protected readonly shown = computed<WorkbenchStep[]>(() => {
    const count = this.count();
    return STEPS.slice(0, count).map((step, index) => ({
      ...step,
      running: index === count - 1 && count <= STEPS.length,
    }));
  });
  protected readonly done = computed(() => this.count() > STEPS.length);
  protected readonly reading = computed(() =>
    this.count() > 0 && this.count() <= STEPS.length
      ? STEP_READING[this.count() - 1] || undefined
      : undefined,
  );

  protected readonly files = computed<WorkbenchFile[]>(() => {
    const logos = [this.excelLogo(), this.wordLogo(), this.pdfLogo()];
    return FILES.map((file, index) => ({ ...file, logo: logos[index] ?? undefined }));
  });

  protected readonly tools = computed<WorkbenchTool[]>(() => {
    const logos = [this.gmailLogo(), this.calendarLogo(), this.driveLogo()];
    return BASE_TOOLS.map((tool, index) => {
      const logo = logos[index] ?? undefined;
      const hit = this.shown()
        .toReversed()
        .find((step) => step.at === tool.id && !step.running);
      return hit ? { ...tool, logo, last: past(hit.label), when: "Just now" } : { ...tool, logo };
    });
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    if (this.bare) return;
    effect((onCleanup) => {
      const round = this.round();
      if (this.stopped) return;
      const handles: ReturnType<typeof setTimeout>[] = [];
      const schedule = (run: () => void, ms: number) => {
        handles.push(
          setTimeout(() => {
            if (!this.stopped) run();
          }, ms),
        );
      };
      const shift = round === 0 ? -600 : 0;
      if (round > 0) schedule(() => this.count.set(1), 600);
      let clock = 600;
      for (let step = 2; step <= STEPS.length; step += 1) {
        clock += DURATIONS[step - 2] ?? 0;
        schedule(() => this.count.set(step), clock + shift);
      }
      clock += DURATIONS[STEPS.length - 1] ?? 0;
      schedule(() => this.count.set(STEPS.length + 1), clock + shift);
      schedule(() => this.count.set(0), clock + CYCLE + FADE + shift);
      schedule(() => this.round.update((value) => value + 1), clock + CYCLE + FADE + shift);
      onCleanup(() => {
        for (const handle of handles) clearTimeout(handle);
      });
    });
    destroyRef.onDestroy(() => {
      this.stopped = true;
    });
  }

  protected stop(): void {
    this.stopped = true;
  }
}
