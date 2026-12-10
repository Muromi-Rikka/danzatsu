import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  ref,
  useId,
  watch,
  type PropType,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/writing-assistant/writing-assistant.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

export interface AssistantMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
}

export interface WritingAssistantProps {
  name?: string;
  tagline?: string;
  greeting?: string;
  suggestions?: string[];
  placeholder?: string;
  respond?: (message: string) => string | Promise<string>;
  speech?: "auto" | "simulate";
  dictation?: string;
  className?: string;
}

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort?(): void;
}

const DEFAULT_SUGGESTIONS = ["Polish my email", "Make it shorter", "Fix the tone", "Draft a reply"];
const DEFAULT_DICTATION = "Write a friendly reminder that the report is due on Friday";

const wordify = (text: string): string[] => text.match(/\s*\S+\s*/g) ?? [];

function sampleRespond(message: string): string {
  const text = message.toLowerCase();
  if (text.includes("remind")) {
    return "Hi team, just a friendly nudge: the report is due this Friday. If anything is holding you up, let me know today and we'll sort it out together. Thanks!";
  }
  if (text.includes("shorter") || text.includes("short")) {
    return "Here's a tighter version: “Thanks for the quick turnaround – the new draft reads much better. Let's ship it Friday.”";
  }
  if (text.includes("tone")) {
    return "I softened the opening and swapped the direct ask for a question, so it sounds friendly but still clear about the deadline.";
  }
  if (text.includes("reply")) {
    return "Hi Sam, thanks for the update! Thursday works for me – I'll bring the revised numbers so we can decide on the spot.";
  }
  if (text.includes("email") || text.includes("polish")) {
    return "I fixed two typos, split the long second paragraph and moved your main ask to the first line, so it's the first thing they read.";
  }
  return "Got it. Here's a first draft – tell me if it should sound more formal, shorter or more playful, and I'll adjust it.";
}

interface TypingState {
  id: number;
  words: number;
}

