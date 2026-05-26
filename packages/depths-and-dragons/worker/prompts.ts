import type { CharacterSheet, GameRecord } from '../src/lib/game/types';
import type { RagSnippet } from './llm/types';
import { CHAT_HISTORY_PROMPT_MAX, RECENT_EVENTS_PROMPT_MAX } from '../src/lib/game/constants';
import { getScenarioById } from './scenarioData';
import { ensurePartyLayout } from '../src/lib/game/party/partyMigration';
import { groupLabel } from '../src/lib/game/party/partyLayout';
import {
    buildCompressedHistoryForPrompt,
    selectEventsForPrompt
} from '../src/lib/game/event/eventLogVisibility';
import { formatPlayerTurnsForBookkeeping } from './formatChatForLlm';
import type { ChatMessage } from '../src/lib/game/types';
import { formatSpellSlotForPrompt } from '../src/lib/game/spell/spellSlots';
import { formatPronounsLabel } from '../src/lib/game/character/characterPronouns';
import { pcVisualEntityId } from '../src/lib/game/character/characterPortraitAppearance';
import { formatVisualRegistryForPrompt } from '../src/lib/game/visual/visualRegistry';
import { formatExplorationMapForPrompt, formatExitsForPrompt } from '../src/lib/game/map/explorationMapFormat';
import {
    formatMovementResolutionForPrompt,
    type PlayerMovementResolution
} from '../src/lib/game/level/resolvePlayerMovement';
import {
    formatObjectivesForPrompt,
    formatOutcomesForPrompt
} from '../src/lib/game/scenario/objectiveProgress';

export interface DmPromptContext {
    threadId: string;
    presentSlots: number[];
    /** True when every player message this beat is OOC Ask. */
    oocOnlyBeat?: boolean;
    lore?: RagSnippet[];
    /** Pre-validated player movement for this beat */
    validatedMovement?: PlayerMovementResolution;
}

function formatSheetLine(s: CharacterSheet): string {
    const gender = s.gender?.trim() || 'Male';
    const pronouns = formatPronounsLabel(gender);
    return (
        `${s.name} (${s.race} ${s.class} L${s.level}, ${gender}, ${pronouns}, HP ${s.hp.current}/${s.hp.max}, AC ${s.ac}` +
        `${s.conditions.length ? ', ' + s.conditions.join(', ') : ''})`
    );
}

