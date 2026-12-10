import { defineComponent, h } from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/table/table.css";

interface TablePartProps {
  unstyled?: boolean;
  className?: string;
}

export type TableProps = TablePartProps;

const partProps = {
  unstyled: { type: Boolean, default: false },
  className: { type: String, default: undefined },
};

function definePart(name: string, tag: string, base: string) {
  return defineComponent({
    name,
    inheritAttrs: false,
    props: partProps,
    setup(props, { slots, attrs }) {
      return () => {
        const { class: attrClass, ...rest } = attrs;
        const classValue = props.unstyled
          ? cn(props.className, attrClass as string | undefined)
          : cn(base, props.className, attrClass as string | undefined);
        return h(tag, { ...rest, class: classValue || undefined }, slots);
      };
    },
  });
}

/**
 * shadcn-shaped table: a scroll container around a plain table.
 */
export const Table = defineComponent({
  name: "Table",
  inheritAttrs: false,
  props: partProps,
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-table", props.className, attrClass as string | undefined);
      return h("div", { class: props.unstyled ? undefined : "ui-table__container" }, [
        h("table", { ...rest, class: classValue || undefined }, slots),
      ]);
    };
  },
});

export const TableHeader = definePart("TableHeader", "thead", "ui-table__header");
export const TableBody = definePart("TableBody", "tbody", "ui-table__body");
export const TableFooter = definePart("TableFooter", "tfoot", "ui-table__footer");
export const TableRow = definePart("TableRow", "tr", "ui-table__row");
export const TableHead = definePart("TableHead", "th", "ui-table__head");
export const TableCell = definePart("TableCell", "td", "ui-table__cell");
export const TableCaption = definePart("TableCaption", "caption", "ui-table__caption");
