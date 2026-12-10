import { defineComponent, h, shallowRef } from "vue";
import {
  AgentOrgChart,
  type OrgEscalation,
  type OrgNode,
  type OrgStatus,
} from "@danzatsu/agent-ui-blocks-vue/agent-org-chart";

const avatar = (fill: string) =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3E%3Crect width='30' height='30' fill='%23${fill}'/%3E%3Ccircle cx='15' cy='11.5' r='5.2' fill='%236b5b4d'/%3E%3Cpath d='M4.5 30c0-6.6 4.7-10.4 10.5-10.4S25.5 23.4 25.5 30z' fill='%236b5b4d'/%3E%3C/svg%3E`;

const ModelLogo = h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
  h("path", {
    d: "M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z",
    fill: "currentColor",
  }),
]);

const CodeLogo = h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
  h("path", {
    d: "M9 6 4 12l5 6M15 6l5 6-5 6",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  }),
]);

const TestLogo = h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
  h("path", {
    d: "M5 4h14M8 4v9a4 4 0 0 0 8 0V4M4 20h16",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
  }),
]);

const NODES: OrgNode[] = [
  {
    id: "lena",
    kind: "person",
    name: "Lena Hoffmann",
    role: "Operations lead",
    avatar: avatar("E8DCCB"),
  },
  {
    id: "mara",
    kind: "person",
    name: "Mara Lindqvist",
    role: "Engineering lead",
    avatar: avatar("E3CBD9"),
    parent: "lena",
  },
  {
    id: "review",
    kind: "agent",
    name: "Code review",
    model: "GPT-5",
    logo: ModelLogo,
    parent: "mara",
    task: "Reviewing PR #482 – checkout rounding",
    tools: [
      { name: "Code", logo: CodeLogo },
      { name: "Tests", logo: TestLogo },
    ],
  },
  {
    id: "tests",
    kind: "agent",
    name: "Test runner",
    model: "Gemini 3.8 Pro",
    parent: "review",
    task: "Running 214 tests on PR #482",
    tools: [{ name: "Tests", logo: TestLogo }],
  },
  {
    id: "docs",
    kind: "agent",
    name: "Docs writer",
    model: "Kimi K2.5",
    logo: ModelLogo,
    parent: "review",
    task: "Changelog for v2.4",
    tools: [{ name: "Code", logo: CodeLogo }],
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const statuses = shallowRef<Record<string, OrgStatus>>({
      review: "working",
      tests: "waiting",
      docs: "idle",
    });
    const escalations = shallowRef<OrgEscalation[]>([
      { id: "e2", from: "tests", to: "lena", label: "Release blocked" },
    ]);

    const resolve = (escalation: OrgEscalation) => {
      escalations.value = escalations.value.filter((item) => item.id !== escalation.id);
      statuses.value = { ...statuses.value, [escalation.from]: "working" };
    };

    return () => {
      const nodes = NODES.map((node) =>
        node.kind === "agent"
          ? Object.assign({}, node, { status: statuses.value[node.id] ?? "idle" })
          : node,
      );
      return h(AgentOrgChart, {
        title: "Engineering",
        nodes,
        escalations: escalations.value,
        onApprove: resolve,
        onReply: resolve,
      });
    };
  },
});