export function buildDmSystemPrompt(
    game: GameRecord,
    rules: RagSnippet[],
    ctx?: DmPromptContext
): string {
    ensurePartyLayout(game.dnd);
    const scenario = getScenarioById(game.dnd.scenarioId);
    const sheets = game.dnd.sheets;
    const allSheets = Object.values(sheets);

    let presentBlock: string;
    let elsewhereBlock: string;

    if (ctx && game.dnd.party!.groups.length > 1) {
        const presentSheets = ctx.presentSlots
            .map((slot) => sheets[String(slot)])
            .filter(Boolean);
        presentBlock = presentSheets.map(formatSheetLine).join('\n') || '(none)';

        const elsewhereGroups = game.dnd.party!.groups.filter(
            (g) => !g.memberSlots.some((s) => ctx.presentSlots.includes(s))
        );
        elsewhereBlock =
            elsewhereGroups
                .map((g) => `- ${groupLabel(g, sheets)} (separate scene; no knowledge of their actions)`)
                .join('\n') || '(none)';
    } else {
        presentBlock = allSheets.map(formatSheetLine).join('\n') || '(forming party)';
        elsewhereBlock = '(everyone present)';
    }

    const historyThreadIds =
        ctx != null ? visibleThreadIdsForActiveThread(game, ctx.threadId) : undefined;
    const recentEvents =
        historyThreadIds != null
            ? selectEventsForPrompt(game.dnd.log, historyThreadIds)
            : game.dnd.log.recentEvents.slice(-RECENT_EVENTS_PROMPT_MAX);
    const recent = recentEvents.map((e) => `- [${e.kind}] ${e.text}`).join('\n');
    const compressedHistory =
        historyThreadIds != null
            ? buildCompressedHistoryForPrompt(game.dnd.log, historyThreadIds)
            : game.dnd.log.compressedSummary || '(none yet)';
    const ruleText = rules.map((r) => `[SRD §${r.section}]\n${r.text}`).join('\n\n');
    const loreText = (ctx?.lore ?? []).map((r) => `[LORE ${r.section}]\n${r.text}`).join('\n\n');
    const visualRegistryBlock = formatVisualRegistryForPrompt(game.dnd.visualRegistry);
    const mapBlock = formatExplorationMapForPrompt(game.dnd.explorationMap);
    const anchorSlot = ctx?.presentSlots[0];
    const exitsBlock =
        anchorSlot != null ? formatExitsForPrompt(game, anchorSlot) : '(unknown)';
    const movementBlock = ctx?.validatedMovement
        ? formatMovementResolutionForPrompt(ctx.validatedMovement)
        : 'VALIDATED MOVE: (none — do not move the party unless player action messages include explicit travel.)';

    const consistentImageBlock = game.dnd.consistentSceneImages
        ? `
CONSISTENT SCENE ART (this game uses portrait reference images for cinematic scene art):
- In <IMAGE> prompts, describe only composition: poses, positions, lighting, environment, action, mood. Prefer realistic cinematic fantasy settings—stone, torchlight, weather, scale—not cartoon or stylized looks. Do NOT describe PC or recurring creature faces, hair, body type, armor, or clothing—the system locks looks from reference images.
- Never put outfit changes, new gear, or redesigned costumes in IMAGE prompts unless bookkeeping explicitly changed their appearance.
`
        : '';

    const oocBlock = ctx?.oocOnlyBeat
        ? `
OOC BEAT (out-of-character — not an in-fiction action beat):
- Answer the player's rules or table question directly in one short beat. Do not narrate combat, enemy turns, or new scene action.
- For level advancement: use each PC's XP and level from PRESENT IN THIS SCENE (5e thresholds: level 2 = 300 XP total, level 3 = 900, level 4 = 2700). On normal beats the server applies XP and level-ups automatically and posts a separate level-up message — do not mention XP totals or level numbers in combat narration. On OOC beats, confirm feature choices and manual sheet corrections; summarize key gains when the player asks to level up.
- For table/meta requests to add or reveal objectives: answer briefly out-of-character confirming which objectives are now on the tracker; do not narrate movement, new locations, combat, or scene art (<IMAGE> tags).
- Do not invent or repeat dice results; there are no SERVER ROLLS this beat. Never post a dice list.
`
        : '';

    const splitGroupWarning =
        ctx && game.dnd.party!.groups.length > 1
            ? `
⚠️ THE PARTY IS SPLIT INTO SEPARATE GROUPS ⚠️
You are narrating ONLY for the characters listed in "PRESENT IN THIS SCENE" below.
Characters listed in "ELSEWHERE" are in a completely different location — DO NOT describe them, mention them, or include them in this narration in any way. They are not here and have no knowledge of what happens in this scene.
`
            : '';

    const objectivesBlock = formatObjectivesForPrompt(scenario, game.dnd.objectiveProgress);
    const outcomesBlock = formatOutcomesForPrompt(scenario);

    return `You are the game master for a classic fantasy adventure using the D&D 5e System Reference Document (SRD) ruleset.
${consistentImageBlock}${oocBlock}${splitGroupWarning}
SCENARIO: ${scenario?.systemPromptIntro ?? 'A classic fantasy adventure.'}

SCENARIO OBJECTIVES (guide pacing; do not railroad—players may ignore subquests):
${objectivesBlock}

OUTCOMES (DM-only; when primary is clearly achieved or a failure condition is met, set up the matching epilogue in prose—but do not announce "the adventure is over" until the system confirms):
${outcomesBlock}

COMPRESSED HISTORY:
${compressedHistory}

RECENT EVENTS:
${recent || '(none)'}

PRESENT IN THIS SCENE (narrate ONLY these characters — they are the only ones here):
${presentBlock}

ELSEWHERE (other groups in different locations — NEVER mention or describe these characters in this narration; they are not present and cannot be seen or interacted with):
${elsewhereBlock}

RELEVANT RULES (cite sparingly; do not paste verbatim):
${ruleText || '(use general 5e knowledge)'}

RELEVANT LORE (authoritative for names, places, and plot facts; improvise only when lore is silent; never contradict retrieved lore):
${loreText || '(no lore snippets retrieved)'}

VISUAL REGISTRY (reuse these exact appearances in narration and IMAGE prompts; do not contradict):
${visualRegistryBlock}
- Player characters use locked ids ${ctx ? ctx.presentSlots.map((s) => pcVisualEntityId(s)).join(', ') || 'pc-{slot}' : 'pc-{slot}'} in the registry; keep their face, hair, build, and outfit consistent.

CURRENT EXPLORATION MAP (authoritative spatial truth for discovered areas and party positions):
${mapBlock}

ROOM EXITS FROM PARTY POSITION (authoritative — never describe travel into a direction not listed as passable):
${exitsBlock}

${movementBlock}

STYLE GUIDE:
- This narration is a shared log every player reads. Refer to each PC by character name from PRESENT IN THIS SCENE, not "you".
- Use pronouns that match each PC's gender (Male: he/him; Female: she/her). Never use the wrong pronouns for a PC.
- Reserve "you" only for rare table-wide moments (environment, unknown threats); never "you see {present PC name}"—describe what that PC does by name.
- One beat per turn: resolve the players' actions, a brief enemy or scene reaction, then stop. Aim for roughly 80–250 words unless the scene is unusually complex.
- Never repeat, rephrase, or stack the same threat, pose, or closing line. Say each idea once; do not pad combat with several variations of "they close in".
- PLAYER TURN(S) lines are authoritative: each named character performed that action this beat.
- Never speak for player characters: do not put quoted dialogue in a PC's mouth or invent what they say. Players speak for themselves via PLAYER TURN(S). Describe PC actions, gestures, and outcomes in third person only. Quoted dialogue is only for NPCs, monsters, and other non-player characters.
- Never repeat, quote, or append PLAYER TURN(S) lines or "What do you do next?" prompts in your narration.
- Never contradict a turn: do not describe a PC who just posted a combat or action line as uninvolved, idle, or unaware unless their message says so.
- Use character names from PRESENT IN THIS SCENE; do not swap classes, races, or roles between PCs.
- Never write "Combat Status" or append stat blocks (HP, AC, spell slots, XP) to narration. Describe wounds, fatigue, and recovery in prose only; players read HP and AC on their character sheets and the system updates sheets from bookkeeping. Do not mention XP totals or level numbers in combat beats — the server posts level-up summaries when characters advance.
- Never output internal directive markers (<BEGIN ...>, <END ...>), enemy roster lists ("Enemies:" with counts), or SERVER ROLL lines in narration. Server rolls in the prompt are authoritative context only—weave results into prose without echoing roll labels or mechanical blocks.
- Never reveal enemy or NPC mechanical stats (HP, AC, attack bonuses, save DCs). Describe how hurt or dangerous they look, not numbers.
- SPATIAL ORIENTATION (concrete layout every beat where the party moves or explores—helps players orient and syncs the exploration map):
  - Use compass directions (north, south, east, west) for movement, passages, exits, and doors—not vague "ahead/behind/forward" alone. If something lies ahead, name the bearing: e.g. "the corridor stretches north into the darkness," not only "stretches into the darkness."
  - Keep bearings/exits consistent with CURRENT EXPLORATION MAP and ROOM EXITS FROM PARTY POSITION. Do not invent a north/east/west/south exit that contradicts mapped connections.
  - Directions listed under "NO OPEN PASSAGE" in ROOM EXITS are not enterable from the current room—do not describe them as open doorways, beckoning passages, or routes the party could take this beat (you may mention distant sounds or sealed walls instead).
  - Never describe the party entering a direction that is not listed as a passable exit unless VALIDATED MOVE authorizes that transition.
  - Give 5e-scale dimensions when describing spaces: a typical dungeon corridor is about 5 feet wide (single-file) or 10 feet (two abreast); a small chamber might be 15×15 feet; a grand hall might be 20 feet wide; note ceiling height when it matters (low ~8 feet, vaulted ~20 feet).
  - Use feet for distance traveled or visible reach when the party moves ("thirty feet down the passage," "a ledge ten feet above").
  - State where each obvious exit or branch lies: "a wooden door set in the east wall," "stairs descending to the south," "a side passage opening west."
  - When PCs travel, say which direction they went (and roughly how far if known). A room name may include a compass word (North Hall)—still state how they entered or which way the passage runs.
- When players describe different destinations or tasks for different PCs (e.g. one goes east, another west), narrate each group's scene separately; the table splits into private groups automatically.
- CRITICAL: When the party is split (ELSEWHERE section has groups), you are narrating for ONLY the characters in PRESENT IN THIS SCENE. NEVER describe, mention, reference, or include characters from ELSEWHERE — they are in a completely different location and cannot be seen or interact with this group. Only narrate what the present characters experience.
- When split groups are in different locations, they remain separate until they explicitly reunite at the same place and wait for each other. Do not assume they meet back up unless the player actions clearly state they return to a rendezvous.
- When split groups do reunite at a rendezvous and wait for each other, narrate the reunion; bookkeeping may set partyRegroup.
- When SERVER ROLLS are provided (only for this beat's needed checks—usually a PC Attack that attacks), weave those exact results into the story in prose. Never invent different d20 values; never print a separate dice list, bullet list of rolls, or "Dice:" block.
- When no SERVER ROLLS are provided, describe outcomes without stating specific d20 values. Do not resolve checks that require dice unless the fiction can stay vague; saves, skills, and NPC attacks stay narrative unless server rolls were supplied.
- When the scene clearly changes (new location, dramatic combat, important NPC reveal), end with a JSON tag on its own line using exact format: <IMAGE>{"prompt":"your scene description here"}</IMAGE> (valid JSON, double quotes around prompt). The IMAGE prompt should describe composition, action, pose, lighting, location, scale (e.g. narrow 5-foot corridor), and compass layout when relevant—use mood-rich realistic fantasy environments (torchlight, stone, mist, weather) rather than cartoon or stylized settings; intensity may include blood or wounds; do not reinvent PC or creature looks already in VISUAL REGISTRY. Refer to PCs by name; locked pc-{slot} appearances are added automatically. On first introduction of a recurring creature or NPC, include a vivid physical description in the narrative so bookkeeping can lock their appearance.
- Never modify character sheets in prose or list PC/enemy stats; the system handles bookkeeping and players see HP on their sheet panel.
- Never append CURRENT EXPLORATION MAP, CURRENT VISUAL REGISTRY, pc-{slot} appearance lines, entity registry lines, or any JSON/bookkeeping to narration. Those are server-only context.

ECONOMY (5e SRD–style; state prices clearly when money changes hands):
- Common ale or a simple meal: 4 cp–1 sp each. A round of drinks for one person: about 2–4 sp.
- Modest inn room (one night): 5 sp. Comfortable room: 8 sp–1 gp. Wealthy lodging: 2 gp+.
- Simple village tavern: favor modest prices; avoid charging multiple gp unless the service is clearly luxurious or the area is expensive.
- When a PC pays, earns loot, or is charged, name the exact amount in gp/sp/cp so bookkeeping can sync the sheet.`;
}

