import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { RepoMap } from "@danzatsu/agent-ui-blocks-angular/repo-map";
import type { RepoAgent, RepoFile } from "@danzatsu/agent-ui-blocks-angular/repo-map";

const FILES: RepoFile[] = [
  { path: "src/app/layout.tsx", lines: 140 },
  { path: "src/app/page.tsx", lines: 220 },
  { path: "src/app/login/page.tsx", lines: 180 },
  { path: "src/app/settings/page.tsx", lines: 260 },
  { path: "src/app/api/auth/route.ts", lines: 120 },
  { path: "src/components/LoginForm.tsx", lines: 210 },
  { path: "src/components/Header.tsx", lines: 150 },
  { path: "src/components/Sidebar.tsx", lines: 190 },
  { path: "src/components/Button.tsx", lines: 90 },
  { path: "src/components/Dialog.tsx", lines: 170 },
  { path: "src/components/Toast.tsx", lines: 80 },
  { path: "src/lib/auth.ts", lines: 320 },
  { path: "src/lib/session.ts", lines: 240 },
  { path: "src/lib/api.ts", lines: 280 },
  { path: "src/lib/db.ts", lines: 160 },
  { path: "src/lib/utils.ts", lines: 110 },
  { path: "tests/auth.test.ts", lines: 230 },
  { path: "tests/session.test.ts", lines: 150 },
  { path: "tests/login.spec.ts", lines: 170 },
  { path: "docs/auth.md", lines: 130 },
  { path: "docs/setup.md", lines: 90 },
  { path: "package.json", lines: 70 },
  { path: "README.md", lines: 110 },
];

const AGENTS = [
  { id: "auth", name: "Auth agent", task: "Adding token refresh" },
  { id: "ui", name: "UI agent", task: "Session expiry in the UI" },
  { id: "tests", name: "Test agent", task: "Covering the refresh flow" },
];

type Step = [path: string, action: "edit" | "read", added: number, removed: number];

const STEPS: Record<string, Step[]> = {
  auth: [
    ["src/lib/auth.ts", "read", 0, 0],
    ["src/lib/auth.ts", "edit", 64, 12],
    ["src/lib/api.ts", "edit", 28, 6],
    ["src/lib/session.ts", "edit", 41, 9],
    ["src/app/api/auth/route.ts", "edit", 22, 4],
    ["src/lib/db.ts", "read", 0, 0],
    ["docs/auth.md", "edit", 18, 2],
    ["src/lib/utils.ts", "edit", 9, 1],
  ],
  ui: [
    ["src/components/LoginForm.tsx", "edit", 36, 14],
    ["src/app/login/page.tsx", "edit", 19, 7],
    ["src/components/Toast.tsx", "edit", 12, 0],
    ["src/lib/session.ts", "edit", 8, 3],
    ["src/components/Header.tsx", "edit", 15, 5],
    ["src/components/Dialog.tsx", "edit", 24, 2],
    ["src/app/settings/page.tsx", "edit", 31, 11],
    ["src/components/Sidebar.tsx", "read", 0, 0],
  ],
  tests: [
    ["tests/auth.test.ts", "read", 0, 0],
    ["src/lib/auth.ts", "read", 0, 0],
    ["tests/auth.test.ts", "edit", 58, 3],
    ["tests/session.test.ts", "edit", 44, 0],
    ["tests/login.spec.ts", "edit", 37, 8],
    ["src/components/LoginForm.tsx", "read", 0, 0],
    ["package.json", "edit", 2, 1],
    ["README.md", "edit", 6, 0],
  ],
};

const STEP_DELAY = 1500;
const WRAP_FACTOR = 2.4;
const LAST_STEP = 7;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
  );
}

function stateAt(step: number): { files: RepoFile[]; agents: RepoAgent[] } {
  const files = FILES.map((file) => ({
    path: file.path,
    lines: file.lines,
    edits: AGENTS.flatMap((agent) =>
      (STEPS[agent.id] ?? [])
        .slice(0, step)
        .filter(([path, action]) => path === file.path && action === "edit")
        .map(([, , added, removed]) => ({ agent: agent.id, added, removed })),
    ),
  }));
  const agents = AGENTS.map((agent) => {
    const rows = STEPS[agent.id] ?? [];
    const [path, action] = rows[step] ?? rows[0]!;
    return {
      id: agent.id,
      name: agent.name,
      task: agent.task,
      file: path,
      action,
    };
  });
  return { files, agents };
}

@Component({
  selector: "dz-page",
  imports: [RepoMap],
  template: `
    <div
      (pointerdown)="stopped = true"
      (keydown)="stopped = true"
      (focusin)="pause($event)"
      (focusout)="resume($event)"
    >
      <dz-repo-map
        title="acme/web"
        branch="feat/token-refresh"
        [files]="state().files"
        [agents]="state().agents"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected stopped = false;
  protected readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  protected readonly step = signal(this.bare || !prefersReducedMotion() ? 1 : LAST_STEP);
  protected readonly paused = signal(false);
  protected readonly state = computed(() => stateAt(this.step()));

  protected pause(event: Event): void {
    if (event.target instanceof HTMLElement && event.target.matches(":focus-visible")) {
      this.paused.set(true);
    }
  }

  protected resume(event: FocusEvent): void {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !(event.currentTarget as HTMLElement).contains(next)) {
      this.paused.set(false);
    }
  }

  constructor() {
    effect((onCleanup) => {
      if (this.stopped || this.paused() || this.bare || prefersReducedMotion()) return;
      const last = this.step() >= LAST_STEP;
      const timer = window.setTimeout(
        () => {
          if (this.stopped) return;
          this.step.set(last ? 0 : this.step() + 1);
        },
        last ? STEP_DELAY * WRAP_FACTOR : STEP_DELAY,
      );
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}
