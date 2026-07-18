import type { GameRecord } from '@dnd/game-core/types';
import type { ChatMessage } from '@dnd/game-core/types';
import { formatPlayerTurnsForBookkeeping } from '../narrative/formatChatForLlm';
import { formatBeatPlanForPrompt, type PlayerBeatPlan } from '@dnd/game-core/turn/plan/playerBeatPlan';
import { formatVisualRegistryForPrompt } from '@dnd/game-core/visual/visualRegistry';
import {
    formatExplorationMapForPrompt,
    formatExitsForPrompt,
    formatCompassNavForPrompt,
    formatBlueprintEntitiesForPrompt
} from '@dnd/game-core/map/view/explorationMapFormat';
import { formatObjectivesForPrompt } from '@dnd/game-core/scenario/objectiveProgress';
import { getScenarioById } from '../scenarioData';
import { formatDifficultyBookkeepingBlock, formatDifficultyBookkeepingSchemaHint } from './difficultyPrompts';
import type { BookkeepingPromptContext } from './types';
import { formatSheetSnapshot, formatTravelersForPrompt } from './formatSheetSnapshot';

export type { BookkeepingPromptContext } from './types';
export function buildBookkeepingSystem(ctx?: BookkeepingPromptContext): string {
    const difficulty = ctx?.difficulty ?? 'easy';
    const difficultyRules = formatDifficultyBookkeepingBlock(difficulty);
    const objectiveRules = ctx?.oocKnowledgeBeat
        ? `- WWIK BEAT: Emit empty/minimal JSON only — no mapUpdate, no objectiveUpdate, no visualEntities, no events unless absolutely required. Knowledge answers live in narrative only. When the answer discloses durable facts about a traveling companion or force, you MAY emit companionUpdate.revealFacts or forceUpdate.revealFacts (include "count-known" when exact force headcount is revealed).`
        : ctx?.oocOnlyBeat
          ? `- OOC-ONLY BEAT: Sheet-sync handles character deltas; you emit map/objective/event JSON only. When the player asks to reveal or track objectives, set objectiveUpdate.objectiveRevealIds using ids from SCENARIO OBJECTIVES. When the player explicitly asks to check off or mark a subquest complete, set objectiveUpdate.subquestComplete to the matching subquest id string—never set subquestComplete to true/false. Never set primaryComplete or scenarioFailed on OOC-only beats (server strips them). Do NOT use objectiveRevealIds for completion. When the player asks about a prior defeat and the narrative agrees, emit mapUpdate.entityStates with state "defeated" for matching BLUEPRINT ENTITIES ids. When the player asks about a blocked exit or door and the narrative confirms it is open, emit mapUpdate.doorStates using the ROOM EXITS "to open" hint for the blocked exit whose compass bearing matches the direction named in player turns (south/southward → south exit, etc.); never open a different direction's door when the player named one bearing. When AUTHORITATIVE PLAYER BEAT PLAN lists doorStates, repeat those exactly. When players recruit a named NPC into the traveling party or ask an ally to leave, emit companionUpdate (recruit/dismiss). When they raise, reinforce, or disband an unnamed group/army/militia, emit forceUpdate. Do NOT invent an admin roster UI. Do NOT emit visualEntities or travel/discovery mapUpdate on OOC-only beats.`
          : `- objectiveUpdate REQUIRED when the narrative first introduces a quest hook to the party (NPC briefing, discovered clue, obvious goal): set objectiveReveal to one objective id (max one id per turn; use ids from SCENARIO OBJECTIVES in the user prompt). Set primaryComplete true only when the narrative unambiguously satisfies the PRIMARY objective AND the PRIMARY COMPLETION GATE in SCENARIO OBJECTIVES is met — never on partial progress (e.g. one fight won, goal mentioned, WWIK/lore answer, or still outside the required room/level). Set subquestComplete to one subquest id string when that subquest is clearly completed (max one id per turn; use exact ids from SCENARIO OBJECTIVES). Never set subquestComplete to true or false — booleans are only for primaryComplete. When AUTHORITATIVE PLAYER BEAT PLAN lists objectivesComplete, repeat each id in objectiveUpdate (primaryComplete for the primary id; subquestComplete for the first subquest id; subquestCompleteIds for any additional subquest ids) unless the PRIMARY COMPLETION GATE blocks primary completion. Set scenarioFailed true and failureConditionId when a listed failure condition is clearly met (e.g. total party defeat with every PC at 0 HP, permanent abandonment). Never set scenarioFailed or failureConditionId "tpk" because enemies/monsters were defeated, slain, or the party won a fight — that is victory, not failure. Never set tpk while any PC still has HP above 0. One PC (or any subset of the party) dying or falling unconscious — from combat, drowning, falling, poison, or any other cause — is never scenarioFailed on its own; surviving PCs may still act, retreat, or attempt to stabilize/resurrect the downed ally. Only set scenarioFailed for the whole-party-death case when every PC sheet is at 0 HP. Never set objectiveUpdate on OOC-only beats.`;

    const mapRules = ctx?.blueprintMode
        ? `- BLUEPRINT MAP MODE: Party position was already applied from AUTHORITATIVE PLAYER BEAT PLAN—do NOT emit mapUpdate.move, mapUpdate.reveal, mapUpdate.discover, or mapUpdate.levelTransition. Use mapUpdate.doorStates when doors open or close. REQUIRED when prose describes a door or gated passage opening or closing: emit mapUpdate.doorStates with from/to room ids from ROOM EXITS "to open" hints or from AUTHORITATIVE PLAYER BEAT PLAN doorStates. REQUIRED when prose describes monsters killed, slain, or defeated: emit mapUpdate.entityStates with state "defeated" using entity ids from BLUEPRINT ENTITIES. Also use entityStates when traps are discovered/disarmed, treasure looted, puzzles solved, or secret doors opened. Use mapUpdate.present only for transient creatures not in the blueprint. Use mapUpdate.landmarks only for new fixed features tied to a known room id. Reuse ids from CURRENT EXPLORATION MAP only.`
        : `- FREEFORM MAP: If the beat plan already moved the party, do not emit mapUpdate.move, mapUpdate.reveal, or mapUpdate.levelTransition unless the narrative places them somewhere the beat plan did not. When the scene enters a new area, include mapUpdate.discover with stable kebab-case id, label, connectFrom, and connectDirection ("n"|"s"|"e"|"w"). Include appearance when not default dungeon ("outdoor", "cavern", "circle"). REQUIRED levelDelta when the new room is on a different vertical floor than connectFrom: "down" for stairs deeper / into citadel, "up" for climbing back toward surface, "same" for lateral passage on the same floor (omit only when clearly same floor). Add mapUpdate.move for witnessing sheetIds when they enter a mapped place. Use mapUpdate.doorStates, present, and landmarks when the narrative establishes them. Reuse ids from CURRENT EXPLORATION MAP.`;

    return `You extract structured world-state updates from a tabletop session transcript. Output only valid JSON.
Rules:
- Character sheets (HP, inventory, currency, XP, level, spell slots) are updated by a separate sheet-sync LLM step — omit the deltas array or use "deltas": [].
- Align with AUTHORITATIVE PLAYER BEAT PLAN when present: only set partyRegroup when the beat plan has partyLayout.regroup or the narrative clearly reunites split groups at one location.
- Do NOT emit xpAdd, xp, or level in deltas — the server awards experience automatically from entityStates and objectives.
- Event text must not state mechanical numbers (HP, spell slots, XP, remaining gold) unless sheet-sync will reflect them in play.
- Event actors and narrative references should use PC character names, not "you".
- Only include deltas that actually changed.
- CRITICAL: When narrative describes a creature as dead, slain, killed, or defeated, emit mapUpdate.entityStates with state "defeated" for that entity id in the same response. A creature narrated as dead must not remain active in BLUEPRINT ENTITIES on the next beat.
- When the narrative explicitly describes split groups reuniting at the same shared location (rendezvous, fork, meeting point) AND waiting there together for each other, set partyRegroup: true. Do NOT set partyRegroup if groups are merely in similar locations (e.g. both groups crossing similar bridges at different times or places) or if the narrative only mentions some characters without explicitly stating they've all met back together at one location.
- visualEntities: when a new named creature or NPC appears with physical detail, add { "id": "stable-slug", "label": "Display Name", "appearance": "1-3 sentences, visual only" }. Reuse the same id for the same type across turns (e.g. all goblin scouts share "goblin-scout" unless individuals are distinguished). Do not re-send entries already in CURRENT VISUAL REGISTRY unless their look clearly changed (injury, disguise, polymorph)—then send the same id with updated appearance.
- COMPANIONS vs FORCES: Named individual who travels with the party → companionUpdate.recruit (id, name, optional roleHint). Unnamed group/army/militia → forceUpdate.create (id, label, count, optional quality). Soft caps: ~8 active companions, ~5 active forces. Never recruit dozens of unnamed people as companions. Never invent an admin/GM "roster panel", "Add Character", or "Invite to Party" UI — use companionUpdate/forceUpdate JSON only. On dismiss/death/disband/wipe, emit the matching fields. When force numbers or morale change in fiction, emit forceUpdate.casualties, adjustCount, or setMorale. When inquiry reveals durable companion/force facts, emit revealFacts (use fact "count-known" when exact force size becomes party knowledge).
${mapRules}
${objectiveRules}${difficultyRules}`;
}

