import { Tabs, TabsContent, TabsList, TabsTrigger } from "@danzatsu/agent-ui-solid/tabs";

export default function Example() {
  return (
    <Tabs defaultValue="activity">
      <TabsList variant="line" aria-label="Project sections">
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="activity">Activity</TabsTrigger>
        <TabsTrigger value="settings">Settings</TabsTrigger>
      </TabsList>
      <TabsContent value="activity">Twelve tool calls, two retries and one approval.</TabsContent>
      <TabsContent value="overview">The agent reads the repository and plans its run.</TabsContent>
      <TabsContent value="settings">Model, budget and approval gates for this project.</TabsContent>
    </Tabs>
  );
}
