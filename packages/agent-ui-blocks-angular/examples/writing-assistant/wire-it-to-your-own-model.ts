import { ChangeDetectionStrategy, Component } from "@angular/core";
import { WritingAssistant } from "@danzatsu/agent-ui-blocks-angular/writing-assistant";

async function respond(message: string): Promise<string> {
  const { promise, resolve } = Promise.withResolvers<void>();
  window.setTimeout(resolve, 700);
  await promise;
  return `Quill drafted a revision of “${message}”: shorter opening, one clear ask, and a friendlier closing line.`;
}

@Component({
  selector: "dz-example",
  imports: [WritingAssistant],
  template: `
    <div style="display: grid; width: 100%; max-width: 640px">
      <dz-writing-assistant
        name="Quill"
        tagline="A stand-in for your writing endpoint."
        [respond]="respond"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly respond = respond;
}