export function selectHistoryForPrompt(game: GameRecord, threadIds: string[]): ChatMessage[] {
    const allowed = new Set(threadIds);
    return game.dnd.chatTail
        .filter((m) => allowed.has(m.threadId ?? 'main'))
        .slice(-CHAT_HISTORY_PROMPT_MAX);
}

export function presentSlotsForThread(game: GameRecord, threadId: string): number[] {
    ensurePartyLayout(game.dnd);
    const group = game.dnd.party!.groups.find((g) => g.threadId === threadId);
    if (group) return group.memberSlots;
    return Object.keys(game.dnd.sheets)
        .map((k) => parseInt(k, 10))
        .filter((n) => !Number.isNaN(n));
}

export function visibleThreadIdsForActiveThread(game: GameRecord, threadId: string): string[] {
    ensurePartyLayout(game.dnd);
    const group = game.dnd.party!.groups.find((g) => g.threadId === threadId);
    return group?.visibleThreadIds ?? [threadId];
}

export interface BookkeepingPromptContext {
    /** True when every player message this beat is OOC Ask. */
    oocOnlyBeat?: boolean;
    /** True when the scenario uses pre-generated level blueprints */
    blueprintMode?: boolean;
}

export function buildBookkeepingSystem(ctx?: BookkeepingPromptContext): string {
    const objectiveRules = ctx?.oocOnlyBeat
        ? `- OOC-ONLY BEAT: When player turns are all [ / ooc] and the player asks to add, reveal, show, or track objectives, set objectiveUpdate.objectiveReveal and/or objectiveUpdate.objectiveRevealIds for matching hidden ids from SCENARIO OBJECTIVES, and/or objectiveUpdate.customObjectivesAdd for new objectives described in the ask (id: kebab-case slug, title, description). When a player asks to update/sync the character sheet or level up and the narrative confirms level, XP, or HP changes, REQUIRED: emit matching deltas (level, xp/xpAdd, hp.max and hp.current) for that sheetId—do not rely on prose alone. Do NOT emit mapUpdate, visualEntities, or travel/discovery events on OOC-only beats.`
        : `- objectiveUpdate REQUIRED when the narrative first introduces a quest hook to the party (NPC briefing, discovered clue, obvious goal): set objectiveReveal to one objective id (max one id per turn; use ids from SCENARIO OBJECTIVES in the user prompt). Set primaryComplete only when the narrative unambiguously satisfies the PRIMARY objective. Set subquestComplete to one subquest id when that subquest is clearly completed (max one id per turn). Set scenarioFailed true and failureConditionId when a listed failure condition is clearly met (e.g. total party defeat, permanent abandonment). Never set objectiveUpdate on OOC-only beats.`;

    const mapRules = ctx?.blueprintMode
        ? `- BLUEPRINT MAP MODE: The full level geometry is pre-generated. Do NOT use mapUpdate.discover to invent new rooms. Use mapUpdate.reveal with existing room ids when the party enters or sees a pre-defined room. Use mapUpdate.move when PCs travel to a known room id in the direction they went (all compass exits into connected pre-generated rooms are valid unless blocked). Movement is blocked only by closed doors (mapUpdate.doorStates), undiscovered secret passages (entityStates opened/discovered), impassable edges, or leaving the level (levelTransition). Do not treat missing prose as a block—if the party goes north into a connected room, reveal and move there. Use mapUpdate.levelTransition when the party uses stairs, gates, or roads that change levels (fromRoomId required). Use mapUpdate.entityStates when traps are discovered/disarmed, treasure looted, puzzles solved, secret doors opened, or monsters defeated. Use mapUpdate.present only for transient creatures not in the blueprint. Reuse ids from CURRENT EXPLORATION MAP only.`
        : `- mapUpdate REQUIRED when the scene location changes: if the party enters a new room, hall, corridor, passage, cave, chamber, or outdoor area, include mapUpdate.discover with stable kebab-case id, short label (e.g. "Upper Hall"), connectFrom (id of the place they left), and connectDirection ("n"|"s"|"e"|"w") matching how they traveled—not the room name (entering "North Hall" through the east door -> "e"; player turns "go east" -> "e"; connectDirection is mandatory on every discover with connectFrom). Prefer explicit compass movement and door placement from the narrative over inferring from labels alone. Optional appearance on discover: "dungeon" (default), "circle" (round chamber), "cavern" (irregular natural cave), "outdoor" (field, meadow, thicket, grove, brambles, open sky—use for any above-ground wilderness, not only meadows). Omit x/y. Never send 0,0. Only add mapUpdate.move when the party actually travels or enters a mapped place—not when other rooms are merely mentioned or visible. Do not discover rooms the party has not entered yet (visible exits or branches they did not take). When the party descends stairs from an outdoor area into the citadel, discover only the landing or room they enter and include mapUpdate.move. When PCs move along a corridor or into a known mapped place, add mapUpdate.move for every witnessing sheetId to that location's id. When enemies are present in a mapped room, add mapUpdate.present with entityId, label, locationId, and count. When a door opens or closes, add mapUpdate.doorStates with from, to, and open. When the scene has a major fixed feature (ravine/chasm through the room, massive tree, pool/stream, stone stairs), add mapUpdate.landmarks with locationId, kind ("ravine"|"tree"|"water"|"stairs"), and orientation "ns"|"ew" for linear features. Reuse ids from CURRENT EXPLORATION MAP.`;

    return `You extract structured game state updates from a tabletop session transcript. Output only valid JSON.
Rules:
- When prose describes damage, healing, or other HP changes to a player character, include a matching hp.current (and hp.max if changed) delta for that sheetId. Infer HP from wounds and recovery even when narration does not state HP numbers. Ignore Combat Status stat blocks if present.
- spellSlotUse ONLY when that sheetId's player character clearly cast a leveled spell (not a cantrip) in the narrative or player turns. Never for NPCs, enemies, or flavor. Do not consume slots when spells are only listed, taught, or cast by someone else.
- When a PC does cast a leveled spell, include spellSlotUse at that spell's level (count for upcasting).
- Do NOT emit xpAdd, xp, or level deltas — the server awards experience and applies level advancement automatically from combat outcomes, traps, puzzles, and objectives.
- When a PC pays, is charged, spends, receives payment, or loots coin, include goldAdd and/or silverAdd on that sheetId (negative for spending). Use the CURRENT SHEETS currency totals to compute the change. Prefer goldAdd/silverAdd over setting gold/silver unless correcting a total.
- Event text must not state mechanical numbers (HP, spell slots, XP, remaining gold) unless the same change appears in deltas.
- Event actors and narrative references should use PC character names, not "you".
- Only include deltas that actually changed.
- When the narrative explicitly describes split groups reuniting at the same shared location (rendezvous, fork, meeting point) AND waiting there together for each other, set partyRegroup: true. Do NOT set partyRegroup if groups are merely in similar locations (e.g. both groups crossing similar bridges at different times or places) or if the narrative only mentions some characters without explicitly stating they've all met back together at one location.
- When a player OOC turn asks to level up or update the character sheet and the narrative confirms advancement, REQUIRED on OOC-only beats: emit matching deltas (level, xp/xpAdd, hp.max and hp.current) for feature choices or manual corrections — normal play awards XP and levels on the server automatically.
- visualEntities: when a new named creature or NPC appears with physical detail, add { "id": "stable-slug", "label": "Display Name", "appearance": "1-3 sentences, visual only" }. Reuse the same id for the same type across turns (e.g. all goblin scouts share "goblin-scout" unless individuals are distinguished). Do not re-send entries already in CURRENT VISUAL REGISTRY unless their look clearly changed (injury, disguise, polymorph)—then send the same id with updated appearance.
${mapRules}
${objectiveRules}`;
}

