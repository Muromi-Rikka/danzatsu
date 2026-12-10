import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@danzatsu/agent-ui-angular/tabs";

@Component({
  selector: "dz-page",
  imports: [Tabs, TabsList, TabsTrigger, TabsContent],
  template: `
    <div style="width: 100%; max-width: 440px">
      <dz-tabs defaultValue="overview">
        <dz-tabs-list aria-label="Project sections">
          <dz-tabs-trigger value="overview">Overview</dz-tabs-trigger>
          <dz-tabs-trigger value="activity">Activity</dz-tabs-trigger>
          <dz-tabs-trigger value="settings">Settings</dz-tabs-trigger>
        </dz-tabs-list>
        <dz-tabs-content value="overview"
          >The agent reads 128 files, drafts a plan and asks for approval before it
          writes.</dz-tabs-content
        >
        <dz-tabs-content value="activity"
          >Twelve tool calls, two retries and one approval. The longest call took forty
          seconds.</dz-tabs-content
        >
        <dz-tabs-content value="settings"
          >Model, budget and approval gates for this project.</dz-tabs-content
        >
      </dz-tabs>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
