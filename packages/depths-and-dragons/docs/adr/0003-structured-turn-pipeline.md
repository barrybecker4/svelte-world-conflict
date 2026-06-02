---
status: accepted
---

# Four-call structured turn pipeline per beat

Each narrative beat runs four LLM calls in order: PlayerBeatPlan → Narrative → Bookkeeping → Sheet sync. Bookkeeping emits `BookkeepingDiff` for world state (map, events, objectives); sheet sync emits character `deltas` (inventory, currency, HP, etc.). The server applies both after validation. We split responsibilities so map/objectives and character sheets do not fight in one schema, and so debugging “missing state” means tracing which call owns the field—not adding a fifth ad-hoc scraper. Skipping or reordering calls (e.g. OOC-only beats) is a pipeline condition change, not an excuse to parse chat in TypeScript.

Detail: [STRUCTURED-TURNS-PLAN.md](../STRUCTURED-TURNS-PLAN.md).
