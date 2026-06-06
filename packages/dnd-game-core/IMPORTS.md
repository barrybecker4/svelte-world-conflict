# Canonical imports for `@dnd/game-core`

Use these subpaths in apps and workers. They match [CONTEXT.md](./CONTEXT.md) vocabulary. Avoid pass-through modules that only re-export siblings unless listed here as intentional facades.

Wildcard `@dnd/game-core/*` still resolves any `src/*.ts` file, but prefer the paths below so refactors stay predictable.

| Concept | Import from | Notes |
|--------|-------------|--------|
| Shared types | `@dnd/game-core/types` | `GameRecord`, sheets, chat, scenarios |
| Game record / lobby | `@dnd/game-core/game/difficulty`, `game/guards`, `game/retention`, `game/gameVersion`, `game/normalizeGameRecord` | Difficulty, retention, optimistic save version, record guard |
| Player limits | `@dnd/game-core/player/limits` | `DEFAULT_MAX_PLAYERS`, `PLAYER_COLORS`, … |
| Chat limits | `@dnd/game-core/chat/constants` | `CHAT_TAIL_MAX`, `CHAT_HISTORY_PROMPT_MAX` |
| Event log limits | `@dnd/game-core/event/constants` | `RECENT_EVENTS_PROMPT_MAX`, `COMPRESS_EVENT_THRESHOLD` |
| Turn / session timing | `@dnd/game-core/turn/sessionConstants` | Debounce, DM timeouts, narrative token batching |
| Claude model ids | `@dnd/game-core/display/chat/claudeModels` | Canonical Anthropic API model ids (update here only) |
| Narrative model config | `@dnd/game-core/display/chat/configureNarrativeModels` | Allowlisted narrative model ids at game creation |
| **Scenario** registry | `@dnd/game-core/scenario/scenarios` | `getScenarioById`, `listScenarios`, `defaultScenarioId` |
| Scenario cover URL | `@dnd/game-core/scenario/scenarioAssets` | `scenarioCoverImageUrl` — derived from scenario id |
| **Level** / **Blueprint** runtime | `@dnd/game-core/level/levelState` | Campaign levels, reveal, blueprint mode (facade over `levelGeneration`, `levelReveal`, `blueprintLevelTransition`) |
| **Exploration map** | `@dnd/game-core/map/explorationMap` | Create, apply updates, map view (facade) |
| Map update apply | `@dnd/game-core/map/applyGameMapUpdate` | Blueprint vs freeform apply, movement phase |
| Map grid / tiles | `@dnd/game-core/map/explorationMapGrid` | Grid carving, visibility, tile constants (facade over `map/grid/*`) |
| Map directions | `@dnd/game-core/map/directions/mapDirections` | Compass bearings, connection keys |
| Map prompt / exits | `@dnd/game-core/map/view/explorationMapFormat` | Room exits, level transitions, LLM prompt formatting |
| Map client view | `@dnd/game-core/map/view/mapViewport`, `mapPointerHit`, `mapClientMovement` | Viewport, hit testing, nav buttons |
| Map rendering | `@dnd/game-core/map/render/mapTileBaseRender`, `mapMarkerRender`, `mapAppearanceRender`, `mapRenderConstants`, `parchmentTileset` | Canvas paint helpers (not `mapTileRender`) |
| Map levels | `@dnd/game-core/map/core/levels/mapLevels` | Vertical level inference and filtering |
| **Player beat plan** | `@dnd/game-core/turn/plan/playerBeatPlan` | Schema types |
| Structured turn phases | `@dnd/game-core/turn/server/applyStructuredServerBeat` | Beat / movement / bookkeeping orchestration |
| Beat-plan doors | `@dnd/game-core/turn/doors/beatPlanDoors` | Door coordinator |
| Player movement resolve | `@dnd/game-core/level/resolvePlayerMovement` | Types + `resolveMovementFromBeatPlan` (facade) |
| Blueprint navigation | `@dnd/game-core/level/blueprintMovement` | Directions, exits, block reasons, `findBlueprintConnection` (facade) |
| **Bookkeeping diff** schema | `@dnd/game-core/bookkeeping/schema` | Zod parse; freeform `mapUpdate.discover[].levelDelta` sets vertical floor |
| **Bookkeeping diff** apply | `@dnd/game-core/bookkeeping/apply/applyBookkeepingDiff` | Apply pipeline |
| Bookkeeping policy | `@dnd/game-core/bookkeeping/policy/bookkeepingPolicy` | Pre-apply guards and merges |
| Sheet sync | `@dnd/game-core/bookkeeping/sync/sheetSync` | Sheet-sync LLM deltas |
| **Party layout** | `@dnd/game-core/party/partyLayout` | Groups, validation |
| Party regroup | `@dnd/game-core/party/partyRegroup` | Merge groups, exploration share |
| Split validation | `@dnd/game-core/party/partyLayoutFromText` | Coherence of beat-plan split `actionText` only |
| **Sheet delta** | `@dnd/game-core/sheet/apply/applySheetDelta` | Per-character apply |
| Sheet delta batch | `@dnd/game-core/sheet/apply/applySheetDeltasFromBookkeeping` | Apply bookkeeping deltas to game sheets |
| PC combat sync | `@dnd/game-core/sheet/combat/pcDamageSync` | HP capture, damage merge, sheet key for damage targets |
| Monster defeat sync | `@dnd/game-core/sheet/combat/combatDefeatSync` | Infer/merge blueprint monster defeats |
| XP / level-up | `@dnd/game-core/sheet/progression/autoXpAward`, `levelUpNarrative` | Auto XP awards and level-up chat narrative |
| Sheet display | `@dnd/game-core/sheet/display/sheetDisplay`, `formatInventory` | Client character sheet formatting |
| DM narration display | `@dnd/game-core/display/chat/chatPanelDisplay`, `display/chat/modelLabel`, `display/chat/configureNarrativeModels`, `display/narration/sanitizeDmNarrationForPlayers` | Chat labels, model config, and player-facing DM text cleanup |
| DM leak strippers | `@dnd/game-core/display/strip/stripPcDialogue`, other `display/strip/*` | Individual narration leak filters (also composed by sanitize) |
| Sheet keys | `@dnd/game-core/sheet/sheetKeys` | Resolve sheet id to record key |
| **Monster compendium** | `@dnd/game-core/monsters/monsterCompendium` | `resolveMonsterEntry`, combat/XP lookup, procedural spawn templates |
| Scenario data files | `@dnd/game-core/data/*` | JSON / scenario / map assets |
| Lore RAG chunks | `@dnd/game-core/lore/loreChunks` | `getLoreChunksForPack`, `getAllLoreChunkMaps` |
| SRD RAG stub | `@dnd/game-core/data/srd/chunks.json` | Dev keyword search + Vectorize hydration fallback |
| Map variant build (dev) | `@dnd/game-core/level/buildMapVariant`, `@dnd/game-core/level/buildAuthoredVariant` | Offline `generate:map-variants` script only; not runtime |

Do not add new one-line re-export files; extend an existing module or add a row here when introducing a public seam.
