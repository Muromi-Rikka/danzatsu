import { ChangeDetectionStrategy, Component } from "@angular/core";
import { AgentWorkbench } from "@danzatsu/agent-ui-blocks-angular/agent-workbench";
import type {
  WorkbenchAgent,
  WorkbenchFile,
  WorkbenchStep,
  WorkbenchTool,
  WorkbenchUser,
} from "@danzatsu/agent-ui-blocks-angular/agent-workbench";

const STEPS: WorkbenchStep[] = [
  { id: "s1", label: "Reading Ryan's request", at: "user", state: "done" },
  { id: "s2", label: "Reading budget-q4.xlsx", at: "files", state: "done" },
  { id: "s3", label: "Checking Marc's calendar next week", at: "calendar", state: "done" },
  { id: "s4", label: "Booking Tue 10:30 – 11:00", at: "calendar", state: "done" },
  { id: "s5", label: "Sharing budget-q4.xlsx with Marc", at: "drive", state: "done" },
  { id: "s6", label: "Sending the invite to Marc", at: "gmail", state: "done" },
];

const FILES: WorkbenchFile[] = [
  {
    id: "budget",
    name: "budget-q4.xlsx",
    meta: "48 KB",
    details: [
      { label: "Type", value: "Excel spreadsheet" },
      { label: "Added by", value: "Ryan Brooks" },
    ],
  },
];

const TOOLS: WorkbenchTool[] = [
  {
    id: "gmail",
    name: "Gmail",
    scope: "Read & send · ryan@lumen.co",
    last: "Sent the invite to Marc",
    when: "Just now",
  },
  {
    id: "calendar",
    name: "Google Calendar",
    scope: "Read & book · Work",
    last: "Booked Tue 10:30 – 11:00",
    when: "Just now",
  },
  {
    id: "drive",
    name: "Google Drive",
    scope: "Read & share · Finance",
    last: "Shared budget-q4.xlsx",
    when: "Just now",
  },
];

const AGENT: WorkbenchAgent = {
  id: "assistant",
  name: "Assistant",
  subtitle: "Works in your Google account",
  details: [
    { label: "Model", value: "Kimi K2.5" },
    { label: "Finished", value: "9:43 AM" },
  ],
};

const USER: WorkbenchUser = {
  name: "Ryan Brooks",
  message: "Find 30 minutes with Marc next week and send him the Q4 budget.",
};

@Component({
  selector: "dz-example",
  imports: [AgentWorkbench],
  template: `
    <dz-agent-workbench
      title="Agent workbench · finished"
      [user]="user"
      [agent]="agent"
      [steps]="steps"
      done
      [files]="files"
      [tools]="tools"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly user = USER;
  protected readonly agent = AGENT;
  protected readonly steps = STEPS;
  protected readonly files = FILES;
  protected readonly tools = TOOLS;
}
