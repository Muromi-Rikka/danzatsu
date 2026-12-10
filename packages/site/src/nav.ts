import { AGENT_COMPONENTS } from "@danzatsu/agent-ui-core/manifest";
import { i18n } from "./i18n";
import type { Locale } from "./i18n";

export const GROUPS = [
  { id: "ui", label: "UI primitives", from: 0, to: 47 },
  { id: "run", label: "Run · monitor · stream", from: 47, to: 57 },
  { id: "hierarchy", label: "Hierarchy · trees", from: 57, to: 64 },
  { id: "time", label: "Time", from: 64, to: 73 },
  { id: "human", label: "Human in the loop", from: 73, to: 84 },
  { id: "context", label: "Context · cost · memory", from: 84, to: 96 },
  { id: "canvas", label: "Canvas · flow · collaboration", from: 96, to: 115 },
  { id: "chat", label: "Chat · compose · answers", from: 115, to: 128 },
] as const;

export type Group = (typeof GROUPS)[number];
export type GroupId = Group["id"];

const POSITIONS = new Map(AGENT_COMPONENTS.map((item, index) => [item.slug, index]));

export function groupAt(index: number): Group | undefined {
  return GROUPS.find((group) => index >= group.from && index < group.to);
}

export function groupForSlug(slug: string): Group | undefined {
  const position = POSITIONS.get(slug);
  return position === undefined ? undefined : groupAt(position);
}

/** The group's display name in the requested language; `label` stays the canonical tag. */
export function groupLabel(group: Group, locale: Locale): string {
  return i18n.t(`groups.${group.id}`, { ns: "common", lng: locale });
}

export function groupLabelAt(index: number): string {
  return groupAt(index)?.label ?? GROUPS[GROUPS.length - 1]?.label ?? "";
}

export function isGroupId(value: string | null): value is GroupId {
  return GROUPS.some((group) => group.id === value);
}
