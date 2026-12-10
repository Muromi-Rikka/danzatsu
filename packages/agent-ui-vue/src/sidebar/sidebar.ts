import {
  computed,
  defineComponent,
  h,
  inject,
  onMounted,
  onUnmounted,
  provide,
  shallowRef,
  type InjectionKey,
  type PropType,
} from "vue";
import {
  Drawer as UIDrawer,
  DrawerBackdrop as UIDrawerBackdrop,
  DrawerContent as UIDrawerContent,
} from "@ui-sdk/vue/drawer";
import {
  Tooltip as UITooltip,
  TooltipContent as UITooltipContent,
  TooltipTrigger as UITooltipTrigger,
} from "@ui-sdk/vue/tooltip";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { Button } from "../button";
import "@danzatsu/agent-ui-core/css/sidebar/sidebar.css";

export type SidebarSide = "left" | "right";
export type SidebarCollapsible = "none" | "offcanvas" | "icon";
export type SidebarState = "expanded" | "collapsed";

export interface SidebarContextValue {
  state: SidebarState;
  open: boolean;
  setOpen: (open: boolean | ((value: boolean) => boolean)) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  isMobile: boolean;
  toggleSidebar: () => void;
  collapsible: SidebarCollapsible;
  side: SidebarSide;
}

const sidebarKey: InjectionKey<SidebarContextValue> = Symbol("dz-sidebar");

export interface SidebarProviderProps {
  /** Whether the sidebar starts open, when uncontrolled. */
  defaultOpen?: boolean;
  /** Controls the sidebar's open state. */
  open?: boolean;
  /** Runs when the sidebar wants to open or close. */
  onOpenChange?: (open: boolean) => void;
  /** How the sidebar collapses. */
  collapsible?: SidebarCollapsible;
  /** Edge the sidebar sits on. */
  side?: SidebarSide;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export const SidebarProvider = defineComponent({
  name: "SidebarProvider",
  inheritAttrs: false,
  props: {
    defaultOpen: { type: Boolean, default: true },
    open: { type: Boolean, default: undefined },
    onOpenChange: { type: Function as PropType<(open: boolean) => void>, default: undefined },
    collapsible: { type: String as PropType<SidebarCollapsible>, default: "offcanvas" },
    side: { type: String as PropType<SidebarSide>, default: "left" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    const uncontrolledOpen = shallowRef(props.defaultOpen);
    const openMobile = shallowRef(false);
    const isMobile = shallowRef(false);

    let media: MediaQueryList | undefined;
    const updateMobile = (): void => {
      if (media) isMobile.value = media.matches;
    };
    onMounted(() => {
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
      media = window.matchMedia("(max-width: 767px)");
      updateMobile();
      media.addEventListener("change", updateMobile);
    });
    onUnmounted(() => media?.removeEventListener("change", updateMobile));

    const open = computed(() => props.open ?? uncontrolledOpen.value);

    const setOpen = (next: boolean | ((value: boolean) => boolean)): void => {
      const resolved = typeof next === "function" ? next(open.value) : next;
      if (props.open === undefined) uncontrolledOpen.value = resolved;
      props.onOpenChange?.(resolved);
    };

    const setOpenMobile = (next: boolean): void => {
      openMobile.value = next;
    };

    const toggleSidebar = (): void => {
      if (isMobile.value) openMobile.value = !openMobile.value;
      else setOpen((value) => !value);
    };

    const context: SidebarContextValue = {
      get state() {
        return open.value ? "expanded" : "collapsed";
      },
      get open() {
        return open.value;
      },
      setOpen,
      get openMobile() {
        return openMobile.value;
      },
      setOpenMobile,
      get isMobile() {
        return isMobile.value;
      },
      toggleSidebar,
      get collapsible() {
        return props.collapsible;
      },
      get side() {
        return props.side;
      },
    };

    provide(sidebarKey, context);

    let detach: (() => void) | undefined;
    onMounted(() => {
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key.toLowerCase() === "b" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          toggleSidebar();
        }
      };
      window.addEventListener("keydown", handleKeyDown);
      detach = () => window.removeEventListener("keydown", handleKeyDown);
    });
    onUnmounted(() => detach?.());

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__provider", props.className, attrClass as string | undefined);
      return h(
        "div",
        {
          ...rest,
          "data-state": open.value ? "expanded" : "collapsed",
          "data-side": props.side,
          "data-collapsible": props.collapsible,
          class: classValue || undefined,
        },
        slots.default?.(),
      );
    };
  },
});

/** Reads the sidebar's open state and controls. Throws outside `SidebarProvider`. */
export function useSidebar(): SidebarContextValue {
  const context = inject(sidebarKey, null);
  if (!context) throw new Error("useSidebar must be used within a SidebarProvider.");
  return context;
}

