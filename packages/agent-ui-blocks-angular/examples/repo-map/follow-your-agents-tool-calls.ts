import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { RepoMap } from "@danzatsu/agent-ui-blocks-angular/repo-map";
import type { RepoAgent, RepoFile } from "@danzatsu/agent-ui-blocks-angular/repo-map";

const FILES: RepoFile[] = [
  { path: "src/lib/auth.ts", lines: 320 },
  { path: "src/lib/api.ts", lines: 280 },
  { path: "src/lib/session.ts", lines: 240 },
  { path: "src/app/api/auth/route.ts", lines: 120 },
  { path: "src/components/LoginForm.tsx", lines: 210 },
  { path: "src/components/Toast.tsx", lines: 80 },
  { path: "tests/auth.test.ts", lines: 230 },
  { path: "tests/session.test.ts", lines: 150 },
  { path: "docs/auth.md", lines: 130 },
];

const AGENTS: RepoAgent[] = [
  { id: "auth", name: "Auth agent", task: "Adding token refresh" },
  { id: "ui", name: "UI agent", task: "Session expiry in the UI" },
  { id: "tests", name: "Test agent", task: "Covering the refresh flow" },
];

interface Move {
  agent: string;
  file: string;
  action: "edit" | "read";
  added?: number;
  removed?: number;
}

const BEATS: Move[][] = [
  [
    { agent: "auth", file: "src/lib/auth.ts", action: "read" },
    { agent: "ui", file: "src/components/LoginForm.tsx", action: "edit", added: 36, removed: 14 },
    { agent: "tests", file: "tests/auth.test.ts", action: "edit", added: 58, removed: 3 },
  ],
  [
    { agent: "auth", file: "src/lib/api.ts", action: "edit", added: 28, removed: 6 },
    { agent: "ui", file: "src/components/Toast.tsx", action: "edit", added: 12, removed: 0 },
    { agent: "tests", file: "tests/session.test.ts", action: "edit", added: 44, removed: 0 },
  ],
  [
    { agent: "auth", file: "src/lib/session.ts", action: "edit", added: 41, removed: 9 },
    { agent: "ui", file: "src/components/LoginForm.tsx", action: "edit", added: 19, removed: 7 },
    { agent: "tests", file: "tests/auth.test.ts", action: "edit", added: 12, removed: 1 },
  ],
  [
    { agent: "auth", file: "docs/auth.md", action: "edit", added: 18, removed: 2 },
    { agent: "ui", file: "src/components/Toast.tsx", action: "read" },
    { agent: "tests", file: "tests/session.test.ts", action: "edit", added: 22, removed: 2 },
  ],
];

@Component({
  selector: "dz-example",
  imports: [RepoMap],
  template: `<dz-repo-map
    title="acme/web"
    branch="feat/token-refresh"
    [files]="files()"
    [agents]="agents()"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly step = signal(0);

  protected readonly files = computed<RepoFile[]>(() =>
    FILES.map((file) =>
      Object.assign({}, file, {
        edits: BEATS.slice(0, this.step() + 1).flatMap((beat) =>
          beat
            .filter((move) => move.file === file.path && move.action === "edit")
            .map((move) => ({ agent: move.agent, added: move.added, removed: move.removed })),
        ),
      }),
    ),
  );

  protected readonly agents = computed<RepoAgent[]>(() => {
    const beat = BEATS[this.step()] ?? [];
    return AGENTS.map((agent) => {
      const move = beat.find((entry) => entry.agent === agent.id);
      return Object.assign({}, agent, { file: move?.file, action: move?.action });
    });
  });

  constructor() {
    effect((onCleanup) => {
      const timer = window.setInterval(
        () => this.step.update((value) => (value + 1) % BEATS.length),
        1500,
      );
      onCleanup(() => window.clearInterval(timer));
    });
  }
}
