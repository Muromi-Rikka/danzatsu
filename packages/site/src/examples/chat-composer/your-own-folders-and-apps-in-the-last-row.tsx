import { useState } from "react";
import { ChatComposer, type ComposerApp } from "@danzatsu/agent-ui-blocks/chat-composer";

const GmailMark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" fill="#f1f3f4" />
    <path d="M4 18V8l8 6 8-6v10" fill="none" stroke="#c5221f" strokeWidth="2.2" />
  </svg>
);

const NotionMark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" fill="#111" />
    <path d="M7 17V7l4 2 6-2v10" fill="none" stroke="#fff" strokeWidth="2" />
  </svg>
);

const APPS: ComposerApp[] = [
  { id: "gmail", name: "Gmail", Logo: GmailMark },
  { id: "notion", name: "Notion", Logo: NotionMark },
];

const FOLDERS = ["Website relaunch", "Hiring", "Research"];

export default function Example() {
  const [folder, setFolder] = useState<string | null>("Research");
  const [apps, setApps] = useState<string[]>(["gmail"]);

  return (
    <div style={{ display: "grid", gap: 10, width: "100%", maxWidth: 640 }}>
      <ChatComposer
        folders={FOLDERS}
        folder="Research"
        onFolderChange={setFolder}
        apps={APPS}
        connectedApps={["gmail"]}
        onAppsChange={setApps}
      />
      <p>
        Folder: {folder ?? "none"} · Apps: {apps.length ? apps.join(", ") : "none"}
      </p>
    </div>
  );
}