export interface SidebarProps {
  /** Edge the sidebar sits on; defaults to the provider's. */
  side?: SidebarSide;
  /** How the sidebar collapses; defaults to the provider's. */
  collapsible?: SidebarCollapsible;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/** The sidebar body: a fixed column beside the inset. */
export interface SidebarContentProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarFooterProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarGroupProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarGroupActionProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarGroupContentProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarGroupLabelProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarHeaderProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarInsetProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarInputProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarMenuProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarMenuBadgeProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarMenuItemProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarMenuSubProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarMenuSubItemProps {
  unstyled?: boolean;
  className?: string;
}

export interface SidebarSeparatorProps {
  unstyled?: boolean;
  className?: string;
}

export const Sidebar = defineComponent({
  name: "Sidebar",
  inheritAttrs: false,
  props: {
    side: { type: String as PropType<SidebarSide>, default: undefined },
    collapsible: { type: String as PropType<SidebarCollapsible>, default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    const context = useSidebar();
    return () => {
      const resolvedSide = props.side ?? context.side;
      const resolvedCollapsible = props.collapsible ?? context.collapsible;
      const sidebarClass = props.unstyled ? cn(props.className) : cn("ui-sidebar", props.className);
      if (context.isMobile) {
        return h(
          UIDrawer,
          {
            open: context.openMobile,
            onOpenChange: context.setOpenMobile,
            side: resolvedSide === "left" ? "start" : "end",
            modal: true,
          },
          {
            default: () => [
              h(UIDrawerBackdrop, { class: props.unstyled ? undefined : "ui-sidebar__overlay" }),
              h(
                UIDrawerContent,
                {
                  "aria-label": "Sidebar",
                  class: props.unstyled
                    ? cn(props.className)
                    : cn("ui-sidebar", "ui-sidebar--mobile", props.className),
                },
                slots,
              ),
            ],
          },
        );
      }
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar", props.className, attrClass as string | undefined);
      return h(
        "aside",
        {
          ...rest,
          "data-state": context.state,
          "data-side": resolvedSide,
          "data-collapsible": resolvedCollapsible,
          class: classValue || undefined,
        },
        slots.default?.(),
      );
    };
  },
});

export interface SidebarTriggerProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

function PanelIcon() {
  return h(
    "svg",
    {
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "aria-hidden": "true",
    },
    [
      h("rect", { x: "2", y: "2.5", width: "12", height: "11", rx: "1.5" }),
      h("path", { d: "M6 2.5v11" }),
    ],
  );
}

export const SidebarTrigger = defineComponent({
  name: "SidebarTrigger",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    const context = useSidebar();
    return () => {
      const { class: attrClass, onClick, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__trigger", props.className, attrClass as string | undefined);
      const handleClick = (event: MouseEvent): void => {
        const handlers = Array.isArray(onClick) ? onClick : onClick ? [onClick] : [];
        for (const fn of handlers) fn(event);
        context.toggleSidebar();
      };
      return h(
        Button,
        {
          ...rest,
          unstyled: true,
          type: "button",
          "data-sidebar": "trigger",
          "aria-label": (rest["aria-label"] as string | undefined) ?? "Toggle sidebar",
          onClick: handleClick,
          class: classValue || undefined,
        },
        slots.default ? slots.default() : h(PanelIcon),
      );
    };
  },
});

export interface SidebarRailProps {
  unstyled?: boolean;
  className?: string;
}

export const SidebarRail = defineComponent({
  name: "SidebarRail",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const context = useSidebar();
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__rail", props.className, attrClass as string | undefined);
      return h(Button, {
        ...rest,
        unstyled: true,
        type: "button",
        tabindex: -1,
        "data-sidebar": "rail",
        "aria-label": "Toggle sidebar",
        title: "Toggle sidebar",
        onClick: context.toggleSidebar,
        class: classValue || undefined,
      });
    };
  },
});

export const SidebarInset = defineComponent({
  name: "SidebarInset",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__inset", props.className, attrClass as string | undefined);
      return h("main", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export const SidebarInput = defineComponent({
  name: "SidebarInput",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__input", props.className, attrClass as string | undefined);
      return h("input", { ...rest, class: classValue || undefined });
    };
  },
});

export const SidebarHeader = defineComponent({
  name: "SidebarHeader",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__header", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export const SidebarFooter = defineComponent({
  name: "SidebarFooter",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__footer", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export const SidebarSeparator = defineComponent({
  name: "SidebarSeparator",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__separator", props.className, attrClass as string | undefined);
      return h("div", {
        ...rest,
        role: "separator",
        "aria-hidden": "true",
        class: classValue || undefined,
      });
    };
  },
});

export const SidebarContent = defineComponent({
  name: "SidebarContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__content", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export const SidebarGroup = defineComponent({
  name: "SidebarGroup",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__group", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export const SidebarGroupLabel = defineComponent({
  name: "SidebarGroupLabel",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__group-label", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export const SidebarGroupAction = defineComponent({
  name: "SidebarGroupAction",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__group-action", props.className, attrClass as string | undefined);
      return h(
        Button,
        { ...rest, unstyled: true, type: "button", class: classValue || undefined },
        slots.default?.(),
      );
    };
  },
});