export const WritingAssistant = defineComponent({
  name: "WritingAssistant",
  inheritAttrs: false,
  props: {
    name: { type: String, default: "Quill" },
    tagline: { type: String, default: "Your writing companion." },
    greeting: { type: String, default: "What should we write?" },
    suggestions: { type: Array as PropType<string[]>, default: () => DEFAULT_SUGGESTIONS },
    placeholder: { type: String, default: "Ask anything…" },
    respond: {
      type: Function as PropType<(message: string) => string | Promise<string>>,
      default: sampleRespond,
    },
    speech: { type: String as PropType<"auto" | "simulate">, default: "auto" },
    dictation: { type: String, default: DEFAULT_DICTATION },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const messages = ref<AssistantMessage[]>([]);
    const draft = ref("");
    const transcript = ref("");
    const listening = ref(false);
    const busy = ref(false);
    const typing = ref<TypingState | null>(null);
    let seq = 1;
    const feed = ref<HTMLDivElement | null>(null);
    const fieldRef = ref<HTMLTextAreaElement | null>(null);
    let recognition: RecognitionLike | null = null;
    let finalText = "";
    let timers: Array<ReturnType<typeof setTimeout>> = [];
    const gradientId = `ui-wac${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

    const later = (callback: () => void, delay: number) => {
      const id = setTimeout(callback, delay);
      timers.push(id);
      return id;
    };

    onScopeDispose(() => {
      for (const timer of timers) clearTimeout(timer);
      recognition?.abort?.();
    });

    const resizeField = (): void => {
      const field = fieldRef.value;
      if (!field) return;
      field.style.height = "auto";
      field.style.height = `${Math.min(field.scrollHeight, 88)}px`;
      if (listening.value || document.activeElement !== field) field.scrollTop = field.scrollHeight;
    };

    watch([draft, transcript, listening], resizeField, { flush: "post" });
    onMounted(resizeField);

    watch(
      [messages, typing],
      () => {
        const element = feed.value;
        if (element) element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
      },
      { flush: "post" },
    );

    const chatting = computed(() => messages.value.length > 0);

    let observer: ResizeObserver | undefined;
    watch(
      chatting,
      () => {
        observer?.disconnect();
        observer = undefined;
        const element = feed.value;
        if (!element || typeof ResizeObserver === "undefined") return;
        let height = element.clientHeight;
        observer = new ResizeObserver(() => {
          if (element.clientHeight < height) element.scrollTop = element.scrollHeight;
          height = element.clientHeight;
        });
        observer.observe(element);
      },
      { flush: "post", immediate: true },
    );
    onScopeDispose(() => observer?.disconnect());

    const commitDictation = (text: string): void => {
      listening.value = false;
      transcript.value = "";
      if (!text.trim()) return;
      draft.value = text.trim();
      later(() => void send(text), 450);
    };

    const simulatedDictation = (): void => {
      listening.value = true;
      draft.value = "";
      const words = props.dictation.split(/\s+/);
      words.forEach((_, at) => {
        later(
          () => {
            transcript.value = words.slice(0, at + 1).join(" ");
          },
          260 + at * 170,
        );
      });
      later(() => commitDictation(props.dictation), 260 + words.length * 170 + 500);
    };

    const startDictation = (): void => {
      if (busy.value) return;
      const source = window as unknown as {
        SpeechRecognition?: new () => RecognitionLike;
        webkitSpeechRecognition?: new () => RecognitionLike;
      };
      const Recognition =
        props.speech === "auto"
          ? (source.SpeechRecognition ?? source.webkitSpeechRecognition)
          : undefined;
      if (!Recognition) {
        simulatedDictation();
        return;
      }
      const next = new Recognition();
      next.lang = navigator.language || "en-US";
      next.interimResults = true;
      next.continuous = false;
      finalText = "";
      next.onresult = (event) => {
        let interim = "";
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index]!;
          if (result.isFinal) finalText += result[0].transcript;
          else interim += result[0].transcript;
        }
        transcript.value = `${finalText}${interim}`;
      };
      next.onerror = (event) => {
        recognition = null;
        if (
          event.error === "not-allowed" ||
          event.error === "service-not-allowed" ||
          event.error === "network"
        ) {
          simulatedDictation();
          return;
        }
        listening.value = false;
      };
      next.onend = () => {
        if (recognition !== next) return;
        recognition = null;
        commitDictation(finalText);
      };
      recognition = next;
      draft.value = "";
      transcript.value = "";
      listening.value = true;
      try {
        next.start();
      } catch {
        recognition = null;
        simulatedDictation();
      }
    };

    const stopDictation = (): void => {
      recognition?.stop();
    };

    const newChat = (): void => {
      for (const timer of timers) clearTimeout(timer);
      timers = [];
      recognition?.abort?.();
      recognition = null;
      messages.value = [];
      draft.value = "";
      transcript.value = "";
      listening.value = false;
      busy.value = false;
      typing.value = null;
    };

    const textOf = (message: AssistantMessage): string => {
      const state = typing.value;
      return state?.id === message.id
        ? wordify(message.text).slice(0, state.words).join("")
        : message.text;
    };

    const send = async (raw: string): Promise<void> => {
      const text = raw.trim();
      if (!text || busy.value) return;
      draft.value = "";
      transcript.value = "";
      const userMessage: AssistantMessage = { id: seq++, role: "user", text };
      messages.value = [...messages.value, userMessage];
      busy.value = true;
      let reply: string;
      try {
        const [answer] = await Promise.all([
          Promise.resolve(props.respond(text)),
          new Promise<string>((resolve) => {
            later(() => resolve(""), 700);
          }),
        ]);
        reply = typeof answer === "string" ? answer : String(answer ?? "");
      } catch {
        reply = "Couldn't write a reply – try again.";
      }
      if (!reply.trim()) {
        busy.value = false;
        return;
      }
      const id = seq++;
      messages.value = [...messages.value, { id, role: "assistant", text: reply }];
      const words = wordify(reply).length;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || words < 2) {
        typing.value = null;
        busy.value = false;
        return;
      }
      let shown = 0;
      const interval = setInterval(() => {
        shown += 1;
        if (shown <= words) {
          typing.value = { id, words: shown };
          return;
        }
        clearInterval(interval);
        typing.value = null;
        busy.value = false;
      }, 38);
      timers.push(interval);
    };

    const submit = (event: Event): void => {
      event.preventDefault();
      void send(draft.value);
    };

    const fieldKey = (event: KeyboardEvent): void => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        void send(draft.value);
      }
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const last = messages.value.at(-1);
      const value = listening.value ? transcript.value : draft.value;
      return h(
        "div",
        {
          ...rest,
          class: cn("ui-wac", props.className, attrClass as string | undefined),
          "data-chat": chatting.value ? "" : undefined,
        },
        [
          h("header", { class: "ui-wac__head" }, [
            h("div", { class: "ui-wac__id" }, [
              h("h3", { class: "ui-wac__name" }, [
                h("svg", { class: "ui-wac__mark", viewBox: "0 0 16 16", "aria-hidden": "true" }, [
                  h("defs", null, [
                    h(
                      "linearGradient",
                      {
                        id: gradientId,
                        x1: "2",
                        y1: "2",
                        x2: "14",
                        y2: "14",
                        gradientUnits: "userSpaceOnUse",
                      },
                      [
                        h("stop", { stopColor: "var(--ui-wac-pink)" }),
                        h("stop", { offset: "0.5", stopColor: "var(--ui-wac-violet)" }),
                        h("stop", { offset: "1", stopColor: "var(--ui-wac-blue)" }),
                      ],
                    ),
                  ]),
                  h("path", {
                    fill: `url(#${gradientId})`,
                    d: "M8 1.5c.3 2.9 1.6 4.2 4.5 4.5-2.9.3-4.2 1.6-4.5 4.5-.3-2.9-1.6-4.2-4.5-4.5 2.9-.3 4.2-1.6 4.5-4.5Z",
                  }),
                  h("path", {
                    fill: `url(#${gradientId})`,
                    d: "M12.25 10c.13 1.3.7 1.87 2 2-1.3.13-1.87.7-2 2-.13-1.3-.7-1.87-2-2 1.3-.13 1.87-.7 2-2Z",
                  }),
                ]),
                h("span", { class: "ui-wac__name-text", title: props.name }, props.name),
              ]),
              h("p", { class: "ui-wac__tagline", title: props.tagline }, props.tagline),
            ]),
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-wac__new",
                "aria-label": "New chat",
                onClick: newChat,
                tabIndex: chatting.value ? 0 : -1,
              },
              () =>
                h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
                  h("path", { d: "M12 5v14M5 12h14" }),
                ]),
            ),
          ]),
          h("div", { class: "ui-wac__body" }, [
            h("div", { class: "ui-wac__glow", "aria-hidden": "true" }, [
              h("span", { class: "ui-wac__blob ui-wac__blob--pink" }),
              h("span", { class: "ui-wac__blob ui-wac__blob--violet" }),
              h("span", { class: "ui-wac__blob ui-wac__blob--blue" }),
            ]),
            h("div", { class: "ui-wac__content" }, [
              chatting.value
                ? h(
                    "div",
                    {
                      class: "ui-wac__messages",
                      ref: feed,
                      "aria-live": "polite",
                    },
                    [
                      ...messages.value.map((message) =>
                        h(
                          "p",
                          {
                            class: `ui-wac__msg ui-wac__msg--${message.role}`,
                            dir: "auto",
                            key: message.id,
                          },
                          textOf(message),
                        ),
                      ),
                      busy.value && !typing.value && last?.role === "user"
                        ? h(
                            "p",
                            {
                              class: "ui-wac__msg ui-wac__msg--assistant ui-wac__typing",
                              "aria-label": "Writing",
                            },
                            [
                              h(
                                "span",
                                {
                                  class: "ui-wac__shimmer",
                                  "data-text": "Writing…",
                                  "aria-hidden": "true",
                                },
                                "Writing…",
                              ),
                            ],
                          )
                        : null,
                    ],
                  )
                : h("div", { class: "ui-wac__welcome" }, [
                    h("p", { class: "ui-wac__greeting", dir: "auto" }, props.greeting),
                    props.suggestions.length > 0
                      ? h(
                          "div",
                          { class: "ui-wac__chips" },
                          props.suggestions.map((suggestion, index) =>
                            h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-wac__chip",
                                title: suggestion,
                                dir: "auto",
                                onClick: () => void send(suggestion),
                                key: `${index}-${suggestion}`,
                              },
                              () => suggestion,
                            ),
                          ),
                        )
                      : null,
                  ]),
            ]),
            h("form", { class: "ui-wac__row", onSubmit: submit }, [
              h(
                "div",
                { class: "ui-wac__field", "data-listening": listening.value ? "" : undefined },
                [
                  h(Textarea, {
                    unstyled: true,
                    ref: (node: unknown) => {
                      const instance = node as { $el?: HTMLTextAreaElement } | null;
                      fieldRef.value = instance?.$el ?? (node as HTMLTextAreaElement | null);
                    },
                    rows: 1,
                    value,
                    readOnly: listening.value,
                    onInput: (event: Event) => {
                      draft.value = (event.target as HTMLTextAreaElement).value;
                    },
                    onKeydown: fieldKey,
                    placeholder: listening.value ? "Listening…" : props.placeholder,
                    "aria-label": "Message",
                    dir: "auto",
                  }),
                ],
              ),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-wac__mic",
                  "data-listening": listening.value ? "" : undefined,
                  "aria-pressed": listening.value,
                  "aria-label": listening.value ? "Stop dictation" : "Dictate",
                  onClick: listening.value ? stopDictation : startDictation,
                  disabled: busy.value && !listening.value,
                },
                () => [
                  h("span", { class: "ui-wac__pulse", "aria-hidden": "true" }),
                  listening.value
                    ? h("span", { class: "ui-wac__wave", "aria-hidden": "true" }, [
                        h("i"),
                        h("i"),
                        h("i"),
                      ])
                    : h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
                        h("path", {
                          d: "M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3ZM6 11.5a6 6 0 0 0 12 0M12 17.5v3",
                        }),
                      ]),
                ],
              ),
              draft.value && !listening.value
                ? h(
                    Button,
                    {
                      unstyled: true,
                      type: "submit",
                      className: "ui-wac__send",
                      "aria-label": "Send",
                      disabled: busy.value,
                    },
                    () =>
                      h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
                        h("path", { d: "M12 19V5.5M6 11c0 0 4.4-6 6-6s6 6 6 6" }),
                      ]),
                  )
                : null,
            ]),
          ]),
        ],
      );
    };
  },
});
