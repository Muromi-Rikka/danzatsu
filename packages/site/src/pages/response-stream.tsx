import { useCallback, useEffect, useRef, useState } from "react";
import {
  ResponseStream,
  type ResponseBend,
  type ResponseStatus,
  type ResponseSteer,
} from "@danzatsu/agent-ui-blocks/response-stream";

const FIRST =
  "Roll the new billing page out in three steps. First, ship it behind a flag to the internal team for a week and watch the error rate and the time to first payment. Then open it to 10 % of new sign-ups, keeping the old page as the fallback, and compare conversion day by day. ";
const REST =
  "In short: flag it for the team, then 10 % of new sign-ups, then everyone once conversion holds for a full week. I'll draft the rollout checklist next.";
const ASK = "How should we roll out the new billing page?";
const ERROR = "Rate limit – the model is busy. Retrying picks up from here.";
const BEND_AT = 274;
const BEND_NOTE = "Keep it shorter";
const QUEUED = {
  id: "q1",
  text: "Then draft the email to the finance team",
  kind: "queued",
} as const;
const STEER = { id: "s1", text: BEND_NOTE, kind: "steer" } as const;

const WORDS = (FIRST + REST).match(/\S+\s*/g) ?? [];
const FIRST_WORDS = FIRST.match(/\S+\s*/g) ?? [];
const STOP_AT = Math.round(WORDS.length * 0.4);
const STEER_AT = Math.round(FIRST_WORDS.length * 0.78);
const ENQUEUE_AT = FIRST_WORDS.length + 6;
const FAIL_AT = Math.round(WORDS.length * 0.86);

interface Seen {
  stop?: boolean;
  steer?: boolean;
  bend?: boolean;
  queue?: boolean;
  fail?: boolean;
}

interface Story {
  pos: number;
  status: ResponseStatus;
  error?: string;
  steer: ResponseSteer[];
  bends: ResponseBend[];
  hidden: boolean;
  seen: Seen;
}

function initial(pos = 0): Story {
  return { pos, status: "streaming", steer: [], bends: [], hidden: false, seen: {} };
}

function later(bag: { current: number[] }, run: () => void, ms: number) {
  bag.current.push(window.setTimeout(run, ms));
}

function clear(bag: { current: number[] }) {
  for (const timer of bag.current) window.clearTimeout(timer);
  bag.current.length = 0;
}

export default function Page() {
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");
  const [story, setStory] = useState<Story>(() => initial(bare ? 2 : 0));
  const auto = useRef(true);
  const timers = useRef<number[]>([]);
  const storyNow = useRef(story);

  useEffect(() => {
    storyNow.current = story;
  }, [story]);

  const publish = useCallback((next: Story) => {
    storyNow.current = next;
    setStory(next);
  }, []);

  useEffect(() => {
    if (bare || !auto.current || story.status !== "streaming" || story.hidden) return;
    const timer = window.setTimeout(
      () => {
        if (!auto.current) return;
        const prev = storyNow.current;
        if (prev.status !== "streaming" || prev.hidden) return;
        const pos = Math.min(WORDS.length, prev.pos + 1);
        const seen = Object.assign({}, prev.seen);
        let next: Story = Object.assign({}, prev, { pos, seen });

        if (pos >= STOP_AT && !seen.stop) {
          seen.stop = true;
          next = Object.assign({}, prev, { pos, seen: Object.assign({}, seen), status: "stopped" });
          later(
            timers,
            () => {
              if (!auto.current) return;
              const now = storyNow.current;
              if (now.status !== "stopped" || now.hidden) return;
              publish(Object.assign({}, now, { status: "streaming" }));
            },
            1900,
          );
        } else if (pos >= STEER_AT && !seen.steer) {
          seen.steer = true;
          next = Object.assign({}, prev, {
            pos,
            seen: Object.assign({}, seen),
            steer: [...prev.steer, STEER],
          });
          later(
            timers,
            () => {
              if (!auto.current) return;
              const now = storyNow.current;
              publish(
                Object.assign({}, now, {
                  steer: now.steer.filter((chip) => chip.id !== STEER.id),
                }),
              );
            },
            900,
          );
        } else if (pos >= FIRST_WORDS.length && !seen.bend) {
          seen.bend = true;
          next = Object.assign({}, prev, {
            pos,
            seen: Object.assign({}, seen),
            bends: [{ at: BEND_AT, text: BEND_NOTE }],
          });
        } else if (pos >= ENQUEUE_AT && !seen.queue) {
          seen.queue = true;
          next = Object.assign({}, prev, {
            pos,
            seen: Object.assign({}, seen),
            steer: [...prev.steer, QUEUED],
          });
        } else if (pos >= FAIL_AT && !seen.fail) {
          seen.fail = true;
          next = Object.assign({}, prev, {
            pos,
            seen: Object.assign({}, seen),
            status: "failed",
            error: ERROR,
          });
          later(
            timers,
            () => {
              if (!auto.current) return;
              const now = storyNow.current;
              if (now.status !== "failed") return;
              publish(Object.assign({}, now, { status: "streaming", error: undefined }));
            },
            2600,
          );
        } else if (pos >= WORDS.length) {
          next = Object.assign({}, prev, { pos, seen, status: "done" });
          later(
            timers,
            () => {
              if (!auto.current) return;
              const fresh = initial(0);
              storyNow.current = fresh;
              setStory(fresh);
            },
            5200,
          );
        }

        publish(next);
      },
      70 + Math.random() * 40,
    );
    return () => window.clearTimeout(timer);
  }, [story, bare, publish]);

  useEffect(() => () => clear(timers), []);

  const stopAutoplay = useCallback((event: { nativeEvent: Event }) => {
    if (!auto.current || !event.nativeEvent.isTrusted) return;
    auto.current = false;
    clear(timers);
  }, []);

  const patch = useCallback(
    (value: Partial<Story>) => publish(Object.assign({}, storyNow.current, value)),
    [publish],
  );

  const text = WORDS.slice(0, story.pos).join("");

  return (
    <div
      className="rstr-demo"
      // A word span can overrun the last line box by ~2px; clip at the demo edge so the
      // card frame stays clean without changing the component width.
      style={{ overflow: "hidden" }}
      onPointerDownCapture={stopAutoplay}
      onKeyDownCapture={stopAutoplay}
    >
      <p className="rstr-demo__ask" dir="auto">
        {ASK}
      </p>
      {story.hidden ? (
        <p className="rstr-demo__gone">Answer dismissed</p>
      ) : (
        <ResponseStream
          text={text}
          status={story.status}
          error={story.error}
          steer={story.steer}
          bends={story.bends}
          agent={{ id: "atlas", name: "Atlas" }}
          meta={{ tokens: 182, ms: 6400 }}
          onStop={() => patch({ status: "stopped" })}
          onContinue={() => patch({ status: "streaming" })}
          onRetry={() => patch({ status: "streaming", error: undefined })}
          onDismiss={() => patch({ hidden: true })}
          onRemoveSteer={(id) =>
            patch({ steer: storyNow.current.steer.filter((chip) => chip.id !== id) })
          }
          onRegenerate={() => publish(initial(0))}
        />
      )}
    </div>
  );
}
