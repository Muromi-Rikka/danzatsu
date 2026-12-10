import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@danzatsu/agent-ui-angular/tabs";

@Component({
  selector: "dz-example",
  imports: [Tabs, TabsList, TabsTrigger, TabsContent],
  template: `
    <dz-tabs defaultValue="activity">
      <dz-tabs-list variant="line" aria-label="Project sections">
        <dz-tabs-trigger value="overview">Overview</dz-tabs-trigger>
        <dz-tabs-trigger value="activity">Activity</dz-tabs-trigger>
        <dz-tabs-trigger value="settings">Settings</dz-tabs-trigger>
      </dz-tabs-list>
      <dz-tabs-content value="activity"
        >Twelve tool calls, two retries and one approval.</dz-tabs-content
      >
      <dz-tabs-content value="overview"
        >The agent reads the repository and plans its run.</dz-tabs-content
      >
      <dz-tabs-content value="settings"
        >Model, budget and approval gates for this project.</dz-tabs-content
      >
    </dz-tabs>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
