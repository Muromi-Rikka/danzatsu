import { WritingAssistant } from "@danzatsu/agent-ui-blocks-solid/writing-assistant";

export default function Example() {
  return (
    <div style={{ display: "grid", width: "100%", "max-width": "640px" }}>
      <WritingAssistant
        greeting="What should we write?"
        suggestions={["Shorten this paragraph", "Make it friendlier", "Translate to German"]}
      />
    </div>
  );
}
