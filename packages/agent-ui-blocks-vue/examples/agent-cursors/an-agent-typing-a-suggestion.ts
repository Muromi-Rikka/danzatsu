import { defineComponent, h, onMounted, onScopeDispose, shallowRef, type VNode } from "vue";
import {
  AgentCursors,
  type CursorAgent,
  type CursorBlock,
} from "@danzatsu/agent-ui-blocks-vue/agent-cursors";

const Mark = (): VNode =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("path", {
      d: "M12 2.6 13.9 8l5.5-1.9-3.4 4.4 4.4 3.4-5.5 1.9.1 5.7-3.9-4.1-4 4 .3-5.7L2.4 14l4.3-3.5L3.4 6l5.5 2z",
      fill: "currentColor",
    }),
  ]);

const AGENTS: CursorAgent[] = [{ id: "writer", name: "Writer", avatar: Mark() }];

const BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "The Friday note" },
  {
    id: "brief",
    text: "Pulse sends your team one short brief, written from the work itself",
  },
];

const INSERT = " – one page, every Friday";

export default defineComponent({
  name: "Example",
  setup() {
    const insert = shallowRef("");
    let timer: number | undefined;

    onMounted(() => {
      let index = 0;
      timer = window.setInterval(() => {
        index += 1;
        insert.value = INSERT.slice(0, index);
        if (index >= INSERT.length) window.clearInterval(timer);
      }, 90);
    });

    onScopeDispose(() => {
      window.clearInterval(timer);
    });

    return () => {
      const typing = insert.value.length < INSERT.length;

      return h(AgentCursors, {
        title: "Product / Launches",
        agents: AGENTS,
        blocks: BLOCKS,
        suggestions: [
          {
            id: "s1",
            agent: "writer",
            block: "brief",
            at: BLOCKS[1]!.text!.length,
            insert: insert.value,
          },
        ],
        cursors: {
          writer: {
            block: "brief",
            at: insert.value.length,
            in: "s1",
            doing: "Adding detail",
            typing,
          },
        },
      });
    };
  },
});
