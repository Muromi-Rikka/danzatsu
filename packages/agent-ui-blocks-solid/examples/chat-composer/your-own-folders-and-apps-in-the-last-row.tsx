import { createSignal } from "solid-js";
import type { JSX } from "@solidjs/web";
import { ChatComposer, type ComposerApp } from "@danzatsu/agent-ui-blocks-solid/chat-composer";

const GmailMark = (): JSX.Element => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" fill="#f1f3f4" />
    <path d="M4 18V8l8 6 8-6v10" fill="none" stroke="#c5221f" stroke-width="2.2" />
  </svg>
);

const NotionMark = (): JSX.Element => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" fill="#111" />
    <path d="M7 17V7l4 2 6-2v10" fill="none" stroke="#fff" stroke-width="2" />
  </svg>
);

const APPS: ComposerApp[] = [
  { id: "gmail", name: "Gmail", Logo: GmailMark },
  { id: "notion", name: "Notion", Logo: NotionMark },
];

const FOLDERS = ["Website relaunch", "Hiring", "Research"];

export default function Example() {
  const [folder, setFolder] = createSignal<string | null>("Research");
  const [apps, setApps] = createSignal<string[]>(["gmail"]);

  return (
    <div style={{ display: "grid", gap: "10px", width: "100%", "max-width": "640px" }}>
      <ChatComposer
        folders={FOLDERS}
        folder="Research"
        onFolderChange={setFolder}
        apps={APPS}
        connectedApps={["gmail"]}
        onAppsChange={setApps}
      />
      <p>
        Folder: {folder() ?? "none"} · Apps: {apps().length ? apps().join(", ") : "none"}
      </p>
    </div>
  );
}