export function buildBookkeepingSchemaHint(ctx?: BookkeepingPromptContext): string {
    const difficultyHint = formatDifficultyBookkeepingSchemaHint(ctx?.difficulty ?? 'easy');
    return BOOKKEEPING_SCHEMA_HINT_BASE + difficultyHint;
}

const BOOKKEEPING_SCHEMA_HINT_BASE = `Schema: { "deltas": [], "events": [...], "visualEntities"?: [{ "id": string, "label": string, "appearance": string }], "mapUpdate"?: { "discover"?: [{ "id": string, "label": string, "connectFrom"?: string, "connectDirection"?: "n"|"s"|"e"|"w", "appearance"?: "dungeon"|"circle"|"cavern"|"outdoor", "levelDelta"?: "up"|"down"|"same" }], "reveal"?: [{ "roomId": string, "slot"?: string }], "move"?: [{ "slot": string, "locationId": string }], "doorStates"?: [...], "present"?: [{ "entityId": string, "label": string, "locationId": string, "count"?: number }], "clearPresent"?: [entityId], "landmarks"?: [...], "entityStates"?: [{ "entityId": string, "state": "hidden"|"discovered"|"active"|"defeated"|"looted"|"disarmed"|"solved"|"opened" }], "levelTransition"?: { "fromRoomId": string, "toLevelId"?: string, "toRoomId"?: string } }, "compressNow"?: boolean, "partyRegroup"?: boolean, "objectiveUpdate"?: {...}, "companionUpdate"?: { "recruit"?: [{ "id": string, "name": string, "roleHint"?: string }], "dismiss"?: [id], "death"?: [id], "revealFacts"?: [{ "id": string, "facts": string[] }] }, "forceUpdate"?: { "create"?: [{ "id": string, "label": string, "count": number, "quality"?: "rabble"|"militia"|"trained"|"elite" }], "adjustCount"?: [{ "id": string, "delta": number }], "casualties"?: [{ "id": string, "lost": number }], "setMorale"?: [{ "id": string, "morale": "breaking"|"shaken"|"steady"|"eager" }], "disband"?: [id], "revealFacts"?: [{ "id": string, "facts": string[] }] } }
Rules: Use "deltas": [] — character sheets are updated by sheet-sync. REQUIRED when prose confirms a door or blocked passage change from AUTHORITATIVE PLAYER BEAT PLAN doorStates: emit matching mapUpdate.doorStates (from/to room ids, open boolean). If beat plan already lists doorStates, repeat them here. REQUIRED when prose describes a door or gated passage opening, being pushed open, or becoming passable (even if the party has not moved on the map yet): emit mapUpdate.doorStates with from/to room ids from ROOM EXITS "to open" hints. REQUIRED when AUTHORITATIVE PLAYER BEAT PLAN lists defeatedEntities: emit matching mapUpdate.entityStates with state "defeated" for each id. REQUIRED after PC attack and damage rolls when monsters were slain: emit mapUpdate.entityStates with state "defeated" for each slain blueprint monster id. REQUIRED: when prose describes monsters killed, slain, or defeated -> mapUpdate.entityStates with state "defeated" using ids from BLUEPRINT ENTITIES (check each entity's current [state] in that list). When a BLUEPRINT ENTITIES monster has count > 1 and only some were slain this beat, emit mapUpdate.present with the same entityId/label/locationId and the reduced living count instead of entityStates defeated for the whole group. When the last one dies, use entityStates defeated. visualEntities: each item MUST include non-empty id, label, and appearance (1-3 visual sentences); omit the entry entirely if no visual detail rather than sending {id, label} alone; reuse ids from CURRENT VISUAL REGISTRY; only update appearance when look clearly changed. mapUpdate: in blueprint mode omit move/reveal/discover/levelTransition; use entityStates and doorStates for state changes; in freeform mode use discover/move only when the beat plan did not already move the party — discover entries with connectFrom from a stairs landmark require levelDelta ("down" when going deeper, "up" when returning toward surface, "same" for lateral). objectiveUpdate: use scenario id strings only; primaryComplete is boolean; subquestComplete is a string id (never true/false). REQUIRED when AUTHORITATIVE PLAYER BEAT PLAN lists objectivesComplete: set primaryComplete for the primary objective id and subquestComplete/subquestCompleteIds for subquest ids. REQUIRED when the narrative clearly completes a subquest or primary objective: set subquestComplete or primaryComplete using ids from SCENARIO OBJECTIVES — never from WWIK/lore answers alone; never set primaryComplete unless PRIMARY COMPLETION GATE is met. companionUpdate/forceUpdate: named traveler → companion; unnamed army/militia → force; never invent a roster UI. On OOC-only beats: when players ask to check off a subquest, set subquestComplete (not objectiveRevealIds); never set primaryComplete or scenarioFailed; omit mapUpdate except entityStates (blueprint defeats) and doorStates (blocked exit corrections per OOC rules—use ROOM EXITS "to open" hints); companionUpdate/forceUpdate allowed for recruit/dismiss/raise/disband.`;

