---
status: accepted
---

# LLM-only updates to saved game state

Saved game state (map, HP, inventory, objectives, party layout, and similar) must change only through Zod-validated JSON from the structured turn LLMs, applied deterministically in TypeScript. We do not infer or repair state from DM prose, player chat, or event text using regular expressions, keyword lists, or other string heuristics. When bookkeeping omits a field, fix prompts, schema hints, or validation—not TypeScript parsers. This is deliberate: NL fallbacks look like quick fixes but diverge from player intent, resist testing, and are removed by `partyLayoutFromText.guard.test.ts` when added as `*_PATTERN` constants.

Agent workflow: [AGENTS.md](../../AGENTS.md). Pipeline detail: [STRUCTURED-TURNS-PLAN.md](../STRUCTURED-TURNS-PLAN.md).