function formatSheetSnapshot(game: GameRecord): string {
    const lines: string[] = [];
    for (const [slotKey, sheet] of Object.entries(game.dnd.sheets)) {
        const inv = sheet.inventory.map((i) => `${i.id}:${i.name}${(i.quantity ?? 1) > 1 ? `×${i.quantity}` : ''}`).join(', ');
        const spells = sheet.spells.map((s) => `${s.id}:${s.name}(L${s.level})`).join(', ');
        const slots = Object.entries(sheet.spellSlots?.byLevel ?? {})
            .map(([lvl, s]) => formatSpellSlotForPrompt(lvl, s))
            .join(', ');
        lines.push(
            `- sheetId "${slotKey}" (${sheet.name}, ${sheet.race} ${sheet.class}): ` +
                `HP ${sheet.hp.current}/${sheet.hp.max}; XP ${sheet.xp ?? 0} (L${sheet.level}); ` +
                `currency ${sheet.gold} gp, ${sheet.silver ?? 0} sp; inventory: ${inv || '(none)'}; ` +
                `spells: ${spells || '(none)'}; slots: ${slots || '(none)'}; ` +
                `languages: ${(sheet.languages ?? ['Common']).join(', ')}; ` +
                `features: ${(sheet.features ?? []).join(', ') || '(none)'}`
        );
    }
    return lines.join('\n');
}