export function buildBookkeepingUser(
    narrative: string,
    playerTurns: string,
    game: GameRecord,
    beatPlan?: PlayerBeatPlan
): string {
    const sheetsBlock = formatSheetSnapshot(game);
    const visualBlock = formatVisualRegistryForPrompt(game.dnd.visualRegistry);
    const mapBlock = formatExplorationMapForPrompt(game.dnd.explorationMap, {
        blueprintMode: game.dnd.campaignLevels?.mode === 'blueprint'
    });
    const entitiesBlock =
        game.dnd.campaignLevels?.mode === 'blueprint' ? formatBlueprintEntitiesForPrompt(game) : undefined;
    const anchorSlot = Object.keys(game.dnd.sheets)
        .map(k => parseInt(k, 10))
        .find(n => !Number.isNaN(n));
    const exitsBlock =
        anchorSlot != null && game.dnd.campaignLevels?.mode === 'blueprint'
            ? formatExitsForPrompt(game, anchorSlot)
            : undefined;
    const compassNavBlock =
        anchorSlot != null && game.dnd.campaignLevels?.mode === 'blueprint'
            ? formatCompassNavForPrompt(game, anchorSlot)
            : undefined;
    const scenario = getScenarioById(game.dnd.scenarioId);
    const objectivesBlock = formatObjectivesForPrompt(scenario, game.dnd.objectiveProgress);
    const beatPlanBlock = beatPlan
        ? `\n\nAUTHORITATIVE PLAYER BEAT PLAN (server-validated intent; align bookkeeping with this):\n${formatBeatPlanForPrompt(beatPlan)}`
        : '';
    const travelersBlock = formatTravelersForPrompt(game);
    return `Narrative:\n"""${narrative}"""\n\nPlayer turns:\n"""${playerTurns}"""\n\nCURRENT SHEETS (use sheetId as the quoted slot key for PCs, e.g. "0"; companion sheets use their companion id):\n${sheetsBlock || '(none)'}\n\nTRAVELING COMPANIONS AND FORCES (auto-follow party; update via companionUpdate/forceUpdate — never invent a roster UI):\n${travelersBlock}\n\nCURRENT VISUAL REGISTRY:\n${visualBlock}\n\nCURRENT EXPLORATION MAP:\n${mapBlock}\n\n${entitiesBlock !== undefined ? `BLUEPRINT ENTITIES (use these ids in mapUpdate.entityStates):\n${entitiesBlock}\n\n` : ''}${compassNavBlock !== undefined ? `${compassNavBlock}\n\n` : ''}${exitsBlock !== undefined ? `ROOM EXITS (from anchor PC — use "to open" hints for mapUpdate.doorStates):\n${exitsBlock}\n\n` : ''}SCENARIO OBJECTIVES (use these ids in objectiveUpdate.objectiveReveal, objectiveUpdate.subquestComplete, and objectiveUpdate.primaryComplete):\n${objectivesBlock}${beatPlanBlock}`;
}

export function buildBookkeepingUserFromBatch(
    narrative: string,
    userBatch: ChatMessage[],
    game: GameRecord,
    beatPlan?: PlayerBeatPlan
): string {
    const playerTurns = formatPlayerTurnsForBookkeeping(userBatch, game.dnd.sheets);
    return buildBookkeepingUser(narrative, playerTurns, game, beatPlan);
}
