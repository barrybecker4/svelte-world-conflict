# @dnd/game-core

Pure D&D rules, types, and scenario data for Depths & Dragons: maps, sheets, dice, validated diff schemas, and deterministic apply logic. No Svelte, Workers, or LLM calls.

Product vocabulary (beats, narrative, session worker, LLM-only policy): [depths-and-dragons/CONTEXT.md](../depths-and-dragons/CONTEXT.md) and [AGENTS.md](../depths-and-dragons/AGENTS.md). Platform sync terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md). Canonical package import paths: [IMPORTS.md](./IMPORTS.md).

## Language

**Blueprint**:
Authored level layout (tiles, doors, entities) loaded from scenario map data before a run starts.
_Avoid_: level file, map json

**Level**:
Runtime map state derived from a **Blueprint** during play (open doors, entity runtime, transitions).
_Avoid_: scene, zone (unless UI defines them)

**Exploration map**:
Runtime record of where party members and groups stand on the current **Level** (room or tile ids).
_Avoid_: minimap state, position blob

**Scenario**:
Packaged adventure definition (levels, objectives, constraints) under `data/scenarios/`. The catalog in `data/scenarios/catalog.json` lists bundled scenarios; cover art lives in `data/scenarios/assets/{id}.webp` and is served at `/scenarios/{id}.webp` via `scenarioCoverImageUrl`.
_Avoid_: campaign, module file

**Lore pack**:
Chunked scenario background for RAG under `data/lore/{lorePackId}/`; `lorePackId` on scenario JSON must match the folder name.
_Avoid_: adventure text blob (unversioned)

**Party layout**:
Which characters are grouped together on the **Exploration map**; split and regroup come from **Player beat plan** JSON only. TypeScript may reject incoherent split `actionText` or skip apply when the beat plan signals door/check focus — it does not parse player chat for split, regroup, or door intent.
_Avoid_: formation, party split (vague)

**Companion**:
Named traveling NPC on a roster (`dnd.companions`); auto-follows a party group; GM sheet in `dnd.companionSheets`. Not a PC seat in **Party layout**.
_Avoid_: hireling, extra slot

**Force**:
Aggregate army/militia (`dnd.forces`) with count/quality/morale; auto-follows a party group; no soldier sheets.
_Avoid_: companion swarm

**Character sheet**:
Per-PC rules state (abilities, HP, inventory, spell slots, etc.) updated via validated **Sheet delta** records. Companion sheets use the same shape under `dnd.companionSheets`.
_Avoid_: stat block (paper SRD sense)

**Player beat plan**:
Validated JSON shape for planned doors, movement, rolls, casts, and **Party layout** before narrative runs.
_Avoid_: beat plan (when the full pipeline is meant), intent blob

**Player beat plan finalizer**:
Deep module that finalizes a raw **Player beat plan** (movement merge, door enrich, regroup, combat inject) and resolves door lifecycle timing. Does not call LLMs.
_Avoid_: prepareBeatPlanForServer (compat wrapper), ensure* combat helpers (internals)

**Bookkeeping diff**:
Validated JSON shape for world updates (map, entities, objectives) the server merges into **Exploration map** and scenario progress.
_Avoid_: world patch, map json (generic)

**Bookkeeping integrity**:
Deep module owning soft validation of a **Bookkeeping diff** against the **Player beat plan**, policy enforcement, combat/objective/TPK merges, apply, and auto-XP. Does not call LLMs.
_Avoid_: bookkeeping phase (worker orchestration), policy (when the full seam is meant)

**Sheet delta**:
Validated per-character change list (HP, items, currency, etc.) applied to a **Character sheet**.
_Avoid_: inventory patch, character diff (generic)

**Monster compendium**:
Curated gameplay stats for blueprint `entityId` values under `data/monsters/compendium.json` (combat rolls, XP, procedural spawn tier). Blueprints reference `entityId`; the compendium supplies deterministic mechanics.
_Avoid_: bestiary (full SRD stat block), inline monster tables in combat/XP modules
