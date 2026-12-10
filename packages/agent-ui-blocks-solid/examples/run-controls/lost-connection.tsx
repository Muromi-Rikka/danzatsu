import { createEffect, createSignal } from "solid-js";
import { RunControls, type RunStatus } from "@danzatsu/agent-ui-blocks-solid/run-controls";

const PROMPT = "Plan four days in Lisbon in March – good food, one day trip, nothing too touristy.";

const ANSWER = `Day 1 – Alfama and Graça. Start at the Miradouro da Senhora do Monte before the crowds, then walk down through Graça to a late lunch at a tasca near the Feira da Ladra.

Day 2 – Campo de Ourique and the market. Coffee and a pastel at the old bakery on Rua Saraiva de Carvalho, then lunch at the market stalls and a slow afternoon in Estrela park.

Day 3 – Day trip to Setúbal. Grilled cuttlefish by the harbour, a boat out to see the dolphins in the Sado estuary, back by train for dinner.

Day 4 – Marvila and the river. Small breweries in old warehouses, the tile museum on the way, and sunset along the river at Cais do Sodré.`;

const CUT = ANSWER.indexOf("Day 3");
const WORDS = ANSWER.match(/\S+\s*/g) ?? [];
const START = (ANSWER.slice(0, CUT).match(/\S+\s*/g) ?? []).length;

export default function Example() {
  const [words, setWords] = createSignal(START);
  const [status, setStatus] = createSignal<RunStatus>("error");

  createEffect(
    () => [status(), words()] as const,
    ([state, count]) => {
      if (state !== "running") return undefined;
      const timer = window.setTimeout(() => {
        const next = Math.min(WORDS.length, count + 3);
        setWords(() => next);
        if (next >= WORDS.length) setStatus(() => "done");
      }, 60);
      return () => window.clearTimeout(timer);
    },
  );

  return (
    <div style={{ width: "100%", "max-width": "560px" }}>
      <RunControls
        agent={{ id: "travel", name: "Trip planner" }}
        prompt={PROMPT}
        answer={WORDS.slice(0, words()).join("")}
        status={status()}
        took={status() === "done" ? 6.4 : undefined}
        onResume={() => setStatus(() => "running")}
        onRetry={() => {
          setWords(() => START);
          setStatus(() => "running");
        }}
        onStop={() => setStatus(() => "stopped")}
        onDismiss={() => setStatus(() => "idle")}
      />
    </div>
  );
}
