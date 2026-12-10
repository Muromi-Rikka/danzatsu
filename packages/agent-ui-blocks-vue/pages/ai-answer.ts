import { defineComponent, h, shallowRef } from "vue";
import { AiAnswer, type AnswerSource } from "@danzatsu/agent-ui-blocks-vue/ai-answer";
import "../../../packages/site/src/pages/ai-answer.css";

/** Simplified brand tiles for the favicons. */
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
    icon: h(Tile, { bg: "#fff", letter: "S" }),
    snippet: "14–16 May works for everyone. Jonas can only fly in on the 15th.",
  },
  {
    name: "Wikipedia",
    title: "Alfama – the oldest district of Lisbon",
    href: "https://en.wikipedia.org/wiki/Alfama",
    icon: h(Tile, { bg: "#fff", letter: "W" }),
    snippet: "Alfama is the oldest district of Lisbon, between the castle and the Tejo.",
  },
  {
    name: "Google Flights",
    title: "BER and MUC → LIS, Thursday 14 May",
    href: "https://www.google.com/travel/flights",
    icon: h(Tile, { bg: "#fff", letter: "G" }),
    snippet: "Direct flights from Berlin and Munich. Round trip from €184.",
  },
  {
    name: "Airbnb",
    title: "Two linked houses in Alfama, sleeps 14",
    href: "https://www.airbnb.com",
    icon: h(Tile, { bg: "#fff", letter: "A" }),
    snippet: "€2,880 for 3 nights · 7 bedrooms · rooftop terrace.",
  },
  {
    name: "Booking.com",
    title: "Hotels in Baixa for 12 guests",
    href: "https://www.booking.com",
    icon: h(Tile, { bg: "#fff", letter: "B" }),
    snippet: "Hotel Baixa Lisboa, 12 rooms, €3,640 incl. breakfast.",
  },
];

const ANSWERS: Record<string, string> = {
  "Where should we hold the team offsite in Lisbon?": `**Alfama** is the best fit for the 12-person offsite: walkable, quiet in the mornings and inside the budget you set [1][3].

- **Dates:** 14–16 May works for everyone, Jonas joins on day two [2].
- **Stay:** two linked houses in Alfama come to €2,880 for three nights, about 20% less than the hotel [5][6].
- **Flights:** direct flights from Berlin and Munich land before 10:30, so day one can start after lunch [4].

Book the houses this week – only one May weekend is still free [5].`,
  "Compare the houses with the hotel": `The **houses** win on price and space, the **hotel** on convenience [5][6].

- **Price:** €2,880 for the houses against €3,640 for the hotel, both for three nights [5][6].
- **Working space:** the houses have a rooftop terrace and two living rooms; the hotel adds a bookable meeting room [5][6].
- **Breakfast:** included at the hotel, at the houses you'd plan a caterer for the mornings [6].

For a team that wants to work together, the houses are the better choice [1].`,
  "Draft a three-day agenda": `A light agenda that works around Jonas arriving on day two [2]:

- **Thursday:** land before 10:30, lunch in Alfama, afternoon walk and a team dinner [4][3].
- **Friday:** strategy morning on the rooftop, Jonas joins at noon, workshops in the afternoon [2][5].
- **Saturday:** planning wrap-up, then a free afternoon before the evening flights [1].

I kept the mornings for focused work and the afternoons for time together.`,
};

const QUESTIONS = Object.keys(ANSWERS);

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const question = shallowRef(QUESTIONS[0]!);

    return () => {
      if (bare) {
        // The capture froze during the reading phase: sources in, no words yet. A tiny
        // speed keeps the stream at its first word without ever finishing.
        return h("div", { class: "answer-demo" }, [
          h(AiAnswer, {
            question: question.value,
            sources: SOURCES,
            answer: ANSWERS[question.value]!,
            followUps: [],
            framed: true,
            speed: 0.0001,
          }),
        ]);
      }
      return h("div", { class: "answer-demo" }, [
        h(AiAnswer, {
          question: question.value,
          sources: SOURCES,
          answer: ANSWERS[question.value]!,
          followUps: QUESTIONS.filter((entry) => entry !== question.value),
          onFollowUp: (next: string) => {
            question.value = next;
          },
          framed: true,
        }),
      ]);
    };
  },
});
