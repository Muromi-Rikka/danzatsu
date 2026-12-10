import { WritingAssistant } from "@danzatsu/agent-ui-blocks/writing-assistant";

export default function Example() {
  return (
    <div style={{ display: "grid", width: "100%", maxWidth: 640 }}>
      <WritingAssistant
        name="Quill"
        tagline="A stand-in for your writing endpoint."
        respond={async (message) => {
          const { promise, resolve } = Promise.withResolvers<void>();
          window.setTimeout(resolve, 700);
          await promise;
          return `Quill drafted a revision of “${message}”: shorter opening, one clear ask, and a friendlier closing line.`;
        }}
      />
    </div>
  );
}
