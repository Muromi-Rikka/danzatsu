// Glyphs ported from the React block. Render-function only; no template compiler.
import { defineComponent, h } from "vue";

export const MarkIcon = defineComponent({
  name: "MarkIcon",
  setup() {
    return () =>
      h(
        "svg",
        { width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
        [
          h("path", {
            d: "M18.9905 19H19M18.9905 19C18.3678 19.6175 17.2393 19.4637 16.4479 19.4637C15.4765 19.4637 15.0087 19.6537 14.3154 20.347C13.7251 20.9374 12.9337 22 12 22C11.0663 22 10.2749 20.9374 9.68457 20.347C8.99128 19.6537 8.52349 19.4637 7.55206 19.4637C6.76068 19.4637 5.63218 19.6175 5.00949 19C4.38181 18.3776 4.53628 17.2444 4.53628 16.4479C4.53628 15.4414 4.31616 14.9786 3.59938 14.2618C2.53314 13.1956 2.00002 12.6624 2 12C2.00001 11.3375 2.53312 10.8044 3.59935 9.73817C4.2392 9.09832 4.53628 8.46428 4.53628 7.55206C4.53628 6.76065 4.38249 5.63214 5 5.00944C5.62243 4.38178 6.7556 4.53626 7.55208 4.53626C8.46427 4.53626 9.09832 4.2392 9.73815 3.59937C10.8044 2.53312 11.3375 2 12 2C12.6625 2 13.1956 2.53312 14.2618 3.59937C14.9015 4.23907 15.5355 4.53626 16.4479 4.53626C17.2393 4.53626 18.3679 4.38247 18.9906 5C19.6182 5.62243 19.4637 6.75559 19.4637 7.55206C19.4637 8.55858 19.6839 9.02137 20.4006 9.73817C21.4669 10.8044 22 11.3375 22 12C22 12.6624 21.4669 13.1956 20.4006 14.2618C19.6838 14.9786 19.4637 15.4414 19.4637 16.4479C19.4637 17.2444 19.6182 18.3776 18.9905 19Z",
            stroke: "currentColor",
            "stroke-width": "1.6",
          }),
          h("path", {
            d: "M9 12.8929C9 12.8929 10.2 13.5447 10.8 14.5C10.8 14.5 12.6 10.75 15 9.5",
            stroke: "currentColor",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-width": "1.6",
          }),
        ],
      );
  },
});

export const CheckIcon = defineComponent({
  name: "CheckIcon",
  setup() {
    return () =>
      h(
        "svg",
        { width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
        [
          h("path", {
            d: "M5 14L8.5 17.5L19 6.5",
            stroke: "currentColor",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-width": "1.8",
          }),
        ],
      );
  },
});

export const EditIcon = defineComponent({
  name: "EditIcon",
  setup() {
    return () =>
      h(
        "svg",
        { width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
        [
          h("path", {
            d: "M16.4249 4.60509L17.4149 3.6151C18.2351 2.79497 19.5648 2.79497 20.3849 3.6151C21.205 4.43524 21.205 5.76493 20.3849 6.58507L19.3949 7.57506M16.4249 4.60509L9.76558 11.2644C9.25807 11.772 8.89804 12.4078 8.72397 13.1041L8 16L10.8959 15.276C11.5922 15.102 12.228 14.7419 12.7356 14.2344L19.3949 7.57506M16.4249 4.60509L19.3949 7.57506",
            stroke: "currentColor",
            "stroke-linejoin": "round",
            "stroke-width": "1.6",
          }),
          h("path", {
            d: "M18.9999 13.5C18.9999 16.7875 18.9999 18.4312 18.092 19.5376C17.9258 19.7401 17.7401 19.9258 17.5375 20.092C16.4312 21 14.7874 21 11.4999 21H11C7.22876 21 5.34316 21 4.17159 19.8284C3.00003 18.6569 3 16.7712 3 13V12.5C3 9.21252 3 7.56879 3.90794 6.46244C4.07417 6.2599 4.2599 6.07417 4.46244 5.90794C5.56879 5 7.21252 5 10.5 5",
            stroke: "currentColor",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-width": "1.6",
          }),
        ],
      );
  },
});

export const CrossIcon = defineComponent({
  name: "CrossIcon",
  setup() {
    return () =>
      h(
        "svg",
        { width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
        [
          h("path", {
            d: "M18 6L6.00081 17.9992M17.9992 18L6 6.00085",
            stroke: "currentColor",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-width": "1.8",
          }),
        ],
      );
  },
});

export const ChevronIcon = defineComponent({
  name: "ChevronIcon",
  setup() {
    return () =>
      h(
        "svg",
        { width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
        [
          h("path", {
            d: "M9.00005 6C9.00005 6 15 10.4189 15 12C15 13.5812 9 18 9 18",
            stroke: "currentColor",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-width": "1.8",
          }),
        ],
      );
  },
});

export const SourceIcon = defineComponent({
  name: "SourceIcon",
  setup() {
    return () =>
      h(
        "svg",
        {
          viewBox: "0 0 24 24",
          fill: "currentColor",
          "aria-hidden": "true",
          style: { color: "var(--ui-rvcc-strong, var(--ui-rvc-ink, #181717))" },
        },
        [
          h("path", {
            d: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
          }),
        ],
      );
  },
});

export const UndoIcon = defineComponent({
  name: "UndoIcon",
  setup() {
    return () =>
      h(
        "svg",
        { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
        [
          h("path", {
            d: "M9 14L4 9L9 4",
            stroke: "currentColor",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-width": "1.6",
          }),
          h("path", {
            d: "M4 9H14.5C18.09 9 21 11.91 21 15.5V20",
            stroke: "currentColor",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-width": "1.6",
          }),
        ],
      );
  },
});

export const NoteIcon = defineComponent({
  name: "NoteIcon",
  setup() {
    return () =>
      h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
        h("path", {
          d: "M12 2.5L13.7 8.7L19.9 10.4L13.7 12.1L12 18.3L10.3 12.1L4.1 10.4L10.3 8.7L12 2.5Z",
          fill: "currentColor",
        }),
        h("path", {
          d: "M18.5 15.5L19.3 18.2L22 19L19.3 19.8L18.5 22.5L17.7 19.8L15 19L17.7 18.2L18.5 15.5Z",
          fill: "currentColor",
        }),
      ]);
  },
});
