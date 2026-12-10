import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { VoiceSession } from "@danzatsu/agent-ui-blocks-angular/voice-session";
import type { VoiceLatencyPart, VoiceTurn } from "@danzatsu/agent-ui-blocks-angular/voice-session";

const AVATAR =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' fill='%23d9d2c7'/%3E%3Ccircle cx='20' cy='15' r='7' fill='%236a6258'/%3E%3Cpath d='M6 40c0-8 6-13 14-13s14 5 14 13z' fill='%236a6258'/%3E%3C/svg%3E";
const TEXT =
  "Refunds usually land in three to five business days, depending on your bank. You'll also get an email as soon as it is on its way.";
const LATENCY: VoiceLatencyPart[] = [
  { id: "endpoint", label: "Endpoint", ms: 40 },
  { id: "transcribe", label: "Transcribe", ms: 80 },
  { id: "model", label: "Model", ms: 560 },
  { id: "voice", label: "Voice", ms: 170 },
];
const PERSON: VoiceTurn = {
  id: "p1",
  speaker: "person",
  text: "Great. How long does the refund take?",
};

@Component({
  selector: "dz-example",
  imports: [VoiceSession],
  template: `
    <div style="width: 480px; max-width: 100%">
      <dz-voice-session
        [agent]="agent"
        subtitle="Billing support"
        personName="Maya"
        [personAvatar]="avatar"
        status="speaking"
        [turns]="turns()"
        [levels]="{ person: 0, agent: 0.6 }"
        [budgetMs]="800"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly avatar = AVATAR;
  protected readonly agent = { id: "atlas", name: "Atlas" };
  protected readonly spoken = signal(24);
  protected readonly turns = computed<VoiceTurn[]>(() => [
    PERSON,
    { id: "a2", speaker: "agent", text: TEXT, spoken: this.spoken(), latency: LATENCY },
  ]);

  constructor() {
    effect((onCleanup) => {
      const id = window.setInterval(
        () =>
          this.spoken.update((value) =>
            value >= TEXT.length ? 0 : Math.min(TEXT.length, value + 2),
          ),
        110,
      );
      onCleanup(() => window.clearInterval(id));
    });
  }
}
