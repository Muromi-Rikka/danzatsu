/* oxlint-disable unicorn/prefer-add-event-listener typescript/no-unsafe-type-assertion */

import { For, Show, createEffect, createSignal, createUniqueId, onSettled } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/writing-assistant/writing-assistant.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

export interface AssistantMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
}

export interface WritingAssistantProps {
  name?: string;
  tagline?: string;
  greeting?: string;
  /** Chips that send themselves as a message */
  suggestions?: string[];
  placeholder?: string;
  /** Your answer for a message; a sample writer is used by default */
  respond?: (message: string) => string | Promise<string>;
  /** auto uses the browser's speech recognition when available, simulate always plays a sample take */
  speech?: "auto" | "simulate";
  /** Sentence used for simulated dictation */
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

/** The sample writer the demo ships with: a canned reply per intent. */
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

export function WritingAssistant(props: WritingAssistantProps): JSX.Element {
  const name = (): string => (props.name === undefined ? "Quill" : props.name);
  const tagline = (): string =>
    props.tagline === undefined ? "Your writing companion." : props.tagline;
  const greeting = (): string =>
    props.greeting === undefined ? "What should we write?" : props.greeting;
  const suggestions = (): string[] =>
    props.suggestions === undefined ? DEFAULT_SUGGESTIONS : props.suggestions;
  const placeholder = (): string =>
    props.placeholder === undefined ? "Ask anything…" : props.placeholder;
  const respond = (): ((message: string) => string | Promise<string>) =>
    props.respond === undefined ? sampleRespond : props.respond;
  const speech = (): "auto" | "simulate" => (props.speech === undefined ? "auto" : props.speech);
  const dictation = (): string =>
    props.dictation === undefined ? DEFAULT_DICTATION : props.dictation;

  const [messages, setMessages] = createSignal<AssistantMessage[]>([]);
  const [draft, setDraft] = createSignal("");
  const [transcript, setTranscript] = createSignal("");
  const [listening, setListening] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [typing, setTyping] = createSignal<TypingState | null>(null);
  let seq = 1;
  let feedEl: HTMLDivElement | undefined;
  let fieldEl: HTMLTextAreaElement | undefined;
  let recognition: RecognitionLike | null = null;
  let finalText = "";
  let timers: number[] = [];
  const gradientId = `ui-wac${createUniqueId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const later = (callback: () => void, delay: number): number => {
    const id = window.setTimeout(callback, delay);
    timers.push(id);
    return id;
  };

  onSettled(() => () => {
    for (const timer of timers) window.clearTimeout(timer);
    recognition?.abort?.();
  });

  createEffect(
    () => [draft(), transcript(), listening()] as const,
    (_values) => {
      const field = fieldEl;
      if (!field) return;
      const isListening = _values[2];
      field.style.height = "auto";
      field.style.height = `${Math.min(field.scrollHeight, 88)}px`;
      if (isListening || document.activeElement !== field) field.scrollTop = field.scrollHeight;
    },
  );

  createEffect(
    () => [messages(), typing()] as const,
    () => {
      feedEl?.scrollTo({ top: feedEl.scrollHeight, behavior: "smooth" });
    },
  );

  const chatting = (): boolean => messages().length > 0;

  createEffect(chatting, (isChatting) => {
    const element = feedEl;
    if (!element || !isChatting) return undefined;
    let height = element.clientHeight;
    const observer = new ResizeObserver(() => {
      if (element.clientHeight < height) element.scrollTop = element.scrollHeight;
      height = element.clientHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  });

  const send = async (raw: string): Promise<void> => {
    const text = raw.trim();
    if (!text || busy()) return;
    setDraft(() => "");
    setTranscript(() => "");
    const userMessage: AssistantMessage = { id: seq++, role: "user", text };
    setMessages((list) => [...list, userMessage]);
    setBusy(() => true);
    let reply: string;
    try {
      const wait = Promise.withResolvers<string>();
      later(() => wait.resolve(""), 700);
      const [answer] = await Promise.all([Promise.resolve(respond()(text)), wait.promise]);
      reply = typeof answer === "string" ? answer : String(answer ?? "");
    } catch {
      reply = "Couldn't write a reply – try again.";
    }
    if (!reply.trim()) {
      setBusy(() => false);
      return;
    }
    const id = seq++;
    setMessages((list) => [...list, { id, role: "assistant", text: reply }]);
    const words = wordify(reply).length;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || words < 2) {
      setTyping(() => null);
      setBusy(() => false);
      return;
    }
    let shown = 0;
    const interval = window.setInterval(() => {
      shown += 1;
      if (shown <= words) {
        setTyping(() => ({ id, words: shown }));
        return;
      }
      window.clearInterval(interval);
      setTyping(() => null);
      setBusy(() => false);
    }, 38);
    timers.push(interval);
  };

  const commitDictation = (text: string): void => {
    setListening(() => false);
    setTranscript(() => "");
    if (!text.trim()) return;
    setDraft(() => text.trim());
    later(() => void send(text), 450);
  };

  const simulatedDictation = (): void => {
    setListening(() => true);
    setDraft(() => "");
    const words = dictation().split(/\s+/);
    words.forEach((_, at) => {
      later(() => setTranscript(() => words.slice(0, at + 1).join(" ")), 260 + at * 170);
    });
    later(() => commitDictation(dictation()), 260 + words.length * 170 + 500);
  };

  const startDictation = (): void => {
    if (busy()) return;
    const source = window as unknown as {
      SpeechRecognition?: new () => RecognitionLike;
      webkitSpeechRecognition?: new () => RecognitionLike;
    };
    const Recognition =
      speech() === "auto"
        ? (source.SpeechRecognition ?? source.webkitSpeechRecognition)
        : undefined;
    if (!Recognition) {
      simulatedDictation();
      return;
    }
    const instance = new Recognition();
    instance.lang = navigator.language || "en-US";
    instance.interimResults = true;
    instance.continuous = false;
    finalText = "";
    instance.onresult = (event) => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]!;
        if (result.isFinal) finalText += result[0].transcript;
        else interim += result[0].transcript;
      }
      setTranscript(() => `${finalText}${interim}`);
    };
    instance.onerror = (event) => {
      recognition = null;
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed" ||
        event.error === "network"
      ) {
        simulatedDictation();
        return;
      }
      setListening(() => false);
    };
    instance.onend = () => {
      if (recognition !== instance) return;
      recognition = null;
      commitDictation(finalText);
    };
    recognition = instance;
    setDraft(() => "");
    setTranscript(() => "");
    setListening(() => true);
    try {
      instance.start();
    } catch {
      recognition = null;
      simulatedDictation();
    }
  };

  const stopDictation = (): void => {
    recognition?.stop();
  };

  const newChat = (): void => {
    for (const timer of timers) window.clearTimeout(timer);
    timers = [];
    recognition?.abort?.();
    recognition = null;
    setMessages(() => []);
    setDraft(() => "");
    setTranscript(() => "");
    setListening(() => false);
    setBusy(() => false);
    setTyping(() => null);
  };

  const textOf = (message: AssistantMessage): string => {
    const current = typing();
    return current?.id === message.id
      ? wordify(message.text).slice(0, current.words).join("")
      : message.text;
  };

  const fieldKey = (event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }): void => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void send(draft());
    }
  };

  return (
    <div class={cn("ui-wac", props.className)} data-chat={chatting() ? "" : undefined}>
      <header class="ui-wac__head">
        <div class="ui-wac__id">
          <h3 class="ui-wac__name">
            <svg class="ui-wac__mark" viewBox="0 0 16 16" aria-hidden="true">
              <defs>
                <linearGradient
                  id={gradientId}
                  x1="2"
                  y1="2"
                  x2="14"
                  y2="14"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stop-color="var(--ui-wac-pink)" />
                  <stop offset="0.5" stop-color="var(--ui-wac-violet)" />
                  <stop offset="1" stop-color="var(--ui-wac-blue)" />
                </linearGradient>
              </defs>
              <path
                fill={`url(#${gradientId})`}
                d="M8 1.5c.3 2.9 1.6 4.2 4.5 4.5-2.9.3-4.2 1.6-4.5 4.5-.3-2.9-1.6-4.2-4.5-4.5 2.9-.3 4.2-1.6 4.5-4.5Z"
              />
              <path
                fill={`url(#${gradientId})`}
                d="M12.25 10c.13 1.3.7 1.87 2 2-1.3.13-1.87.7-2 2-.13-1.3-.7-1.87-2-2 1.3-.13 1.87-.7 2-2Z"
              />
            </svg>
            <span class="ui-wac__name-text" title={name()}>
              {name()}
            </span>
          </h3>
          <p class="ui-wac__tagline" title={tagline()}>
            {tagline()}
          </p>
        </div>
        <Button
          unstyled
          type="button"
          class="ui-wac__new"
          aria-label="New chat"
          onClick={newChat}
          tabindex={chatting() ? 0 : -1}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Button>
      </header>
      <div class="ui-wac__body">
        <div class="ui-wac__glow" aria-hidden="true">
          <span class="ui-wac__blob ui-wac__blob--pink" />
          <span class="ui-wac__blob ui-wac__blob--violet" />
          <span class="ui-wac__blob ui-wac__blob--blue" />
        </div>
        <div class="ui-wac__content">
          <Show
            when={chatting()}
            fallback={
              <div class="ui-wac__welcome">
                <p class="ui-wac__greeting" dir="auto">
                  {greeting()}
                </p>
                <Show when={suggestions().length > 0}>
                  <div class="ui-wac__chips">
                    <For each={suggestions()}>
                      {(suggestion) => (
                        <Button
                          unstyled
                          type="button"
                          class="ui-wac__chip"
                          title={suggestion}
                          dir="auto"
                          onClick={() => void send(suggestion)}
                        >
                          {suggestion}
                        </Button>
                      )}
                    </For>
                  </div>
                </Show>
              </div>
            }
          >
            <div
              ref={(element) => {
                feedEl = element;
              }}
              class="ui-wac__messages"
              aria-live="polite"
            >
              <For each={messages()} keyed={(message) => message.id}>
                {(message) => (
                  <p class={`ui-wac__msg ui-wac__msg--${message().role}`} dir="auto">
                    {textOf(message())}
                  </p>
                )}
              </For>
              <Show when={busy() && !typing() && messages().at(-1)?.role === "user"}>
                <p class="ui-wac__msg ui-wac__msg--assistant ui-wac__typing" aria-label="Writing">
                  <span class="ui-wac__shimmer" data-text="Writing…" aria-hidden="true">
                    Writing…
                  </span>
                </p>
              </Show>
            </div>
          </Show>
        </div>
        <form
          class="ui-wac__row"
          onSubmit={(event) => {
            event.preventDefault();
            void send(draft());
          }}
        >
          <div class="ui-wac__field" data-listening={listening() ? "" : undefined}>
            <Textarea
              unstyled
              ref={(element) => {
                fieldEl = element;
              }}
              rows={1}
              value={listening() ? transcript() : draft()}
              readonly={listening()}
              onInput={(event) => setDraft(() => event.currentTarget.value)}
              onKeyDown={fieldKey}
              placeholder={listening() ? "Listening…" : placeholder()}
              aria-label="Message"
              dir="auto"
            />
          </div>
          <Button
            unstyled
            type="button"
            class="ui-wac__mic"
            data-listening={listening() ? "" : undefined}
            aria-pressed={listening() ? "true" : "false"}
            aria-label={listening() ? "Stop dictation" : "Dictate"}
            onClick={() => (listening() ? stopDictation() : startDictation())}
            disabled={busy() && !listening()}
          >
            <span class="ui-wac__pulse" aria-hidden="true" />
            <Show
              when={listening()}
              fallback={
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3ZM6 11.5a6 6 0 0 0 12 0M12 17.5v3" />
                </svg>
              }
            >
              <span class="ui-wac__wave" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </Show>
          </Button>
          <Show when={draft() && !listening()}>
            <Button unstyled type="submit" class="ui-wac__send" aria-label="Send" disabled={busy()}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 19V5.5M6 11c0 0 4.4-6 6-6s6 6 6 6" />
              </svg>
            </Button>
          </Show>
        </form>
      </div>
    </div>
  );
}
