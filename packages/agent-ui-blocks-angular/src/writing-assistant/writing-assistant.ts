import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/writing-assistant/writing-assistant.css";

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

interface TypingState {
  id: number;
  words: number;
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

let uid = 0;

@Component({
  selector: "dz-writing-assistant",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()" [attr.data-chat]="chatting() ? '' : null">
      <header class="ui-wac__head">
        <div class="ui-wac__id">
          <h3 class="ui-wac__name">
            <svg class="ui-wac__mark" viewBox="0 0 16 16" aria-hidden="true">
              <defs>
                <linearGradient
                  [attr.id]="gradientId"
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
                [attr.fill]="gradientFill"
                d="M8 1.5c.3 2.9 1.6 4.2 4.5 4.5-2.9.3-4.2 1.6-4.5 4.5-.3-2.9-1.6-4.2-4.5-4.5 2.9-.3 4.2-1.6 4.5-4.5Z"
              />
              <path
                [attr.fill]="gradientFill"
                d="M12.25 10c.13 1.3.7 1.87 2 2-1.3.13-1.87.7-2 2-.13-1.3-.7-1.87-2-2 1.3-.13 1.87-.7 2-2Z"
              />
            </svg>
            <span class="ui-wac__name-text" [attr.title]="name()">{{ name() }}</span>
          </h3>
          <p class="ui-wac__tagline" [attr.title]="tagline()">{{ tagline() }}</p>
        </div>
        <button
          type="button"
          class="ui-wac__new"
          aria-label="New chat"
          [attr.tabindex]="chatting() ? 0 : -1"
          (click)="newChat()"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </header>
      <div class="ui-wac__body">
        <div class="ui-wac__glow" aria-hidden="true">
          <span class="ui-wac__blob ui-wac__blob--pink"></span>
          <span class="ui-wac__blob ui-wac__blob--violet"></span>
          <span class="ui-wac__blob ui-wac__blob--blue"></span>
        </div>
        <div class="ui-wac__content">
          @if (chatting()) {
            <div #feed class="ui-wac__messages" aria-live="polite">
              @for (message of messages(); track message.id) {
                <p [attr.class]="messageClass(message)" dir="auto">{{ textOf(message) }}</p>
              }
              @if (busy() && !typing() && lastRole() === "user") {
                <p class="ui-wac__msg ui-wac__msg--assistant ui-wac__typing" aria-label="Writing">
                  <span class="ui-wac__shimmer" data-text="Writing…" aria-hidden="true"
                    >Writing…</span
                  >
                </p>
              }
            </div>
          } @else {
            <div class="ui-wac__welcome">
              <p class="ui-wac__greeting" dir="auto">{{ greeting() }}</p>
              @if (suggestions().length > 0) {
                <div class="ui-wac__chips">
                  @for (suggestion of suggestions(); track $index) {
                    <button
                      type="button"
                      class="ui-wac__chip"
                      [title]="suggestion"
                      dir="auto"
                      (click)="send(suggestion)"
                    >
                      {{ suggestion }}
                    </button>
                  }
                </div>
              }
            </div>
          }
        </div>
        <form class="ui-wac__row" (submit)="onSubmit($event)">
          <div class="ui-wac__field" [attr.data-listening]="listening() ? '' : null">
            <textarea
              #field
              rows="1"
              [value]="listening() ? transcript() : draft()"
              [readOnly]="listening()"
              [attr.placeholder]="listening() ? 'Listening…' : placeholder()"
              aria-label="Message"
              dir="auto"
              (input)="onDraftInput($event)"
              (keydown)="onFieldKey($event)"
            ></textarea>
          </div>
          <button
            type="button"
            class="ui-wac__mic"
            [attr.data-listening]="listening() ? '' : null"
            [attr.aria-pressed]="listening() ? 'true' : 'false'"
            [attr.aria-label]="listening() ? 'Stop dictation' : 'Dictate'"
            [disabled]="busy() && !listening()"
            (click)="listening() ? stopDictation() : startDictation()"
          >
            <span class="ui-wac__pulse" aria-hidden="true"></span>
            @if (listening()) {
              <span class="ui-wac__wave" aria-hidden="true">
                <i></i>
                <i></i>
                <i></i>
              </span>
            } @else {
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3ZM6 11.5a6 6 0 0 0 12 0M12 17.5v3"
                />
              </svg>
            }
          </button>
          @if (draft() && !listening()) {
            <button type="submit" class="ui-wac__send" aria-label="Send" [disabled]="busy()">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 19V5.5M6 11c0 0 4.4-6 6-6s6 6 6 6" />
              </svg>
            </button>
          }
        </form>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WritingAssistant {
  private readonly destroyRef = inject(DestroyRef);
  private readonly feedRef = viewChild<ElementRef<HTMLDivElement>>("feed");
  private readonly fieldRef = viewChild<ElementRef<HTMLTextAreaElement>>("field");

  readonly name = input("Quill");
  readonly tagline = input("Your writing companion.");
  readonly greeting = input("What should we write?");
  readonly suggestions = input<string[]>(DEFAULT_SUGGESTIONS);
  readonly placeholder = input("Ask anything…");
  readonly respond = input<(message: string) => string | Promise<string>>(sampleRespond);
  readonly speech = input<"auto" | "simulate">("auto");
  readonly dictation = input(DEFAULT_DICTATION);
  readonly className = input("");

  protected readonly gradientId = `ui-wac${(uid += 1)}`;
  protected readonly gradientFill = `url(#${this.gradientId})`;
  protected readonly messages = signal<AssistantMessage[]>([]);
  protected readonly draft = signal("");
  protected readonly transcript = signal("");
  protected readonly listening = signal(false);
  protected readonly busy = signal(false);
  protected readonly typing = signal<TypingState | null>(null);
  protected readonly chatting = computed(() => this.messages().length > 0);
  protected readonly lastRole = computed(() => this.messages().at(-1)?.role);
  protected readonly rootClass = computed(() => cn("ui-wac", this.className()));

  private seq = 1;
  private recognition: RecognitionLike | null = null;
  private finalTranscript = "";
  private readonly timers: number[] = [];

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const timer of this.timers) window.clearTimeout(timer);
      this.recognition?.abort?.();
    });

