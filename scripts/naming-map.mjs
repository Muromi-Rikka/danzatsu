// The single source for the Danzatsu vocabulary. Both the naming guard and any
// identifier codemod read these tables; do not invent synonyms elsewhere.

/** Component metaphors, keyed lowercase. Case is restored per word by `renameWord`. */
export const WORD_MAP = {
  crew: "team",
  handoff: "relay",
  fleet: "pool",
  trail: "track",
  ledger: "record",
  waterfall: "cascade",
  swimlane: "lane",
  radar: "watch",
  bracket: "match",
  contender: "candidate",
  verdict: "result",
  judging: "comparing",
  beside: "companion",
  kept: "retained",
  pop: "drawer",
  undone: "reverted",
};

/** Whole-identifier overrides; they win over the word table. */
export const COMPOUND_MAP = {
  formatCost: "renderCost",
  defaultFormatCost: "defaultRenderCost",
  formatCostDefault: "renderCostDefault",
  formatTime: "renderTime",
  defaultFormatTime: "defaultRenderTime",
  formatDate: "renderDate",
  needsYou: "attention",
  needsYouBadge: "attentionBadge",
  needsYouLabel: "attentionLabel",
  needsYouOne: "attentionOne",
  pointAt: "focusEntry",
  handOff: "assignRef",
  popped: "windowOpen",
  pops: "drawerPositions",
};

const WORD_PATTERN = /[A-Z]+[a-z]*|[a-z]+|[0-9]+/g;

/** Words inside one underscore/dollar-free segment of an identifier. */
export function wordsOfSegment(segment) {
  return segment.match(WORD_PATTERN) ?? [];
}

/** Every word of an identifier, in order, separators dropped. */
export function wordsOf(identifier) {
  const words = [];
  for (const segment of identifier.split(/[_$]/)) words.push(...wordsOfSegment(segment));
  return words;
}

function renameWord(word) {
  const lower = word.toLowerCase();
  let target = Object.hasOwn(WORD_MAP, lower) ? WORD_MAP[lower] : undefined;
  if (!target && lower.endsWith("s")) {
    const singular = lower.slice(0, -1);
    if (Object.hasOwn(WORD_MAP, singular)) target = `${WORD_MAP[singular]}s`;
  }
  if (!target) return word;
  if (word === word.toUpperCase() && word !== lower) return target.toUpperCase();
  if (word[0] === word[0].toUpperCase()) return target[0].toUpperCase() + target.slice(1);
  return target;
}

/**
 * Renames one identifier. Identifiers rooted in a component export name are
 * component identity and stay frozen; everything else follows the tables.
 */
export function renameIdentifier(identifier, exportNames = []) {
  if (exportNames.some((exportName) => identifier.startsWith(exportName))) return identifier;
  const override = Object.hasOwn(COMPOUND_MAP, identifier) ? COMPOUND_MAP[identifier] : undefined;
  if (override) return override;
  const parts = identifier.split(/([_$])/);
  return parts
    .map((part, index) =>
      index % 2 === 1 ? part : part.replace(WORD_PATTERN, (word) => renameWord(word)),
    )
    .join("");
}

/** True when the identifier still carries a word or override the map replaces. */
export function staleIdentifier(identifier) {
  return (
    Object.hasOwn(COMPOUND_MAP, identifier) ||
    wordsOf(identifier).some((word) => {
      const lower = word.toLowerCase();
      if (Object.hasOwn(WORD_MAP, lower)) return true;
      return lower.endsWith("s") && Object.hasOwn(WORD_MAP, lower.slice(0, -1));
    })
  );
}
