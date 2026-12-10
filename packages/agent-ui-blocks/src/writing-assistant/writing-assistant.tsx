"use client";

/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/writing-assistant/writing-assistant.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Textarea } from "@danzatsu/agent-ui/textarea";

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

export function WritingAssistant({
  name = "Quill",
  tagline = "Your writing companion.",
  greeting = "What should we write?",
  suggestions = DEFAULT_SUGGESTIONS,
  placeholder = "Ask anything…",
  respond = sampleRespond,
  speech = "auto",
  dictation = DEFAULT_DICTATION,
  className,
}: WritingAssistantProps): ReactNode {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState<TypingState | null>(null);
  const seq = useRef(1);
  const feed = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<RecognitionLike | null>(null);
  const finalRef = useRef("");
  const timers = useRef<number[]>([]);
  const gradientId = `ui-wac${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const later = (callback: () => void, delay: number): number => {
    const id = window.setTimeout(callback, delay);
    timers.current.push(id);
    return id;
  };

  useEffect(
    () => () => {
      for (const timer of timers.current) window.clearTimeout(timer);
      recognitionRef.current?.abort?.();
    },
    [],
  );

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 88)}px`;
    if (listening || document.activeElement !== field) field.scrollTop = field.scrollHeight;
  }, [draft, transcript, listening]);

  useEffect(() => {
    const element = feed.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  const chatting = messages.length > 0;
  useEffect(() => {
    const element = feed.current;
    if (!element) return undefined;
    let height = element.clientHeight;
    const observer = new ResizeObserver(() => {
      if (element.clientHeight < height) element.scrollTop = element.scrollHeight;
      height = element.clientHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [chatting]);

  const send = async (raw: string): Promise<void> => {
    const text = raw.trim();
    if (!text || busy) return;
    setDraft("");
    setTranscript("");
    const userMessage: AssistantMessage = { id: seq.current++, role: "user", text };
    setMessages((list) => [...list, userMessage]);
    setBusy(true);
    let reply: string;
    try {
      const [answer] = await Promise.all([
        Promise.resolve(respond(text)),
        new Promise<string>((resolve) => {
          later(() => resolve(""), 700);
        }),
      ]);
      reply = typeof answer === "string" ? answer : String(answer ?? "");
    } catch {
      reply = "Couldn't write a reply – try again.";
    }
    if (!reply.trim()) {
      setBusy(false);
      return;
    }
    const id = seq.current++;
    setMessages((list) => [...list, { id, role: "assistant", text: reply }]);
    const words = wordify(reply).length;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || words < 2) {
      setTyping(null);
      setBusy(false);
      return;
    }
    let shown = 0;
    // react-doctor-disable-next-line effect-needs-cleanup -- the interval is pushed into `timers` and cleared by the unmount effect and newChat.
    const interval = window.setInterval(() => {
      shown += 1;
      if (shown <= words) {
        setTyping({ id, words: shown });
        return;
      }
      window.clearInterval(interval);
      setTyping(null);
      setBusy(false);
    }, 38);
    timers.current.push(interval);
  };

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void send(draft);
  };

  const commitDictation = (text: string): void => {
    setListening(false);
    setTranscript("");
    if (!text.trim()) return;
    setDraft(text.trim());
    later(() => void send(text), 450);
  };

  const simulatedDictation = (): void => {
    setListening(true);
    setDraft("");
    const words = dictation.split(/\s+/);
    words.forEach((_, at) => {
      later(() => setTranscript(words.slice(0, at + 1).join(" ")), 260 + at * 170);
    });
    later(() => commitDictation(dictation), 260 + words.length * 170 + 500);
  };

  const startDictation = (): void => {
    if (busy) return;
    const source = window as unknown as {
      SpeechRecognition?: new () => RecognitionLike;
      webkitSpeechRecognition?: new () => RecognitionLike;
    };
    const Recognition =
      speech === "auto" ? (source.SpeechRecognition ?? source.webkitSpeechRecognition) : undefined;
    if (!Recognition) {
      simulatedDictation();
      return;
    }
    const recognition = new Recognition();
    recognition.lang = navigator.language || "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    finalRef.current = "";
    recognition.onresult = (event) => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]!;
        if (result.isFinal) finalRef.current += result[0].transcript;
        else interim += result[0].transcript;
      }
      setTranscript(`${finalRef.current}${interim}`);
    };
    recognition.onerror = (event) => {
      recognitionRef.current = null;
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed" ||
        event.error === "network"
      ) {
        simulatedDictation();
        return;
      }
      setListening(false);
    };
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      recognitionRef.current = null;
      commitDictation(finalRef.current);
    };
    recognitionRef.current = recognition;
    setDraft("");
    setTranscript("");
    setListening(true);
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      simulatedDictation();
    }
  };

  const stopDictation = (): void => {
    recognitionRef.current?.stop();
  };

  const newChat = (): void => {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
    recognitionRef.current?.abort?.();
    recognitionRef.current = null;
    setMessages([]);
    setDraft("");
    setTranscript("");
    setListening(false);
    setBusy(false);
    setTyping(null);
  };

  const textOf = (message: AssistantMessage): string =>
    typing?.id === message.id
      ? wordify(message.text).slice(0, typing.words).join("")
      : message.text;

  const fieldKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(draft);
    }
  };

  return (
    <div className={cn("ui-wac", className)} data-chat={chatting ? "" : undefined}>
      <header className="ui-wac__head">
        <div className="ui-wac__id">
          <h3 className="ui-wac__name">
            <svg className="ui-wac__mark" viewBox="0 0 16 16" aria-hidden="true">
              <defs>
                <linearGradient
                  id={gradientId}
                  x1="2"
                  y1="2"
                  x2="14"
                  y2="14"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="var(--ui-wac-pink)" />
                  <stop offset="0.5" stopColor="var(--ui-wac-violet)" />
                  <stop offset="1" stopColor="var(--ui-wac-blue)" />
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
            <span className="ui-wac__name-text" title={name}>
              {name}
            </span>
          </h3>
          <p className="ui-wac__tagline" title={tagline}>
            {tagline}
          </p>
        </div>
        <Button
          unstyled
          type="button"
          className="ui-wac__new"
          aria-label="New chat"
          onClick={newChat}
          tabIndex={chatting ? 0 : -1}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Button>
      </header>
      <div className="ui-wac__body">
        <div className="ui-wac__glow" aria-hidden="true">
          <span className="ui-wac__blob ui-wac__blob--pink" />
          <span className="ui-wac__blob ui-wac__blob--violet" />
          <span className="ui-wac__blob ui-wac__blob--blue" />
        </div>
        <div className="ui-wac__content">
          {chatting ? (
            <div className="ui-wac__messages" ref={feed} aria-live="polite">
              {messages.map((message) => (
                <p
                  className={`ui-wac__msg ui-wac__msg--${message.role}`}
                  dir="auto"
                  key={message.id}
                >
                  {textOf(message)}
                </p>
              ))}
              {busy && !typing && messages.at(-1)?.role === "user" ? (
                <p
                  className="ui-wac__msg ui-wac__msg--assistant ui-wac__typing"
                  aria-label="Writing"
                >
                  <span className="ui-wac__shimmer" data-text="Writing…" aria-hidden="true">
                    Writing…
                  </span>
                </p>
              ) : null}
            </div>
          ) : (
            <div className="ui-wac__welcome">
              <p className="ui-wac__greeting" dir="auto">
                {greeting}
              </p>
              {suggestions.length > 0 ? (
                <div className="ui-wac__chips">
                  {suggestions.map((suggestion, index) => (
                    <Button
                      unstyled
                      type="button"
                      className="ui-wac__chip"
                      title={suggestion}
                      dir="auto"
                      onClick={() => void send(suggestion)}
                      key={`${index}-${suggestion}`}
                    >
                      {suggestion}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </div>
        <form className="ui-wac__row" onSubmit={submit}>
          <div className="ui-wac__field" data-listening={listening ? "" : undefined}>
            <Textarea
              unstyled
              ref={fieldRef}
              rows={1}
              value={listening ? transcript : draft}
              readOnly={listening}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={fieldKey}
              placeholder={listening ? "Listening…" : placeholder}
              aria-label="Message"
              dir="auto"
            />
          </div>
          <Button
            unstyled
            type="button"
            className="ui-wac__mic"
            data-listening={listening ? "" : undefined}
            aria-pressed={listening}
            aria-label={listening ? "Stop dictation" : "Dictate"}
            onClick={listening ? stopDictation : startDictation}
            disabled={busy && !listening}
          >
            <span className="ui-wac__pulse" aria-hidden="true" />
            {listening ? (
              <span className="ui-wac__wave" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3ZM6 11.5a6 6 0 0 0 12 0M12 17.5v3" />
              </svg>
            )}
          </Button>
          {draft && !listening ? (
            <Button
              unstyled
              type="submit"
              className="ui-wac__send"
              aria-label="Send"
              disabled={busy}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 19V5.5M6 11c0 0 4.4-6 6-6s6 6 6 6" />
              </svg>
            </Button>
          ) : null}
        </form>
      </div>
    </div>
  );
}