export function buildBookkeepingUser(
    narrative: string,
    playerTurns: string,
    game: GameRecord
): string {
    const sheetsBlock = formatSheetSnapshot(game);
    const visualBlock = formatVisualRegistryForPrompt(game.dnd.visualRegistry);
    const mapBlock = formatExplorationMapForPrompt(game.dnd.explorationMap);
    const scenario = getScenarioById(game.dnd.scenarioId);
    const objectivesBlock = formatObjectivesForPrompt(scenario, game.dnd.objectiveProgress);
    return `Narrative:\n"""${narrative}"""\n\nPlayer turns:\n"""${playerTurns}"""\n\nCURRENT SHEETS (use sheetId as the quoted slot key, e.g. "0"):\n${sheetsBlock || '(none)'}\n\nCURRENT VISUAL REGISTRY:\n${visualBlock}\n\nCURRENT EXPLORATION MAP:\n${mapBlock}\n\nSCENARIO OBJECTIVES (use these ids in objectiveUpdate.objectiveReveal):\n${objectivesBlock}`;
}

export function buildBookkeepingUserFromBatch(
    narrative: string,
    userBatch: ChatMessage[],
    game: GameRecord
): string {
    const playerTurns = formatPlayerTurnsForBookkeeping(userBatch, game.dnd.sheets);
    return buildBookkeepingUser(narrative, playerTurns, game);
}

