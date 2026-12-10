import { defineComponent, h, onMounted, shallowRef, watch } from "vue";
import {
  RunControls,
  type RunMode,
  type RunPermission,
  type RunQueueItem,
  type RunStatus,
  type RunSteer,
} from "@danzatsu/agent-ui-blocks-vue/run-controls";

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

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const prompt = shallowRef<string | undefined>(PROMPT);
    const answer = shallowRef("");
    const status = shallowRef<RunStatus>("running");
    const steers = shallowRef<RunSteer[]>([]);
    const queue = shallowRef<RunQueueItem[]>([{ id: "q1", text: PACKING }]);
    const took = shallowRef(0);
    const mode = shallowRef<RunMode>("act");
    const permission = shallowRef<RunPermission>("ask");

    let tokens: string[] = tokenize(FIRST_ANSWER);
    let target = FIRST_ANSWER;
    let typed = "";
    let started = 0;
    let autoplay = true;

    function note(text: string) {
      const at = typed.length;
      steers.value = [...steers.value, { at, text }];
      tokens = tokenize(
        text === STEER
          ? THREE_DAYS
          : ` Noted – ${text.replace(/[.!]+$/, "").toLowerCase()}. ${tokens.join("")}`,
      );
    }

    function send(text: string) {
      target = text === PROMPT ? FIRST_ANSWER : text === PACKING ? PACKING_ANSWER : firstPass(text);
      tokens = tokenize(target);
      typed = "";
      started = performance.now();
      prompt.value = text;
      answer.value = "";
      steers.value = [];
      status.value = "running";
    }

    onMounted(() => {
      started = performance.now();
      if (bare) return;
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const cut = FIRST_ANSWER.slice(0, FIRST_ANSWER.indexOf("\n\n") + 2) + THREE_DAYS;
      tokens = [];
      typed = cut;
      answer.value = cut;
      steers.value = [{ at: cut.length, text: STEER }];
      status.value = "done";
    });

    watch(
      [status, () => bare],
      ([live], _previous, onCleanup) => {
        if (bare || live !== "running") return;
        let timer = 0;
        const step = () => {
          const token = tokens.shift();
          if (token === undefined) {
            took.value = (performance.now() - started) / 1000;
            status.value = "done";
            return;
          }
          typed += token;
          answer.value = typed;
          if (autoplay && target === FIRST_ANSWER && typed.length > 100 && typed.endsWith("\n\n")) {
            target = "";
            note(STEER);
          }
          timer = window.setTimeout(step, 30 + Math.random() * 40);
        };
        timer = window.setTimeout(step, typed ? 60 : 900);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true, flush: "post" },
    );

    watch(
      [status, queue],
      ([live, items], _previous, onCleanup) => {
        if (bare || live !== "done" || items.length === 0) return;
        const timer = window.setTimeout(() => {
          const [first, ...rest] = queue.value;
          queue.value = rest;
          if (first) send(first.text);
        }, 1100);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true, flush: "post" },
    );

    function freeze(event: Event) {
      if (event.isTrusted) autoplay = false;
    }

    function dismiss() {
      tokens = [];
      typed = "";
      prompt.value = undefined;
      answer.value = "";
      steers.value = [];
      status.value = "idle";
    }

    return () =>
      h("div", { onPointerdownCapture: freeze, onKeydownCapture: freeze }, [
        h(RunControls, {
          agent: { id: "travel", name: "Trip planner" },
          prompt: prompt.value,
          answer: answer.value,
          status: status.value,
          steers: steers.value,
          queue: queue.value,
          mode: mode.value,
          onModeChange: (next: RunMode) => {
            mode.value = next;
          },
          permission: permission.value,
          onPermissionChange: (next: RunPermission) => {
            permission.value = next;
          },
          context: Math.min(
            0.96,
            0.34 + answer.value.trim().split(/\s+/).filter(Boolean).length * 0.0021,
          ),
          took: took.value,
          onSend: send,
          onSteer: note,
          onQueue: (text: string) => {
            queue.value = [...queue.value, { id: `q${Date.now()}`, text }];
          },
          onUnqueue: (id: string) => {
            queue.value = queue.value.filter((item) => item.id !== id);
          },
          onStop: () => {
            status.value = "stopped";
          },
          onResume: () => {
            status.value = "running";
          },
          onRetry: () => {
            if (prompt.value) send(prompt.value);
          },
          onDismiss: dismiss,
        }),
      ]);
  },
});
