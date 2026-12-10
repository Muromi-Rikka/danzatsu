import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from "react";
import {
  RunControls,
  type RunMode,
  type RunPermission,
  type RunQueueItem,
  type RunStatus,
  type RunSteer,
} from "@danzatsu/agent-ui-blocks/run-controls";

const PROMPT = "Plan four days in Lisbon in March – good food, one day trip, nothing too touristy.";

const FIRST_ANSWER = `Day 1 – Alfama and Graça. Start at the Miradouro da Senhora do Monte before the crowds, then walk down through Graça to a late lunch at a tasca near the Feira da Ladra.

Day 2 – Campo de Ourique and the market. Coffee and a pastel at the old bakery on Rua Saraiva de Carvalho, then lunch at the market stalls and a slow afternoon in Estrela park.

Day 3 – Day trip to Setúbal. Grilled cuttlefish by the harbour, a boat out to see the dolphins in the Sado estuary, back by train for dinner.

Day 4 – Marvila and the river. Small breweries in old warehouses, the tile museum on the way, and sunset along the river at Cais do Sodré.`;

const THREE_DAYS = `Three days it is – the market moves to Day 1's afternoon.

Day 2 – Day trip to Setúbal. Grilled cuttlefish by the harbour, a boat out to see the dolphins in the Sado estuary, the train back in time for dinner.

Day 3 – Marvila and the river. Breweries in old warehouses, the tile museum on the way, and sunset at Cais do Sodré.`;

const PACKING = "Add a packing list for March weather";

const PACKING_ANSWER = `March in Lisbon is mild but changeable – around 17 °C by day, cooler and windy by the river at night.

· A light rain jacket and a warm layer for the evenings
· Shoes with grip – the calçada gets slippery when it's wet
· A small day bag for the Setúbal trip, sunglasses and sunscreen`;

const STEER = "Keep it to three days";

const firstPass = (prompt: string) =>
  `Here's a first pass at “${prompt.length > 60 ? `${prompt.slice(0, 57)}…` : prompt}”. I'll keep it short and to the point, then you can steer me if it should go a different way – or stop me and pick it up later from where I left off.`;

const tokenize = (text: string) => text.match(/\S+\s*|\s+/g) ?? [];

export default function Page() {
  const [prompt, setPrompt] = useState<string | undefined>(PROMPT);
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState<RunStatus>("running");
  const [steers, setSteers] = useState<RunSteer[]>([]);
  const [queue, setQueue] = useState<RunQueueItem[]>([{ id: "q1", text: PACKING }]);
  const [took, setTook] = useState(0);
  const [mode, setMode] = useState<RunMode>("act");
  const [permission, setPermission] = useState<RunPermission>("ask");
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");

  const tokens = useRef<string[]>(tokenize(FIRST_ANSWER));
  const target = useRef(FIRST_ANSWER);
  const typed = useRef("");
  const started = useRef(0);
  const autoplay = useRef(true);

  const note = useCallback((text: string) => {
    const at = typed.current.length;
    setSteers((current) => [...current, { at, text }]);
    tokens.current = tokenize(
      text === STEER
        ? THREE_DAYS
        : ` Noted – ${text.replace(/[.!]+$/, "").toLowerCase()}. ${tokens.current.join("")}`,
    );
  }, []);

  const send = useCallback((text: string) => {
    target.current =
      text === PROMPT ? FIRST_ANSWER : text === PACKING ? PACKING_ANSWER : firstPass(text);
    tokens.current = tokenize(target.current);
    typed.current = "";
    started.current = performance.now();
    setPrompt(text);
    setAnswer("");
    setSteers([]);
    setStatus("running");
  }, []);

  useEffect(() => {
    started.current = performance.now();
  }, []);

  useEffect(() => {
    if (bare || status !== "running") return undefined;
    let timer = 0;
    const step = () => {
      const token = tokens.current.shift();
      if (token === undefined) {
        setTook((performance.now() - started.current) / 1000);
        setStatus("done");
        return;
      }
      typed.current += token;
      setAnswer(typed.current);
      if (
        autoplay.current &&
        target.current === FIRST_ANSWER &&
        typed.current.length > 100 &&
        typed.current.endsWith("\n\n")
      ) {
        target.current = "";
        note(STEER);
      }
      timer = window.setTimeout(step, 30 + Math.random() * 40);
    };
    timer = window.setTimeout(step, typed.current ? 60 : 900);
    return () => window.clearTimeout(timer);
  }, [bare, status, note]);

  useEffect(() => {
    if (bare || status !== "done" || queue.length === 0) return undefined;
    const timer = window.setTimeout(() => {
      const [first, ...rest] = queue;
      setQueue(rest);
      if (first) send(first.text);
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [bare, status, queue, send]);

  useEffect(() => {
    if (bare) return;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cut = FIRST_ANSWER.slice(0, FIRST_ANSWER.indexOf("\n\n") + 2) + THREE_DAYS;
    tokens.current = [];
    typed.current = cut;
    /* eslint-disable react/set-state-in-effect -- reduced motion has no timeline to animate, so the final state is seeded here */
    setAnswer(cut);
    setSteers([{ at: cut.length, text: STEER }]);
    setStatus("done");
    /* eslint-enable react/set-state-in-effect */
  }, [bare]);

  const freeze = (event: SyntheticEvent) => {
    if (event.nativeEvent.isTrusted) autoplay.current = false;
  };

  const dismiss = () => {
    tokens.current = [];
    typed.current = "";
    setPrompt(undefined);
    setAnswer("");
    setSteers([]);
    setStatus("idle");
  };

  return (
    <div onPointerDownCapture={freeze} onKeyDownCapture={freeze}>
      <RunControls
        agent={{ id: "travel", name: "Trip planner" }}
        prompt={prompt}
        answer={answer}
        status={status}
        steers={steers}
        queue={queue}
        mode={mode}
        onModeChange={setMode}
        permission={permission}
        onPermissionChange={setPermission}
        context={Math.min(0.96, 0.34 + answer.trim().split(/\s+/).filter(Boolean).length * 0.0021)}
        took={took}
        onSend={send}
        onSteer={note}
        onQueue={(text) => setQueue((current) => [...current, { id: `q${Date.now()}`, text }])}
        onUnqueue={(id) => setQueue((current) => current.filter((item) => item.id !== id))}
        onStop={() => setStatus("stopped")}
        onResume={() => setStatus("running")}
        onRetry={() => {
          if (prompt) send(prompt);
        }}
        onDismiss={dismiss}
      />
    </div>
  );
}
