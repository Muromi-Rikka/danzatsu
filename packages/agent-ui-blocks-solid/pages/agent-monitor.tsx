import type { JSX } from "@solidjs/web";
import { AgentMonitor, type AgentRunStep } from "@danzatsu/agent-ui-blocks-solid/agent-monitor";
import { ModelMark } from "@danzatsu/agent-ui-blocks-solid/marks";
import { slot } from "./slot";

const NOW = Date.now();
const at = (seconds: number) => NOW + seconds * 1000;

function LinearMark() {
  return (
    <svg viewBox="0 0 24 24" fill="#5E6AD2" aria-hidden="true">
      <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z"></path>
    </svg>
  );
}

function GithubMark() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path>
    </svg>
  );
}

function NotionMark() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"></path>
    </svg>
  );
}

function DriveMark() {
  return (
    <svg viewBox="0 0 24 24" fill="#1FA463" aria-hidden="true">
      <path d="M12.01 1.485c-2.082 0-3.754.02-3.743.047.01.02 1.708 3.001 3.774 6.62l3.76 6.574h3.76c2.081 0 3.753-.02 3.742-.047-.005-.02-1.708-3.001-3.775-6.62l-3.76-6.574zm-4.76 1.73a789.828 789.861 0 0 0-3.63 6.319L0 15.868l1.89 3.298 1.885 3.297 3.62-6.335 3.618-6.33-1.88-3.287C8.1 4.704 7.255 3.22 7.25 3.214zm2.259 12.653-.203.348c-.114.198-.96 1.672-1.88 3.287a423.93 423.948 0 0 1-1.698 2.97c-.01.026 3.24.042 7.222.042h7.244l1.796-3.157c.992-1.734 1.85-3.23 1.906-3.323l.104-.167h-7.249z"></path>
    </svg>
  );
}

const CLAUDE = {
  name: "Claude Opus 5.5",
  role: "Release agent · web-app v3.2",
  mark: slot(() => <ModelMark vendor="claude" />),
};
const GPT = { name: "GPT-5", role: "Support agent · ticket #4821" };

// Shared factories: the same value for every step that shows the same mark, so the
// folded bar groups tools the way React groups them by element type.
const LINEAR_ICON = slot(() => <LinearMark />);
const GITHUB_ICON = slot(() => <GithubMark />);
const NOTION_ICON = slot(() => <NotionMark />);
const DRIVE_ICON = slot(() => <DriveMark />);

const startSteps: AgentRunStep[] = [
  {
    id: "issues",
    label: "Collecting the v3.2 issues",
    icon: LINEAR_ICON,
    tool: "Linear",
    state: "running",
    since: at(0),
    detail: "Everything closed in the v3.2 cycle – 9 features and 5 fixes, 2 left for v3.3.",
    output: "cycle:v3.2 status:done",
  },
  {
    id: "diff",
    label: "Comparing v3.1…main",
    icon: GITHUB_ICON,
    tool: "GitHub",
    state: "queued",
    detail: "38 commits from 6 people since the v3.1 tag, each matched to one of the issues.",
    output: "git log v3.1..main --oneline",
  },
  {
    id: "notes",
    label: "Drafting the release notes",
    icon: NOTION_ICON,
    tool: "Notion",
    state: "queued",
    detail: "Grouped by area and written for people who skim – the two breaking changes up top.",
    output: "Releases / v3.2",
  },
  {
    id: "build",
    label: "Building the preview",
    tool: "Terminal",
    kind: "run",
    state: "queued",
    detail: "Built without warnings and checked the three busiest routes on the preview.",
    output: "npm run build && npm run smoke",
  },
  {
    id: "tag",
    label: "Publishing v3.2.0",
    icon: GITHUB_ICON,
    tool: "GitHub",
    kind: "run",
    state: "queued",
    detail: "Tagged main and published the release with the notes attached.",
    output: "gh release create v3.2.0 --latest",
  },
  {
    id: "post",
    label: "Announcing in #releases",
    tool: "Slack",
    kind: "web",
    state: "queued",
    detail: "Posted the highlights and a link to the notes, and pinned it.",
    output: "#releases",
  },
];

