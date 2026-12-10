import { defineComponent, h, ref, shallowRef } from "vue";
import {
  VoiceSession,
  type VoiceLatencyPart,
  type VoiceStatus,
  type VoiceTurn,
} from "@danzatsu/agent-ui-blocks-vue/voice-session";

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

const BASE: VoiceTurn = {
  id: "a2",
  speaker: "agent",
  text: TEXT,
  spoken: 61,
  latency: LATENCY,
};

export default defineComponent({
  name: "Example",
  setup() {
    const status = ref<VoiceStatus>("speaking");
    const turn = shallowRef<VoiceTurn>(BASE);

    return () =>
      h("div", { style: { width: "480px", maxWidth: "100%" } }, [
        h(VoiceSession, {
          agent: { id: "atlas", name: "Atlas" },
          subtitle: "Billing support",
          personName: "Maya",
          personAvatar: AVATAR,
          status: status.value,
          turns: [PERSON, turn.value],
          levels: {
            person: status.value === "speaking" ? 0 : 0.45,
            agent: status.value === "speaking" ? 0.6 : 0,
          },
          budgetMs: 800,
          onBargeIn: () => {
            turn.value = { ...turn.value, interrupted: true };
            status.value = "listening";
          },
        }),
      ]);
  },
});