    afterRenderEffect(() => {
      const field = this.fieldRef()?.nativeElement;
      const draft = this.draft();
      const transcript = this.transcript();
      const listening = this.listening();
      if (!field) return;
      field.style.height = "auto";
      field.style.height = `${Math.min(field.scrollHeight, 88)}px`;
      if (listening || document.activeElement !== field) field.scrollTop = field.scrollHeight;
    });

    afterRenderEffect(() => {
      const feed = this.feedRef()?.nativeElement;
      this.messages();
      this.typing();
      if (feed) feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });
    });

    effect((onCleanup) => {
      const element = this.feedRef()?.nativeElement;
      const chatting = this.chatting();
      if (!element || !chatting) return;
      let height = element.clientHeight;
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => {
        if (element.clientHeight < height) element.scrollTop = element.scrollHeight;
        height = element.clientHeight;
      });
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
  }

  private later(callback: () => void, delay: number): number {
    const id = window.setTimeout(callback, delay);
    this.timers.push(id);
    return id;
  }

  protected messageClass(message: AssistantMessage): string {
    return `ui-wac__msg ui-wac__msg--${message.role}`;
  }

  protected textOf(message: AssistantMessage): string {
    const typing = this.typing();
    return typing?.id === message.id
      ? wordify(message.text).slice(0, typing.words).join("")
      : message.text;
  }

  protected onDraftInput(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  protected onFieldKey(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void this.send(this.draft());
    }
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void this.send(this.draft());
  }

  protected async send(raw: string): Promise<void> {
    const text = raw.trim();
    if (!text || this.busy()) return;
    this.draft.set("");
    this.transcript.set("");
    const userMessage: AssistantMessage = { id: this.seq++, role: "user", text };
    this.messages.update((list) => [...list, userMessage]);
    this.busy.set(true);
    let reply: string;
    try {
      const { promise: delay, resolve: resolveDelay } = Promise.withResolvers<string>();
      this.later(() => resolveDelay(""), 700);
      const [answer] = await Promise.all([Promise.resolve(this.respond()(text)), delay]);
      reply = typeof answer === "string" ? answer : String(answer ?? "");
    } catch {
      reply = "Couldn't write a reply – try again.";
    }
    if (!reply.trim()) {
      this.busy.set(false);
      return;
    }
    const id = this.seq++;
    this.messages.update((list) => [...list, { id, role: "assistant", text: reply }]);
    const words = wordify(reply).length;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || words < 2) {
      this.typing.set(null);
      this.busy.set(false);
      return;
    }
    let shown = 0;
    const interval = window.setInterval(() => {
      shown += 1;
      if (shown <= words) {
        this.typing.set({ id, words: shown });
        return;
      }
      window.clearInterval(interval);
      this.typing.set(null);
      this.busy.set(false);
    }, 38);
    this.timers.push(interval);
  }

  private commitDictation(text: string): void {
    this.listening.set(false);
    this.transcript.set("");
    if (!text.trim()) return;
    this.draft.set(text.trim());
    this.later(() => void this.send(text), 450);
  }

  private simulatedDictation(): void {
    this.listening.set(true);
    this.draft.set("");
    const words = this.dictation().split(/\s+/);
    words.forEach((_, at) => {
      this.later(() => this.transcript.set(words.slice(0, at + 1).join(" ")), 260 + at * 170);
    });
    this.later(() => this.commitDictation(this.dictation()), 260 + words.length * 170 + 500);
  }

  protected startDictation(): void {
    if (this.busy()) return;
    const source = window as unknown as {
      SpeechRecognition?: new () => RecognitionLike;
      webkitSpeechRecognition?: new () => RecognitionLike;
    };
    const Recognition =
      this.speech() === "auto"
        ? (source.SpeechRecognition ?? source.webkitSpeechRecognition)
        : undefined;
    if (!Recognition) {
      this.simulatedDictation();
      return;
    }
    const recognition = new Recognition();
    recognition.lang = navigator.language || "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    this.finalTranscript = "";
    recognition.onresult = (event) => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]!;
        if (result.isFinal) this.finalTranscript += result[0].transcript;
        else interim += result[0].transcript;
      }
      this.transcript.set(`${this.finalTranscript}${interim}`);
    };
    recognition.onerror = (event) => {
      this.recognition = null;
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed" ||
        event.error === "network"
      ) {
        this.simulatedDictation();
        return;
      }
      this.listening.set(false);
    };
    recognition.onend = () => {
      if (this.recognition !== recognition) return;
      this.recognition = null;
      this.commitDictation(this.finalTranscript);
    };
    this.recognition = recognition;
    this.draft.set("");
    this.transcript.set("");
    this.listening.set(true);
    try {
      recognition.start();
    } catch {
      this.recognition = null;
      this.simulatedDictation();
    }
  }

  protected stopDictation(): void {
    this.recognition?.stop();
  }

  protected newChat(): void {
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers.length = 0;
    this.recognition?.abort?.();
    this.recognition = null;
    this.messages.set([]);
    this.draft.set("");
    this.transcript.set("");
    this.listening.set(false);
    this.busy.set(false);
    this.typing.set(null);
  }
}
