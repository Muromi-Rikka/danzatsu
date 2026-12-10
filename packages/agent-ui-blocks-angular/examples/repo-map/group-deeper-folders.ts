import { ChangeDetectionStrategy, Component } from "@angular/core";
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

const AGENTS: RepoAgent[] = [
  {
    id: "auth",
    name: "Auth agent",
    task: "Adding token refresh",
    file: "src/lib/api.ts",
    action: "edit",
  },
  {
    id: "ui",
    name: "UI agent",
    task: "Session expiry in the UI",
    file: "src/app/login/page.tsx",
    action: "edit",
  },
  {
    id: "tests",
    name: "Test agent",
    task: "Covering the refresh flow",
    file: "tests/auth.test.ts",
    action: "read",
  },
];

const EDITS: Record<string, Array<{ agent: string; added: number; removed: number }>> = {
  "src/lib/auth.ts": [{ agent: "auth", added: 64, removed: 12 }],
  "src/lib/api.ts": [{ agent: "auth", added: 28, removed: 6 }],
  "src/app/login/page.tsx": [{ agent: "ui", added: 19, removed: 7 }],
  "src/components/LoginForm.tsx": [{ agent: "ui", added: 36, removed: 14 }],
  "tests/auth.test.ts": [{ agent: "tests", added: 58, removed: 3 }],
  "tests/session.test.ts": [{ agent: "tests", added: 44, removed: 0 }],
};

const WITH_EDITS: RepoFile[] = FILES.map((file) => {
  const edits = EDITS[file.path];
  return edits ? Object.assign({}, file, { edits }) : file;
});

@Component({
  selector: "dz-example",
  imports: [RepoMap],
  template: `
    <dz-repo-map
      title="acme/web"
      branch="feat/token-refresh"
      [files]="files"
      [agents]="agents"
      [depth]="3"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly files = WITH_EDITS;
  protected readonly agents = AGENTS;
}
