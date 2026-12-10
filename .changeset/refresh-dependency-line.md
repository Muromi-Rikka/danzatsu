---
"@danzatsu/agent-ui-core": patch
"@danzatsu/agent-ui": patch
"@danzatsu/agent-ui-blocks": patch
"@danzatsu/agent-ui-solid": patch
"@danzatsu/agent-ui-blocks-solid": patch
"@danzatsu/agent-ui-angular": patch
"@danzatsu/agent-ui-blocks-angular": patch
"@danzatsu/agent-ui-vue": patch
"@danzatsu/agent-ui-blocks-vue": patch
---

Move the packages onto the December 2026 dependency line: Angular 22.3.3, Solid 2.0.5, Playwright 1.65.2, Vite 8.4.2, Vitest 5.1.2, `@ui-sdk` beta.25, `@x18n` 0.2.0, Astro 7.5.0, oxfmt 0.82 and oxlint 1.97. TypeScript stays at 6.0.3 for the Angular compiler-cli peer range. Rendered output is unchanged — verified by the capture gate across all four frameworks in both themes.

This release also lands the mandatory changeset rule in `AGENTS.md`: every change ships with its own changeset entry, so no release can go out undocumented. No component API or rendered output changes.
