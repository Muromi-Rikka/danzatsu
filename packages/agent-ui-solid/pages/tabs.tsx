import { Tabs, TabsContent, TabsList, TabsTrigger } from "@danzatsu/agent-ui-solid/tabs";

export default function Page() {
  return (
    <div style={{ width: "100%", "max-width": "440px" }}>
      <Tabs defaultValue="overview">
        <TabsList aria-label="Project sections">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          The agent reads 128 files, drafts a plan and asks for approval before it writes.
        </TabsContent>
        <TabsContent value="activity">
          Twelve tool calls, two retries and one approval. The longest call took forty seconds.
        </TabsContent>
        <TabsContent value="settings">
          Model, budget and approval gates for this project.
        </TabsContent>
      </Tabs>
    </div>
  );
}
