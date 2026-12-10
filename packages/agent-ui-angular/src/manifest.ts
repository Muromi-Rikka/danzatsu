import { PRIMITIVE_COMPONENTS as META } from "@danzatsu/agent-ui-core/manifest";
import type { AgentComponentMeta } from "@danzatsu/agent-ui-core/manifest";

export interface AgentComponentEntry extends AgentComponentMeta {
  load: () => Promise<Record<string, unknown>>;
}

const LOADERS: Record<string, () => Promise<Record<string, unknown>>> = {
  accordion: () => import("./accordion"),
  alert: () => import("./alert"),
  "alert-dialog": () => import("./alert-dialog"),
  "aspect-ratio": () => import("./aspect-ratio"),
  avatar: () => import("./avatar"),
  badge: () => import("./badge"),
  breadcrumb: () => import("./breadcrumb"),
  button: () => import("./button"),
  calendar: () => import("./calendar"),
  card: () => import("./card"),
  carousel: () => import("./carousel"),
  checkbox: () => import("./checkbox"),
  collapsible: () => import("./collapsible"),
  combobox: () => import("./combobox"),
  command: () => import("./command"),
  "context-menu": () => import("./context-menu"),
  "date-picker": () => import("./date-picker"),
  dialog: () => import("./dialog"),
  drawer: () => import("./drawer"),
  "dropdown-menu": () => import("./dropdown-menu"),
  field: () => import("./field"),
  "hover-card": () => import("./hover-card"),
  input: () => import("./input"),
  "input-otp": () => import("./input-otp"),
  label: () => import("./label"),
  menubar: () => import("./menubar"),
  "navigation-menu": () => import("./navigation-menu"),
  pagination: () => import("./pagination"),
  popover: () => import("./popover"),
  progress: () => import("./progress"),
  "radio-group": () => import("./radio-group"),
  resizable: () => import("./resizable"),
  "scroll-area": () => import("./scroll-area"),
  select: () => import("./select"),
  separator: () => import("./separator"),
  sheet: () => import("./sheet"),
  sidebar: () => import("./sidebar"),
  skeleton: () => import("./skeleton"),
  slider: () => import("./slider"),
  switch: () => import("./switch"),
  table: () => import("./table"),
  tabs: () => import("./tabs"),
  textarea: () => import("./textarea"),
  toast: () => import("./toast"),
  toggle: () => import("./toggle"),
  "toggle-group": () => import("./toggle-group"),
  tooltip: () => import("./tooltip"),
};

for (const entry of META) {
  if (LOADERS[entry.slug] === undefined) {
    throw new Error(`manifest: no loader for ${entry.slug}`);
  }
}

export const AGENT_COMPONENTS: readonly AgentComponentEntry[] = META.map((entry) => ({
  slug: entry.slug,
  layer: entry.layer,
  title: entry.title,
  exportName: entry.exportName,
  summary: entry.summary,
  load: LOADERS[entry.slug]!,
}));