export const SidebarGroupContent = defineComponent({
  name: "SidebarGroupContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__group-content", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export const SidebarMenu = defineComponent({
  name: "SidebarMenu",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__menu", props.className, attrClass as string | undefined);
      return h("ul", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export const SidebarMenuItem = defineComponent({
  name: "SidebarMenuItem",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__menu-item", props.className, attrClass as string | undefined);
      return h("li", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface SidebarMenuButtonProps {
  /** Marks the current item. */
  isActive?: boolean;
  /** Visual treatment; rendered as `data-variant`. */
  variant?: "default" | "outline";
  /** Control height; rendered as `data-size`. */
  size?: "default" | "sm";
  /** Shows on hover while the sidebar is collapsed to icons. */
  tooltip?: unknown;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export const SidebarMenuButton = defineComponent({
  name: "SidebarMenuButton",
  inheritAttrs: false,
  props: {
    isActive: { type: Boolean, default: false },
    variant: { type: String as PropType<"default" | "outline">, default: "default" },
    size: { type: String as PropType<"default" | "sm">, default: "default" },
    tooltip: { type: null, default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    const context = useSidebar();
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      const collapsedToIcons = context.collapsible === "icon" && context.state === "collapsed";
      const classValue = styled
        ? cn("ui-sidebar__menu-button", props.className, attrClass as string | undefined)
        : cn(props.className, attrClass as string | undefined);
      const content = () => [
        slots.default?.(),
        props.isActive
          ? null
          : h("span", { class: "ui-sidebar__menu-indicator", "aria-hidden": "true" }),
      ];
      const buttonProps: Record<string, unknown> = {
        ...rest,
        type: "button",
        "data-active": props.isActive ? "true" : undefined,
        "data-variant": styled ? props.variant : undefined,
        "data-size": styled ? props.size : undefined,
        class: classValue || undefined,
      };
      if (!props.tooltip || !collapsedToIcons) {
        return h(Button, { ...buttonProps, unstyled: true }, content());
      }
      return h(UITooltip, null, {
        default: () => [
          h(UITooltipTrigger, buttonProps, {
            default: content,
            render: ({ props: triggerProps }: { props: Record<string, unknown> }) =>
              h(Button, { ...triggerProps, unstyled: true }, content()),
          }),
          h(
            UITooltipContent,
            {
              side: context.side === "left" ? "right" : "left",
              class: "ui-sidebar__tooltip",
            },
            { default: () => props.tooltip },
          ),
        ],
      });
    };
  },
});

export interface SidebarMenuActionProps {
  /** Renders the action visibly even before hover. */
  showOnHover?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export const SidebarMenuAction = defineComponent({
  name: "SidebarMenuAction",
  inheritAttrs: false,
  props: {
    showOnHover: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__menu-action", props.className, attrClass as string | undefined);
      return h(
        Button,
        {
          ...rest,
          unstyled: true,
          type: "button",
          "data-show-on-hover": props.showOnHover ? "true" : undefined,
          class: classValue || undefined,
        },
        slots.default?.(),
      );
    };
  },
});

export const SidebarMenuBadge = defineComponent({
  name: "SidebarMenuBadge",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__menu-badge", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface SidebarMenuSkeletonProps {
  /** Shows the icon-sized block before the text bars. */
  showIcon?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export const SidebarMenuSkeleton = defineComponent({
  name: "SidebarMenuSkeleton",
  inheritAttrs: false,
  props: {
    showIcon: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__menu-skeleton", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, [
        props.showIcon
          ? h("div", { class: "ui-sidebar__menu-skeleton-icon", "aria-hidden": "true" })
          : null,
        h("div", { class: "ui-sidebar__menu-skeleton-text", "aria-hidden": "true" }),
      ]);
    };
  },
});

export const SidebarMenuSub = defineComponent({
  name: "SidebarMenuSub",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__menu-sub", props.className, attrClass as string | undefined);
      return h("ul", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export const SidebarMenuSubItem = defineComponent({
  name: "SidebarMenuSubItem",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sidebar__menu-sub-item", props.className, attrClass as string | undefined);
      return h("li", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface SidebarMenuSubButtonProps {
  /** Marks the current sub item. */
  isActive?: boolean;
  /** Control height; rendered as `data-size`. */
  size?: "md" | "sm";
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export const SidebarMenuSubButton = defineComponent({
  name: "SidebarMenuSubButton",
  inheritAttrs: false,
  props: {
    isActive: { type: Boolean, default: false },
    size: { type: String as PropType<"md" | "sm">, default: "md" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      const classValue = styled
        ? cn("ui-sidebar__menu-sub-button", props.className, attrClass as string | undefined)
        : cn(props.className, attrClass as string | undefined);
      return h(
        "a",
        {
          ...rest,
          "data-active": props.isActive ? "true" : undefined,
          "data-size": styled ? props.size : undefined,
          class: classValue || undefined,
        },
        slots.default?.(),
      );
    };
  },
});
