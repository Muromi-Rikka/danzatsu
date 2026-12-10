import { defineComponent, h, shallowRef } from "vue";
import { AiAnswer, type AnswerSource } from "@danzatsu/agent-ui-blocks-vue/ai-answer";

const Tile = defineComponent({
  name: "Tile",
  props: {
    bg: { type: String, required: true },
    letter: { type: String, required: true },
  },
  setup(props) {
    return () =>
      h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
        h("rect", { width: "24", height: "24", fill: props.bg }),
        h(
          "text",
          {
            x: "12",
            y: "16.5",
            "text-anchor": "middle",
            "font-family": "Inter, sans-serif",
            "font-size": "11",
            "font-weight": "700",
            fill: props.bg === "#fff" ? "#111" : "rgba(255,255,255,0.95)",
          },
          props.letter,
        ),
      ]);
  },
});

const SOURCES: AnswerSource[] = [
  {
    name: "Notion",
    title: "Offsite plan – shortlist and budget",
    href: "https://www.notion.so",
    icon: h(Tile, { bg: "#fff", letter: "N" }),
    snippet: "Shortlist: Alfama, Baixa, LX Factory. Budget €4,500 for three nights, 12 people.",
  },
  {
    name: "Slack",
    title: "#team-offsite – who can make which dates",
    href: "https://slack.com",
    icon: h(Tile, { bg: "#4a154b", letter: "S" }),
    snippet: "14–16 May works for everyone. Jonas can only fly in on the 15th.",
  },
  {
    name: "Wikipedia",
    title: "Alfama – the oldest district of Lisbon",
    href: "https://en.wikipedia.org/wiki/Alfama",
    icon: h(Tile, { bg: "#111", letter: "W" }),
    snippet: "Alfama is the oldest district of Lisbon, between the castle and the Tejo.",
  },
  {
    name: "Airbnb",
    title: "Two linked houses in Alfama, sleeps 14",
    href: "https://www.airbnb.com",
    icon: h(Tile, { bg: "#fff", letter: "A" }),
    snippet: "€2,880 for 3 nights · 7 bedrooms · rooftop terrace.",
  },
];

const ANSWER = `**Alfama** is the best fit for the 12-person offsite: walkable, quiet in the mornings and inside the budget you set [1][3].

- **Dates:** 14–16 May works for everyone, Jonas joins on day two [2].
- **Stay:** two linked houses in Alfama come to €2,880 for three nights, about 20% less than the hotel [1][4].
- **Flights:** direct flights from Berlin and Munich land before 10:30, so day one can start after lunch.

Book the houses this week – only one May weekend is still free.`;

export default defineComponent({
  name: "Example",
  setup() {
    const streaming = shallowRef(true);
    const round = shallowRef(0);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "640px" } }, [
        h(AiAnswer, {
          key: round.value,
          question: "Where should we hold the team offsite in Lisbon?",
          sources: SOURCES,
          answer: ANSWER,
          streaming: streaming.value,
          onStop: () => {
            streaming.value = false;
          },
        }),
        !streaming.value
          ? h(
              "button",
              {
                type: "button",
                style: { width: "fit-content" },
                onClick: () => {
                  round.value += 1;
                  streaming.value = true;
                },
              },
              "Stream it again",
            )
          : null,
      ]);
  },
});
