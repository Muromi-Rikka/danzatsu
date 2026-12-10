import { defineComponent, h, onMounted, onUnmounted, shallowRef, watch } from "vue";
import { ApprovalCard, type ApprovalStatus } from "@danzatsu/agent-ui-blocks-vue/approval-card";
import "../../../packages/site/src/pages/approval-card.css";

const recipients = [
  { initial: "M", name: "Mia" },
  { initial: "J", name: "Jonas" },
  { initial: "S", name: "Sara" },
  { initial: "A", name: "Alex" },
];

const APPROVE_DELAY = 700;
const RESET_DELAY = 3200;

const EnvelopeIcon = () =>
  h("svg", { viewBox: "0 0 24 24" }, [
    h("path", { d: "M4 6.5h16v11H4z" }),
    h("path", { d: "m4.5 7 7.5 6 7.5-6" }),
  ]);

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const status = shallowRef<ApprovalStatus>("pending");
    const round = shallowRef(0);
    const root = shallowRef<HTMLElement | null>(null);
    let stopped = false;
    const timers: number[] = [];
    let approveTimer: number | null = null;

    const later = (callback: () => void, delay: number) => {
      timers.push(
        window.setTimeout(() => {
          if (stopped) return;
          callback();
        }, delay),
      );
    };

    function scheduleStory() {
      const element = root.value;
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
      element?.querySelector(".ui-apc__approve")?.removeAttribute("data-pressed");
      if (bare || stopped) return;
      if (status.value === "pending") {
        later(
          () => element?.querySelector(".ui-apc__approve")?.setAttribute("data-pressed", ""),
          2800,
        );
        later(() => {
          const button = element?.querySelector<HTMLButtonElement>(".ui-apc__approve");
          button?.removeAttribute("data-pressed");
          button?.click();
        }, 3000);
      } else {
        later(() => {
          status.value = "pending";
          round.value += 1;
        }, RESET_DELAY);
      }
    }

    watch([status, round], scheduleStory, { flush: "post" });
    onMounted(scheduleStory);

    onUnmounted(() => {
      if (approveTimer !== null) window.clearTimeout(approveTimer);
    });

    function stop(event: Event) {
      if (!event.isTrusted) return;
      stopped = true;
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
      root.value?.querySelector(".ui-apc__approve")?.removeAttribute("data-pressed");
    }

    async function approve() {
      const { promise, resolve } = Promise.withResolvers<void>();
      approveTimer = window.setTimeout(() => {
        approveTimer = null;
        resolve();
      }, APPROVE_DELAY);
      await promise;
      status.value = "approved";
    }

    return () =>
      h(
        "div",
        {
          class: bare ? undefined : "ap-demo",
          ref: root,
          onPointerdownCapture: stop,
          onKeydownCapture: stop,
        },
        [
          h(ApprovalCard, {
            title: "Send campaign email",
            description: "October product update · Newsletter",
            risk: "medium",
            icon: h(EnvelopeIcon),
            preview: h("div", { class: "ap-demo__people" }, [
              h(
                "span",
                { class: "ap-demo__avatars", "aria-hidden": "true" },
                recipients.map((person, index) =>
                  h(
                    "span",
                    { class: "ap-demo__avatar", "data-i": index, key: person.name },
                    person.initial,
                  ),
                ),
              ),
              h("span", { class: "ap-demo__to" }, [
                h("span", { class: "ap-demo__names" }, "Mia, Jonas, Sara, Alex"),
                h("span", { class: "ap-demo__more" }, "+38 more"),
              ]),
            ]),
            details: [
              { label: "Subject", value: "What's new in October" },
              { label: "Send", value: "Today, 9:00 AM" },
            ],
            actions: "card",
            status: status.value,
            onApprove: approve,
            onDeny: () => {
              status.value = "denied";
            },
          }),
        ],
      );
  },
});
