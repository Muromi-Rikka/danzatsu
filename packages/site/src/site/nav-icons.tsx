import { Icon, type IconifyIcon } from "@iconify/react";
import activity from "@iconify-icons/hugeicons/activity-01";
import book from "@iconify-icons/hugeicons/book-01";
import chat from "@iconify-icons/hugeicons/chat";
import chevronRight from "@iconify-icons/hugeicons/chevron-right";
import clock from "@iconify-icons/hugeicons/clock-01";
import database from "@iconify-icons/hugeicons/database";
import hierarchy from "@iconify-icons/hugeicons/hierarchy";
import layers from "@iconify-icons/hugeicons/layers-01";
import library from "@iconify-icons/hugeicons/library";
import search from "@iconify-icons/hugeicons/search-01";
import swatch from "@iconify-icons/hugeicons/swatch-book";
import userCheck from "@iconify-icons/hugeicons/user-check-01";
import workflow from "@iconify-icons/hugeicons/workflow";
import type { GroupId } from "../nav";

export const GROUP_ICONS: Record<GroupId, IconifyIcon> = {
  ui: layers,
  run: activity,
  hierarchy,
  time: clock,
  human: userCheck,
  context: database,
  canvas: workflow,
  chat,
};

export const LIBRARY_ICON: IconifyIcon = library;
export const DOCS_ICON: IconifyIcon = book;
export const DESIGN_SYSTEM_ICON: IconifyIcon = swatch;
export const SEARCH_ICON: IconifyIcon = search;
export const CHEVRON_RIGHT_ICON: IconifyIcon = chevronRight;

export function NavIcon({ icon, size = 16 }: { icon: IconifyIcon; size?: number }) {
  return <Icon icon={icon} width={size} height={size} className="nav-icon" aria-hidden="true" />;
}
