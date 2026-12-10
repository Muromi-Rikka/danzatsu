import { defineComponent, h, onScopeDispose, ref } from "vue";
import {
  VoiceSession,
  type VoiceLatencyPart,
  type VoiceTurn,
} from "@danzatsu/agent-ui-blocks-vue/voice-session";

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

export default defineComponent({
  name: "Example",
  setup() {
    const spoken = ref(24);
    const id = setInterval(() => {
      spoken.value = spoken.value >= TEXT.length ? 0 : Math.min(TEXT.length, spoken.value + 2);
    }, 110);
    onScopeDispose(() => clearInterval(id));

    const turns = (): VoiceTurn[] => [
      PERSON,
      {
        id: "a2",
        speaker: "agent",
        text: TEXT,
        spoken: spoken.value,
        latency: LATENCY,
      },
    ];

    return () =>
      h("div", { style: { width: "480px", maxWidth: "100%" } }, [
        h(VoiceSession, {
          agent: { id: "atlas", name: "Atlas" },
          subtitle: "Billing support",
          personName: "Maya",
          personAvatar: AVATAR,
          status: "speaking",
          turns: turns(),
          levels: { person: 0, agent: 0.6 },
          budgetMs: 800,
        }),
      ]);
  },
});
