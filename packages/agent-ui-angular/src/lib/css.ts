type Custom = Record<`--${string}`, string | number | undefined>;
export type CssStyle = Record<string, string | number | undefined> & Custom;

/**
 * Numeric style values are pixels, exactly like React's style objects; these
 * properties are the exception and stay unitless.
 */
const UNITLESS: Record<string, true> = {
  animationiterationcount: true,
  aspectratio: true,
  borderimageoutset: true,
  borderimageslice: true,
  borderimagewidth: true,
  boxflex: true,
  boxflexgroup: true,
  boxordinalgroup: true,
  columncount: true,
  columns: true,
  fillopacity: true,
  flex: true,
  flexgrow: true,
  flexpositive: true,
  flexshrink: true,
  flexnegative: true,
  flexorder: true,
  floodopacity: true,
  fontweight: true,
  gridarea: true,
  gridcolumn: true,
  gridcolumnend: true,
  gridcolumnspan: true,
  gridcolumnstart: true,
  gridrow: true,
  gridrowend: true,
  gridrowspan: true,
  gridrowstart: true,
  lineclamp: true,
  lineheight: true,
  opacity: true,
  order: true,
  orphans: true,
  scale: true,
  stopopacity: true,
  strokedasharray: true,
  strokedashoffset: true,
  strokemiterlimit: true,
  strokeopacity: true,
  strokewidth: true,
  tabsize: true,
  widows: true,
  zindex: true,
  zoom: true,
};

const UNITLESS_NAME = (key: string): boolean => {
  if (key.startsWith("--")) return true;
  const name = key
    .replace(/^(?:-webkit-|-moz-|-ms-|-o-|Webkit|Moz|ms|O)-?/, "")
    .replaceAll("-", "")
    .toLowerCase();
  return UNITLESS[name] === true;
};

const styleProperty = (key: string): string => {
  if (key.startsWith("--")) return key;
  const dashed = key.replace(/([A-Z])/g, (letter) => `-${letter.toLowerCase()}`);
  if (dashed.startsWith("-")) return dashed;
  if (dashed.startsWith("ms-") || dashed.startsWith("moz-") || dashed.startsWith("o-")) {
    return `-${dashed}`;
  }
  return dashed;
};

/** Serializes a style object, including custom properties, for `[attr.style]`. */
export function cssText(style?: CssStyle): string {
  if (!style) return "";
  const parts: string[] = [];
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined || value === null) continue;
    const text =
      typeof value === "number" && value !== 0 && !UNITLESS_NAME(key)
        ? `${value}px`
        : String(value);
    parts.push(`${styleProperty(key)}: ${text};`);
  }
  return parts.join(" ");
}