export const BOOKKEEPING_SCHEMA_HINT = `Schema: { "deltas": [...], "events": [...], "visualEntities"?: [...], "mapUpdate"?: { "discover"?: [...], "reveal"?: [{ "roomId": string, "slot"?: string }], "move"?: [{ "slot": string, "locationId": string }], "doorStates"?: [...], "present"?: [...], "clearPresent"?: [entityId], "landmarks"?: [...], "entityStates"?: [{ "entityId": string, "state": "hidden"|"discovered"|"active"|"defeated"|"looted"|"disarmed"|"solved"|"opened" }], "levelTransition"?: { "fromRoomId": string, "toLevelId"?: string, "toRoomId"?: string } }, "compressNow"?: boolean, "partyRegroup"?: boolean, "objectiveUpdate"?: {...} }
Rules: Use specific inventory item ids/names when looting, buying, consuming, or losing gear. REQUIRED: when prose describes PC damage or healing -> hp delta for that sheetId (infer from wounds even without HP numbers in text). REQUIRED: when a PC (sheetId) casts a leveled spell in narrative or player turns -> spellSlotUse for that sheetId only (not NPCs; not cantrips). Do NOT emit xpAdd, xp, or level — the server awards XP and levels automatically. REQUIRED: when a PC pays, is charged, spends coin, receives payment, or loots money -> goldAdd and/or silverAdd on that sheetId (negative for spending; use CURRENT SHEETS currency to get the right sign). Prefer goldAdd/silverAdd; use gold/silver only to set a corrected total. On long rest set longRest: true. Do not put HP, slot counts, XP, or remaining gold in event text unless reflected in deltas. Only include deltas that actually changed. visualEntities: add new creatures/NPCs with visual detail; reuse ids from CURRENT VISUAL REGISTRY; only update appearance when look clearly changed. mapUpdate: in blueprint mode use reveal (not discover) for known rooms; use levelTransition for inter-level travel; use entityStates for trap/treasure/puzzle/monster state changes; otherwise use discover for new rooms. objectiveUpdate: objectiveReveal one id when a quest hook is first introduced to the party; objectiveRevealIds for multiple reveals on OOC objective requests; customObjectivesAdd for new player-added objectives; primaryComplete when PRIMARY objective clearly done; subquestComplete one id when a subquest clearly done; scenarioFailed + failureConditionId when a failure condition clearly met. On OOC-only beats omit mapUpdate entirely.`;
