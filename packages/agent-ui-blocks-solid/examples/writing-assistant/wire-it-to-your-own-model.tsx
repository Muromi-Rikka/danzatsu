import { WritingAssistant } from "@danzatsu/agent-ui-blocks-solid/writing-assistant";

async function respond(message: string): Promise<string> {
  const { promise, resolve } = Promise.withResolvers<void>();
  window.setTimeout(resolve, 700);
  await promise;
  return `Quill drafted a revision of “${message}”: shorter opening, one clear ask, and a friendlier closing line.`;
}

export default function Example() {
  return (
    <div style={{ display: "grid", width: "100%", "max-width": "640px" }}>
      <WritingAssistant
        name="Quill"
        tagline="A stand-in for your writing endpoint."
        respond={respond}
      />
    </div>
  );
}