const runningSteps: AgentRunStep[] = [
  {
    ...startSteps[0]!,
    label: "Collected 14 issues",
    state: "done",
    took: 1700,
  },
  {
    ...startSteps[1]!,
    label: "Compared 38 commits",
    state: "done",
    since: at(1),
    took: 2300,
  },
  {
    ...startSteps[2]!,
    label: "Drafted the release notes",
    state: "done",
    since: at(4),
    took: 2800,
  },
  {
    ...startSteps[3]!,
    state: "running",
    since: at(6),
  },
  startSteps[4]!,
  startSteps[5]!,
];

const waitingSteps: AgentRunStep[] = [
  runningSteps[0]!,
  runningSteps[1]!,
  runningSteps[2]!,
  {
    ...startSteps[3]!,
    label: "Built the preview in 41s",
    state: "done",
    since: at(6),
    took: 2600,
  },
  startSteps[4]!,
  startSteps[5]!,
];

const finishedSteps: AgentRunStep[] = [
  waitingSteps[0]!,
  waitingSteps[1]!,
  waitingSteps[2]!,
  waitingSteps[3]!,
  {
    ...startSteps[4]!,
    label: "Published v3.2.0",
    state: "done",
    since: at(9),
    took: 1600,
  },
  {
    ...startSteps[5]!,
    label: "Announced in #releases",
    state: "done",
    since: at(11),
    took: 1300,
  },
];

const failedSteps: AgentRunStep[] = [
  {
    id: "thread",
    label: "Read the customer thread",
    kind: "read",
    tool: "Slack",
    state: "done",
    since: at(0),
    took: 1900,
    detail: "12 messages – the customer was charged twice for a single order.",
    output: "#support › Maria Lopez",
  },
  {
    id: "policy",
    label: "Found the refund policy",
    icon: NOTION_ICON,
    tool: "Notion",
    state: "done",
    since: at(1),
    took: 2000,
    detail: "Double charges are refunded in full, no approval needed.",
    output: "Policies / Refunds",
  },
  {
    id: "orders",
    label: "Orders sheet was locked",
    icon: DRIVE_ICON,
    tool: "Google Drive",
    state: "failed",
    since: at(3),
    took: 2100,
    detail: "Someone else had the sheet open for editing – it tried again a few seconds later.",
    output: "Orders 2026 › October",
  },
  {
    id: "reply",
    label: "Writing the reply",
    kind: "edit",
    state: "queued",
    detail: "A short apology, the refund of $129 and when it lands – 3 to 5 days.",
  },
  {
    id: "close",
    label: "Closing SUP-4821",
    icon: LINEAR_ICON,
    tool: "Linear",
    state: "queued",
    detail: "Linked the refund to the ticket and closed it.",
    output: "SUP-4821",
  },
];

const recoveredSteps: AgentRunStep[] = [
  failedSteps[0]!,
  failedSteps[1]!,
  failedSteps[2]!,
  {
    id: "matched",
    label: "Matched order #20931",
    icon: DRIVE_ICON,
    tool: "Google Drive",
    state: "done",
    since: at(10),
    took: 2200,
    detail: "Order #20931 shows two charges of $129 a minute apart.",
    output: "Orders 2026 › October",
  },
  {
    id: "reply",
    label: "Wrote the reply",
    kind: "edit",
    state: "done",
    since: at(12),
    took: 2800,
    detail: "A short apology, the refund of $129 and when it lands – 3 to 5 days.",
  },
  {
    id: "close",
    label: "Closed SUP-4821",
    icon: LINEAR_ICON,
    tool: "Linear",
    state: "done",
    since: at(15),
    took: 1200,
    detail: "Linked the refund to the ticket and closed it.",
    output: "SUP-4821",
  },
];

