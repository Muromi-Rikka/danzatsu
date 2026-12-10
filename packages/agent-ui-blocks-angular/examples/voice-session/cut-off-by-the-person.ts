import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { VoiceSession } from "@danzatsu/agent-ui-blocks-angular/voice-session";
import type {
  VoiceLatencyPart,
  VoiceStatus,
  VoiceTurn,
} from "@danzatsu/agent-ui-blocks-angular/voice-session";

const AVATAR =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' fill='%23d9d2c7'/%3E%3Ccircle cx='20' cy='15' r='7' fill='%236a6258'/%3E%3Cpath d='M6 40c0-8 6-13 14-13s14 5 14 13z' fill='%236a6258'/%3E%3C/svg%3E";
const TEXT =
  "Refunds usually land in three to five business days, depending on your bank. You'll also get an email as soon as it is on its way, and if nothing shows up by Friday just reply to it.";
const LATENCY: VoiceLatencyPart[] = [
  { id: "endpoint", label: "Endpoint", ms: 45 },
  { id: "transcribe", label: "Transcribe", ms: 80 },
  { id: "model", label: "Model", ms: 560 },
  { id: "voice", label: "Voice", ms: 170 },
];
const PERSON: VoiceTurn = {
  id: "p1",
  speaker: "person",
  text: "Great. How long does the refund take?",
};
const BASE: VoiceTurn = { id: "a2", speaker: "agent", text: TEXT, spoken: 61, latency: LATENCY };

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
        [status]="status()"
        [turns]="[person, turn()]"
        [levels]="levels()"
        [budgetMs]="800"
        [onBargeIn]="barge"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly avatar = AVATAR;
  protected readonly agent = { id: "atlas", name: "Atlas" };
  protected readonly person = PERSON;
  protected readonly status = signal<VoiceStatus>("speaking");
  protected readonly turn = signal<VoiceTurn>(BASE);
  protected readonly levels = computed(() => ({
    person: this.status() === "speaking" ? 0 : 0.45,
    agent: this.status() === "speaking" ? 0.6 : 0,
  }));
  protected readonly barge = (): void => {
    this.turn.update((current) => ({ ...current, interrupted: true }));
    this.status.set("listening");
  };
}
