import { defineComponent, computed, h, shallowRef } from "vue";
import { planWeek, type ScheduledTask } from "@danzatsu/agent-ui-blocks-vue/scheduled-runs";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const SESSIONS = ["07:00", "12:00", "17:00"];

const TASKS: ScheduledTask[] = [
  { id: "prs", title: "Review open PRs", usage: 45, at: { day: 1, session: 0 } },
  { id: "metrics", title: "Weekly metrics", usage: 60, at: { day: 1, session: 1 } },
  { id: "oauth", title: "Migrate auth", usage: 60 },
  { id: "flaky", title: "Fix flaky tests", usage: 35 },
  { id: "support", title: "Cluster tickets", usage: 40 },
  { id: "changelog", title: "November changelog", usage: 25 },
];

/** `planWeek` returns the plan itself, so you can render it however you like. */
export default defineComponent({
  name: "Example",
  setup() {
    const day = shallowRef(1);
    const session = shallowRef(0);

    const plan = computed(() =>
      planWeek(TASKS, {
        days: DAYS.length,
        sessions: SESSIONS.length,
        now: { day: day.value, session: session.value },
        limit: 100,
        minPiece: 15,
      }),
    );

    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "100%", maxWidth: "560px" } }, [
        h("div", { style: { display: "flex", flexWrap: "wrap", gap: "12px" } }, [
          h("label", { style: { display: "grid", gap: "4px" } }, [
            h("span", "Start day"),
            h(
              "select",
              {
                value: day.value,
                onChange: (event: Event) => {
                  day.value = Number((event.target as HTMLSelectElement).value);
                },
              },
              DAYS.map((name, index) =>
                h("option", { key: name, value: index, selected: index === day.value }, name),
              ),
            ),
          ]),
          h("label", { style: { display: "grid", gap: "4px" } }, [
            h("span", "Start session"),
            h(
              "select",
              {
                value: session.value,
                onChange: (event: Event) => {
                  session.value = Number((event.target as HTMLSelectElement).value);
                },
              },
              SESSIONS.map((name, index) =>
                h("option", { key: name, value: index, selected: index === session.value }, name),
              ),
            ),
          ]),
        ]),
        h(
          "div",
          { style: { display: "grid", gap: "8px" } },
          plan.value.parts.map((part) =>
            h(
              "div",
              {
                key: `${part.task.id}-${part.day}-${part.session}-${part.part}`,
                style: { display: "grid", gridTemplateColumns: "1fr auto", gap: "12px" },
              },
              [
                h(
                  "span",
                  part.task.title +
                    (part.parts > 1 ? ` · part ${part.part + 1}/${part.parts}` : ""),
                ),
                h("span", `${DAYS[part.day] ?? ""} · ${SESSIONS[part.session] ?? ""}`),
              ],
            ),
          ),
        ),
        h("p", `${plan.value.parts.length} blocks placed · ${plan.value.stack.length} unplaced`),
      ]);
  },
});
