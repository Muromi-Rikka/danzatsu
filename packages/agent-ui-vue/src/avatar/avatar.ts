import { defineComponent, h, type PropType } from "vue";
import {
  Avatar as UIAvatar,
  AvatarFallback as UIAvatarFallback,
  AvatarImage as UIAvatarImage,
} from "@ui-sdk/vue/avatar";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/avatar/avatar.css";

export type AvatarSize = "default" | "sm" | "lg";

export interface AvatarProps {
  /** Control diameter; rendered as `data-size`. */
  size?: AvatarSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  onLoadingStatusChange?: (status: string, details: unknown) => unknown;
}

interface AvatarPartProps {
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped avatar on the ui-sdk avatar behavior, which swaps the image
 * for its fallback while loading or after a failure.
 */
export const Avatar = defineComponent({
  name: "Avatar",
  inheritAttrs: false,
  props: {
    size: { type: String as PropType<AvatarSize>, default: "default" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    onLoadingStatusChange: {
      type: Function as PropType<(status: string, details: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UIAvatar,
        {
          ...rest,
          onLoadingStatusChange: props.onLoadingStatusChange,
          "data-size": props.unstyled ? undefined : props.size,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-avatar", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const AvatarImage = defineComponent({
  name: "AvatarImage",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UIAvatarImage,
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-avatar__image", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const AvatarFallback = defineComponent({
  name: "AvatarFallback",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UIAvatarFallback,
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-avatar__fallback", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const AvatarBadge = defineComponent({
  name: "AvatarBadge",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "span",
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-avatar__badge", props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});

export const AvatarGroup = defineComponent({
  name: "AvatarGroup",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "div",
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-avatar__group", props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});
