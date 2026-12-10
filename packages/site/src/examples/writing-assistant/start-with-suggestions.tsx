import { WritingAssistant } from "@danzatsu/agent-ui-blocks/writing-assistant";

export default function Example() {
  return (
    <div style={{ display: "grid", width: "100%", maxWidth: 640 }}>
      <WritingAssistant
        greeting="What should we write?"
        suggestions={["Shorten this paragraph", "Make it friendlier", "Translate to German"]}
      />
    </div>
  );
}