const ASK = {
  title: "Ready to ship",
  command: "gh release create v3.2.0 --latest",
  icon: GITHUB_ICON,
};

const FINISHED = {
  outcome: { note: "v3.2.0 is live · 14 changes" },
  until: at(19),
  cost: 0.079,
};

const SUPPORT_FINISHED = {
  outcome: { note: "Refund sent · ticket closed" },
  until: at(16),
  cost: 0.044,
};

const noop = () => {};

const board: JSX.CSSProperties = {
  display: "flex",
  "flex-wrap": "wrap",
  "align-items": "flex-start",
  gap: "18px",
  "max-width": "716px",
};

const tile: JSX.CSSProperties = {
  "max-width": "100%",
  "min-width": "0",
};

const caption: JSX.CSSProperties = {
  display: "block",
  "margin-bottom": "8px",
  "font-size": "10px",
  "font-weight": "600",
  "letter-spacing": "0.06em",
  "text-transform": "uppercase",
  color: "var(--gallery-muted)",
};

function Story(props: { title: string; children: JSX.Element }) {
  return (
    <div style={tile}>
      <span style={caption}>{props.title}</span>
      {props.children}
    </div>
  );
}

export default function Page() {
  return (
    <div style={board}>
      <Story title="Just started">
        <AgentMonitor
          state="running"
          agent={CLAUDE}
          steps={startSteps}
          since={at(0)}
          now={at(0)}
          cost={0.002}
          onPause={noop}
          onCancel={noop}
          onOpenLog={noop}
        />
      </Story>

      <Story title="Mid-run">
        <AgentMonitor
          state="running"
          agent={CLAUDE}
          steps={runningSteps}
          since={at(0)}
          now={at(8)}
          cost={0.048}
          onPause={noop}
          onCancel={noop}
          onOpenLog={noop}
        />
      </Story>

      <Story title="Needs you">
        <AgentMonitor
          state="waiting"
          agent={CLAUDE}
          steps={waitingSteps}
          since={at(0)}
          now={at(10)}
          cost={0.056}
          ask={ASK}
          onAllow={noop}
          onDecline={noop}
          onOpenLog={noop}
        />
      </Story>

      <Story title="Finished">
        <AgentMonitor
          state="finished"
          agent={CLAUDE}
          steps={finishedSteps}
          since={at(0)}
          {...FINISHED}
          onOpenLog={noop}
        />
      </Story>

      <Story title="Failed">
        <AgentMonitor
          state="failed"
          agent={GPT}
          steps={failedSteps}
          since={at(0)}
          now={at(6)}
          cost={0.023}
          error="The orders sheet is locked"
          onRetry={noop}
          onOpenLog={noop}
        />
      </Story>

      <Story title="Recovered">
        <AgentMonitor
          state="finished"
          agent={GPT}
          steps={recoveredSteps}
          since={at(0)}
          {...SUPPORT_FINISHED}
          onOpenLog={noop}
        />
      </Story>

      <Story title="Folded · running">
        <AgentMonitor
          defaultFolded
          state="running"
          agent={CLAUDE}
          steps={runningSteps}
          since={at(0)}
          now={at(8)}
          cost={0.048}
        />
      </Story>

      <Story title="Folded · needs you">
        <AgentMonitor
          defaultFolded
          state="waiting"
          agent={CLAUDE}
          steps={waitingSteps}
          since={at(0)}
          now={at(10)}
          cost={0.056}
          ask={ASK}
        />
      </Story>

      <Story title="Folded · finished">
        <AgentMonitor
          defaultFolded
          state="finished"
          agent={GPT}
          steps={recoveredSteps}
          since={at(0)}
          {...SUPPORT_FINISHED}
        />
      </Story>
    </div>
  );
}
