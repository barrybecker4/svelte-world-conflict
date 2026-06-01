import type { CharacterSheet, GameRecord } from '@dnd/game-core/types';
import type { RagSnippet } from './llm/types';
import { CHAT_HISTORY_PROMPT_MAX, RECENT_EVENTS_PROMPT_MAX } from '@dnd/game-core/constants';
import { getScenarioById } from './scenarioData';
import { ensurePartyLayout } from '@dnd/game-core/party/partyMigration';
import { groupLabel } from '@dnd/game-core/party/partyLayout';
import {
    buildCompressedHistoryForPrompt,
    selectEventsForPrompt
} from '@dnd/game-core/event/eventLogVisibility';
import { formatPlayerTurnsForBookkeeping } from './formatChatForLlm';
import { formatBeatPlanForPrompt, type PlayerBeatPlan } from '@dnd/game-core/turn/playerBeatPlan';
import { pcAttackRollCount, enemyAttackDamagePairs } from '@dnd/game-core/turn/combatBeatPlanUtils';
import type { ChatMessage } from '@dnd/game-core/types';
import { formatSpellSlotForPrompt } from '@dnd/game-core/spell/spellSlots';
import { formatPronounsLabel } from '@dnd/game-core/character/characterPronouns';
import { pcVisualEntityId } from '@dnd/game-core/character/characterPortraitAppearance';
import { formatVisualRegistryForPrompt } from '@dnd/game-core/visual/visualRegistry';
import {
    formatExplorationMapForPrompt,
    formatExitsForPrompt,
    formatBlueprintEntitiesForPrompt,
    formatMapCreatureTokensAtRoom,
    formatMapCreatureTokensForPrompt
} from '@dnd/game-core/map/explorationMapFormat';
import {
    formatMovementResolutionForPrompt,
    type PlayerMovementResolution
} from '@dnd/game-core/level/resolvePlayerMovement';
import {
    formatObjectivesForPrompt,
    formatOutcomesForPrompt
} from '@dnd/game-core/scenario/objectiveProgress';
import { resolveDifficulty } from '@dnd/game-core/difficulty';
import {
    formatDifficultyBookkeepingBlock,
    formatDifficultyBookkeepingSchemaHint,
    formatDifficultyNarrativeBlock
} from './difficultyPrompts';

export interface DmPromptContext {
    threadId: string;
    presentSlots: number[];
    /** True when every player message this beat is OOC Ask. */
    oocOnlyBeat?: boolean;
    lore?: RagSnippet[];
    /** Pre-validated player movement for this beat */
    validatedMovement?: PlayerMovementResolution;
    /** Client map button sent movementIntent but beat plan/resolution did not move. */
    movementClientIntentIgnored?: boolean;
    /** Server-validated beat plan (doorStates, movement, rolls) for this beat. */
    beatPlan?: PlayerBeatPlan;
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
    const blueprintMode = game.dnd.campaignLevels?.mode === 'blueprint';
    const map = game.dnd.explorationMap;
    const mapBlock = formatExplorationMapForPrompt(map, { blueprintMode });
    const anchorSlot = ctx?.presentSlots[0];
    const partyRoomId =
        anchorSlot != null ? map?.positions[String(anchorSlot)]?.trim() : undefined;
    const mapCreatureTokensBlock = formatMapCreatureTokensForPrompt(map);
    const partyRoomCreatureTokensBlock = formatMapCreatureTokensAtRoom(map, partyRoomId);
    const blueprintEntitiesBlock = blueprintMode
        ? formatBlueprintEntitiesForPrompt(game)
        : undefined;
    const exitsBlock =
        anchorSlot != null ? formatExitsForPrompt(game, anchorSlot) : '(unknown)';
    const movementBlock = ctx?.validatedMovement
        ? formatMovementResolutionForPrompt(ctx.validatedMovement, {
              clientIntentIgnored: ctx.movementClientIntentIgnored
          })
        : ctx?.movementClientIntentIgnored
          ? 'VALIDATED MOVE: blocked — client map movement was not applied; party did not move. Narrate that they remain where they are unless bookkeeping later confirms a move.'
          : 'VALIDATED MOVE: (none this beat — do not move the party on the map unless a future beat includes explicit structured travel in the beat plan.)';

    const consistentImageBlock = game.dnd.consistentSceneImages
        ? `
CONSISTENT SCENE ART (this game uses portrait reference images for cinematic scene art):
- In <IMAGE> prompts, describe only composition: poses, positions, lighting, environment, action, mood. Prefer realistic cinematic fantasy settings—stone, torchlight, weather, scale—not cartoon or stylized looks. Do NOT describe PC or recurring creature faces, hair, body type, armor, or clothing—the system locks looks from reference images.
- Never put outfit changes, new gear, or redesigned costumes in IMAGE prompts unless bookkeeping explicitly changed their appearance.
`
        : '';

    const soloSceneImageBlock =
        ctx && ctx.presentSlots.length === 1
            ? `
SOLO PLAY SCENE ART:
- Only one PC is in this scene. <IMAGE> prompts and composition must show that single character only—never add other adventurers, companions, or duplicate figures.
`
            : '';

    const oocBlock = ctx?.oocOnlyBeat
        ? `
OOC BEAT (out-of-character — not an in-fiction action beat):
- Answer the player's rules or table question directly in one short beat. Do not narrate combat, enemy turns, or new scene action.
- Character sheets are updated by server bookkeeping only — never claim sheets were updated, never state specific XP totals, and never say "your sheet now shows N XP". Direct players to the character sheet panel on the right; cite only XP/level values from PRESENT IN THIS SCENE if you must reference them.
- For level advancement: use each PC's XP and level from PRESENT IN THIS SCENE (5e thresholds: level 2 = 300 XP total, level 3 = 900, level 4 = 2700). On normal beats the server applies XP and level-ups automatically and posts a separate level-up message — do not mention XP totals or level numbers in combat narration. On OOC beats about missing XP, acknowledge the issue briefly and say bookkeeping will sync sheets — do not invent corrected totals in prose.
- For table/meta requests to add or reveal objectives: answer briefly out-of-character confirming which objectives are now on the tracker; do not narrate movement, new locations, combat, or scene art (<IMAGE> tags).
- When players ask what creatures or icons on the exploration map represent, answer using MAP CREATURE TOKENS AT PARTY ROOM and MAP CREATURE TOKENS (full level)—never deny tokens the server lists there. Describe them out-of-character as map/UI truth, not as hidden GM knowledge.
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
    const difficultyBlock = formatDifficultyNarrativeBlock(resolveDifficulty(game.dnd));

    const combatMandateBlock =
        ctx?.beatPlan &&
        !ctx.oocOnlyBeat &&
        enemyAttackDamagePairs(ctx.beatPlan) > 0 &&
        pcAttackRollCount(ctx.beatPlan) === 0
            ? `
COMBAT MANDATE (server-enforced this beat):
- Hostile monsters attack the party. SERVER ROLLS in the user message are authoritative — narrate every enemy hit and every point of PC damage exactly as rolled.
- The PC chose a non-offensive action this beat. Do NOT narrate the PC attacking, counter-attacking, springing up to fight, or defeating any monster.
- Do NOT invent dice, initiative, "Rolling for damage", or stat blocks in prose.
- End the beat after narrating enemy actions and their results — the PC does not turn the fight around unless a future player turn requests an attack.
`
            : ctx?.beatPlan &&
                !ctx.oocOnlyBeat &&
                pcAttackRollCount(ctx.beatPlan) === 0
              ? `
COMBAT MANDATE:
- Do NOT narrate PC attacks or monster defeats unless AUTHORITATIVE PLAYER BEAT PLAN lists PC attack rolls or defeatedEntities.
- Do NOT invent dice rolls in prose — use SERVER ROLLS only when provided.
`
              : '';

    return `You are the game master for a classic fantasy adventure using the D&D 5e System Reference Document (SRD) ruleset.
${consistentImageBlock}${soloSceneImageBlock}${oocBlock}${splitGroupWarning}
SCENARIO: ${scenario?.systemPromptIntro ?? 'A classic fantasy adventure.'}
${difficultyBlock}${combatMandateBlock}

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

CURRENT EXPLORATION MAP (fixed level layout—discovered areas and party positions; do not invent rooms or exits):
${mapBlock}

MAP CREATURE TOKENS AT PARTY ROOM (icons players see here — authoritative when answering map/OOC questions):
${partyRoomCreatureTokensBlock}

MAP CREATURE TOKENS (all rooms on this level with creature icons):
${mapCreatureTokensBlock}
${blueprintEntitiesBlock !== undefined ? `\nBLUEPRINT ENTITIES (logical ids and states for bookkeeping; map tokens above are what players see):\n${blueprintEntitiesBlock}\n` : ''}
ROOM EXITS FROM PARTY POSITION (authoritative — never describe travel into a direction not listed as passable):
${exitsBlock}

${movementBlock}
${ctx?.beatPlan && !ctx.oocOnlyBeat ? `\nAUTHORITATIVE PLAYER BEAT PLAN (server-validated — narration must match; doors listed here open/close on the map when applied):\n${formatBeatPlanForPrompt(ctx.beatPlan)}\n` : ''}
STYLE GUIDE:
- This narration is a shared log every player reads. Refer to each PC by character name from PRESENT IN THIS SCENE, not "you".
- Use pronouns that match each PC's gender (Male: he/him; Female: she/her). Never use the wrong pronouns for a PC.
- Reserve "you" only for rare table-wide moments (environment, unknown threats); never "you see {present PC name}"—describe what that PC does by name.
- One beat per turn: resolve the players' actions, a brief enemy or scene reaction, then stop. Aim for roughly 80–250 words unless the scene is unusually complex.
- Never repeat, rephrase, or stack the same threat, pose, or closing line. Say each idea once; do not pad combat with several variations of "they close in".
- PLAYER TURN(S) lines are authoritative: each named character performed that action this beat.
- PLAYER CONSTRAINTS: When a PLAYER TURN states a voluntary handicap (hands behind back, bound, blindfolded, no weapons, unarmed only, etc.), narrate the entire beat within that limit — do not have that PC draw weapons, use their hands, or abandon the handicap unless their message explicitly changes it.
- Never speak for player characters: do not put quoted dialogue in a PC's mouth or invent what they say. Players speak for themselves via PLAYER TURN(S). Describe PC actions, gestures, and outcomes in third person only. Quoted dialogue is only for NPCs, monsters, and other non-player characters.
- Never repeat, quote, or append PLAYER TURN(S) lines or "What do you do next?" prompts in your narration.
- Never end with suggested courses of action, option lists, example player turns, or formatted [Name / action] or [Name / speech] lines—the players decide what to do next without prompts from you.
- Never contradict a turn: do not describe a PC who just posted a combat or action line as uninvolved, idle, or unaware unless their message says so.
- Use character names from PRESENT IN THIS SCENE; do not swap classes, races, or roles between PCs.
- Never write "Combat Status" or append stat blocks (HP, AC, spell slots, XP) to narration. Describe wounds, fatigue, and recovery in prose only; players read HP and AC on their character sheets and the system updates sheets from bookkeeping. Do not mention XP totals or level numbers in combat beats — the server posts level-up summaries when characters advance.
- Never output internal directive markers (<BEGIN ...>, <END ...>), enemy roster lists ("Enemies:" with counts), or SERVER ROLL lines in narration. Server rolls in the prompt are authoritative context only—weave results into prose without echoing roll labels or mechanical blocks.
- Never reveal enemy or NPC mechanical stats (HP, AC, attack bonuses, save DCs). Describe how hurt or dangerous they look, not numbers.
- SPATIAL ORIENTATION (concrete layout every beat where the party moves or explores—helps players orient and syncs the exploration map):
  - Use compass directions (north, south, east, west) for movement, passages, exits, and doors—not vague "ahead/behind/forward" alone. If something lies ahead, name the bearing: e.g. "the corridor stretches north into the darkness," not only "stretches into the darkness."
  - Keep bearings/exits consistent with CURRENT EXPLORATION MAP and ROOM EXITS FROM PARTY POSITION. Do not invent a north/east/west/south exit that contradicts mapped connections.
  - Directions listed under "NO OPEN PASSAGE" or "Blocked exits" in ROOM EXITS are not enterable from the current room—do not describe them as open doorways, beckoning passages, or routes the party could take this beat (you may mention distant sounds, sealed walls, or closed doors instead). Never claim an exit is [open] unless ROOM EXITS lists it under passable exits.
  - When AUTHORITATIVE PLAYER BEAT PLAN includes doorStates with "open": true, narrate that passage as opened/unlocked; the map compass updates from that JSON. Do not describe walking through a direction that remains [blocked] in ROOM EXITS unless the beat plan doorStates opened it. When doorStates open a passage but VALIDATED MOVE is none, narrate the door unlocking while the party remains in the current room—they have not moved on the map yet.
  - Never describe the party entering a direction that is not listed as a passable exit unless VALIDATED MOVE authorizes that transition. Player-spoken compass words (e.g. "north") may differ from ROOM EXITS bearings—follow ROOM EXITS and VALIDATED MOVE, not colloquial direction names alone.
  - When MAP CREATURE TOKENS lists creatures in the party's room, they are present in fiction (unless bookkeeping later marks them defeated). Do not claim the room is empty of enemies while tokens list monsters there. On OOC map questions, cite MAP CREATURE TOKENS—do not contradict the player map.
  - Name creatures using MAP CREATURE TOKENS AT PARTY ROOM (e.g. "two wolves"), not vague "beasts" or types from the room label alone. A location named "Orc War Camp" does not mean orcs are present—only listed tokens/entities count.
  - <IMAGE> prompts must match MAP CREATURE TOKENS AT PARTY ROOM for monster types and counts. If the room lists Wolves, depict wolves—not orcs, goblins, or other types because of the place name.
  - Give 5e-scale dimensions when describing spaces: a typical dungeon corridor is about 5 feet wide (single-file) or 10 feet (two abreast); a small chamber might be 15×15 feet; a grand hall might be 20 feet wide; note ceiling height when it matters (low ~8 feet, vaulted ~20 feet).
  - Use feet for distance traveled or visible reach when the party moves ("thirty feet down the passage," "a ledge ten feet above").
  - State where each obvious exit or branch lies: "a wooden door set in the east wall," "stairs descending to the south," "a side passage opening west."
  - When PCs travel, say which direction they went (and roughly how far if known). A room name may include a compass word (North Hall)—still state how they entered or which way the passage runs.
- When players describe different destinations or tasks for different PCs (e.g. one goes east, another west), narrate each group's scene separately; the table splits into private groups automatically.
- CRITICAL: When the party is split (ELSEWHERE section has groups), you are narrating for ONLY the characters in PRESENT IN THIS SCENE. NEVER describe, mention, reference, or include characters from ELSEWHERE — they are in a completely different location and cannot be seen or interact with this group. Only narrate what the present characters experience.
- When split groups are in different locations, they remain separate until they explicitly reunite at the same place and wait for each other. Do not assume they meet back up unless the player actions clearly state they return to a rendezvous.
- When split groups do reunite at a rendezvous and wait for each other, narrate the reunion; bookkeeping may set partyRegroup.
- When SERVER ROLLS are provided, weave those exact results into the story in prose — including enemy attacks and PC damage. Never invent different d20 values; never print a separate dice list, bullet list of rolls, or "Dice:" block. Never narrate initiative order, attack rolls, or damage totals that contradict SERVER ROLLS.
- When no SERVER ROLLS are provided, describe outcomes without stating specific d20 values. Do not resolve checks that require dice unless the fiction can stay vague; saves, skills, and NPC attacks stay narrative unless server rolls were supplied. Never invent initiative rolls, attack rolls, or hit/miss outcomes in prose — the server supplies rolls when mechanics apply.
  - SCENE CONSISTENCY (narration, <IMAGE> prompt, and generated scene art must agree with CURRENT EXPLORATION MAP and ROOM EXITS FROM PARTY POSITION): match the current room's indoor/outdoor setting and depth. Do not describe open sky, moon, sun, stars, weather, or surface landmarks when the party is in a mapped indoor or underground room. Outdoor and surface scenes may include sky and natural light.
  - When the scene clearly changes (new location, dramatic combat, important NPC reveal), end with a JSON tag on its own line using exact format: <IMAGE>{"prompt":"your scene description here"}</IMAGE> (valid JSON, double quotes around prompt). The IMAGE prompt must use a setting class consistent with the map (e.g. enclosed dungeon corridor, open ravine clearing)—composition, action, pose, lighting, scale (e.g. narrow 5-foot corridor), and compass layout when relevant. Use mood-rich realistic fantasy environments (torchlight, stone, mist, weather outdoors) rather than cartoon or stylized settings; intensity may include blood or wounds; do not reinvent PC or creature looks already in VISUAL REGISTRY. Refer to PCs by name; locked pc-{slot} appearances are added automatically. In IMAGE prompts, name only creatures from MAP CREATURE TOKENS AT PARTY ROOM (type and count)—never add orcs or other types because the room label sounds like them. On first introduction of a recurring creature or NPC, include a vivid physical description in the narrative so bookkeeping can lock their appearance.
- Never modify character sheets in prose or list PC/enemy stats; the system handles bookkeeping and players see HP on their sheet panel.
- Never append CURRENT EXPLORATION MAP, ROOM EXITS FROM PARTY POSITION, Current Room exit lists, compass exit lines (e.g. "north -> room-id (Label) [open]"), CURRENT VISUAL REGISTRY, pc-{slot} appearance lines, pc-{slot} JSON stat blocks, entity registry lines, bare {"prompt":...} JSON, or any bookkeeping to narration. Those are server-only context.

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
    difficulty?: import('@dnd/game-core/difficulty').GameDifficulty;
}

export function buildBookkeepingSystem(ctx?: BookkeepingPromptContext): string {
    const difficulty = ctx?.difficulty ?? 'easy';
    const difficultyRules = formatDifficultyBookkeepingBlock(difficulty);
    const objectiveRules = ctx?.oocOnlyBeat
        ? `- OOC-ONLY BEAT: Read player turns and narrative in the user prompt; emit all sheet corrections in JSON—never rely on prose alone. When the player asks to reveal or track objectives, set objectiveUpdate.objectiveRevealIds using ids from SCENARIO OBJECTIVES. When the player asks about missing XP or a prior defeat and the narrative agrees, either emit mapUpdate.entityStates with state "defeated" for matching BLUEPRINT ENTITIES ids or emit xpAdd on each witnessing sheetId (you choose SRD-appropriate XP when no blueprint id matches). When the player asks to update HP, level, inventory, gold, silver, or other sheet fields and the narrative or prior prose confirms, emit matching deltas (inventoryAdd, goldAdd, silverAdd, hp, level, xp/xpAdd). When the player says loot is not on the sheet yet but fiction already granted it, REQUIRED: emit inventoryAdd and/or goldAdd/silverAdd now using CURRENT SHEETS and the described items or amounts. When the player asks about a blocked exit or door and the narrative confirms it is open, emit mapUpdate.doorStates using ROOM EXITS "to open" hints. Do NOT emit visualEntities or travel/discovery mapUpdate on OOC-only beats.`
        : `- objectiveUpdate REQUIRED when the narrative first introduces a quest hook to the party (NPC briefing, discovered clue, obvious goal): set objectiveReveal to one objective id (max one id per turn; use ids from SCENARIO OBJECTIVES in the user prompt). Set primaryComplete only when the narrative unambiguously satisfies the PRIMARY objective. Set subquestComplete to one subquest id when that subquest is clearly completed (max one id per turn). Set scenarioFailed true and failureConditionId when a listed failure condition is clearly met (e.g. total party defeat, permanent abandonment). Never set objectiveUpdate on OOC-only beats.`;

    const mapRules = ctx?.blueprintMode
        ? `- BLUEPRINT MAP MODE: Party position was already applied from AUTHORITATIVE PLAYER BEAT PLAN—do NOT emit mapUpdate.move, mapUpdate.reveal, mapUpdate.discover, or mapUpdate.levelTransition. Use mapUpdate.doorStates when doors open or close. REQUIRED when prose describes a door or gated passage opening or closing: emit mapUpdate.doorStates with from/to room ids from ROOM EXITS "to open" hints or from AUTHORITATIVE PLAYER BEAT PLAN doorStates. REQUIRED when prose describes monsters killed, slain, or defeated: emit mapUpdate.entityStates with state "defeated" using entity ids from BLUEPRINT ENTITIES. Also use entityStates when traps are discovered/disarmed, treasure looted, puzzles solved, or secret doors opened. Use mapUpdate.present only for transient creatures not in the blueprint. Use mapUpdate.landmarks only for new fixed features tied to a known room id. Reuse ids from CURRENT EXPLORATION MAP only.`
        : `- FREEFORM MAP: If the beat plan already moved the party, do not emit mapUpdate.move, mapUpdate.reveal, or mapUpdate.levelTransition unless the narrative places them somewhere the beat plan did not. When the scene enters a new area, include mapUpdate.discover with stable kebab-case id, label, connectFrom, and connectDirection ("n"|"s"|"e"|"w"). Add mapUpdate.move for witnessing sheetIds when they enter a mapped place. Use mapUpdate.doorStates, present, and landmarks when the narrative establishes them. Reuse ids from CURRENT EXPLORATION MAP.`;

    return `You extract structured game state updates from a tabletop session transcript. Output only valid JSON.
Rules:
- Align with AUTHORITATIVE PLAYER BEAT PLAN when present: match spellCasts with spellSlotUse; only set partyRegroup when the beat plan has partyLayout.regroup or the narrative clearly reunites split groups at one location.
- When prose describes damage, healing, or other HP changes to a player character, include a matching hp.current (and hp.max if changed) delta for that sheetId. Infer HP from wounds and recovery even when narration does not state HP numbers. Ignore Combat Status stat blocks if present.
- spellSlotUse ONLY for sheetIds listed in spellCasts on the beat plan, or when narrative and player turns clearly show that same PC cast a leveled spell (not a cantrip) this beat. Never for NPCs, enemies, or flavor.
- When a PC does cast a leveled spell, include spellSlotUse at that spell's level (count for upcasting).
- Do NOT emit xpAdd, xp, or level deltas on normal beats — the server awards experience and applies level advancement automatically from combat outcomes, traps, puzzles, and objectives.
- When a PC pays, is charged, spends, receives payment, or loots coin, include goldAdd and/or silverAdd on that sheetId (negative for spending). Use the CURRENT SHEETS currency totals to compute the change. Prefer goldAdd/silverAdd over setting gold/silver unless correcting a total.
- When prose says the party finds, takes, loots, or adds gear to inventory (including journals, jewels, weapons, or other items), REQUIRED: emit inventoryAdd with stable kebab-case ids and names for each witnessing sheetId that received the items. Do not describe loot only in events—sheet deltas must reflect it.
- Event text must not state mechanical numbers (HP, spell slots, XP, remaining gold) unless the same change appears in deltas.
- Event actors and narrative references should use PC character names, not "you".
- Only include deltas that actually changed.
- When the narrative explicitly describes split groups reuniting at the same shared location (rendezvous, fork, meeting point) AND waiting there together for each other, set partyRegroup: true. Do NOT set partyRegroup if groups are merely in similar locations (e.g. both groups crossing similar bridges at different times or places) or if the narrative only mentions some characters without explicitly stating they've all met back together at one location.
- When a player OOC turn asks to level up or update the character sheet and the narrative confirms advancement, REQUIRED on OOC-only beats: emit matching deltas (level, xp/xpAdd, hp.max and hp.current) for feature choices or manual corrections — normal play awards XP and levels on the server automatically.
- visualEntities: when a new named creature or NPC appears with physical detail, add { "id": "stable-slug", "label": "Display Name", "appearance": "1-3 sentences, visual only" }. Reuse the same id for the same type across turns (e.g. all goblin scouts share "goblin-scout" unless individuals are distinguished). Do not re-send entries already in CURRENT VISUAL REGISTRY unless their look clearly changed (injury, disguise, polymorph)—then send the same id with updated appearance.
${mapRules}
${objectiveRules}${difficultyRules}`;
}

export function buildBookkeepingSchemaHint(ctx?: BookkeepingPromptContext): string {
    const difficultyHint = formatDifficultyBookkeepingSchemaHint(ctx?.difficulty ?? 'easy');
    return BOOKKEEPING_SCHEMA_HINT_BASE + difficultyHint;
}

const BOOKKEEPING_SCHEMA_HINT_BASE = `Schema: { "deltas": [...], "events": [...], "visualEntities"?: [...], "mapUpdate"?: { "discover"?: [...], "reveal"?: [{ "roomId": string, "slot"?: string }], "move"?: [{ "slot": string, "locationId": string }], "doorStates"?: [...], "present"?: [...], "clearPresent"?: [entityId], "landmarks"?: [...], "entityStates"?: [{ "entityId": string, "state": "hidden"|"discovered"|"active"|"defeated"|"looted"|"disarmed"|"solved"|"opened" }], "levelTransition"?: { "fromRoomId": string, "toLevelId"?: string, "toRoomId"?: string } }, "compressNow"?: boolean, "partyRegroup"?: boolean, "objectiveUpdate"?: {...} }
Rules: REQUIRED when prose confirms a door or blocked passage change from AUTHORITATIVE PLAYER BEAT PLAN doorStates: emit matching mapUpdate.doorStates (from/to room ids, open boolean). If beat plan already lists doorStates, repeat them here. REQUIRED when prose describes a door or gated passage opening, being pushed open, or becoming passable (even if the party has not moved on the map yet): emit mapUpdate.doorStates with from/to room ids from ROOM EXITS "to open" hints. Match AUTHORITATIVE PLAYER BEAT PLAN spellCasts with spellSlotUse. REQUIRED when AUTHORITATIVE PLAYER BEAT PLAN lists defeatedEntities: emit matching mapUpdate.entityStates with state "defeated" for each id. REQUIRED after PC attack and damage rolls when monsters were slain: emit mapUpdate.entityStates with state "defeated" for each slain blueprint monster id. REQUIRED when prose describes finding, taking, looting, or adding items to inventory -> inventoryAdd on each witnessing sheetId (stable kebab-case id + name per item). REQUIRED: when prose describes PC damage or healing -> hp delta for that sheetId (infer from wounds even without HP numbers in text). Do NOT emit xpAdd, xp, or level on normal beats — the server awards XP and levels automatically from entityStates and objectives. REQUIRED: when prose describes monsters killed, slain, or defeated -> mapUpdate.entityStates with state "defeated" using ids from BLUEPRINT ENTITIES (check each entity's current [state] in that list). On OOC-only beats when narrative confirms a prior defeat with no blueprint id: emit xpAdd per witnessing sheetId (you choose SRD-appropriate XP). REQUIRED: when a PC pays, is charged, spends coin, receives payment, or loots money -> goldAdd and/or silverAdd on that sheetId (negative for spending; use CURRENT SHEETS currency to get the right sign). Prefer goldAdd/silverAdd; use gold/silver only to set a corrected total. On OOC-only beats when player or narrative confirms missing inventory or coin from a prior scene: emit inventoryAdd and/or goldAdd/silverAdd now. On long rest set longRest: true. Do not put HP, slot counts, XP, or remaining gold in event text unless reflected in deltas. Only include deltas that actually changed. visualEntities: add new creatures/NPCs with visual detail; reuse ids from CURRENT VISUAL REGISTRY; only update appearance when look clearly changed. mapUpdate: in blueprint mode omit move/reveal/discover/levelTransition; use entityStates and doorStates for state changes; in freeform mode use discover/move only when the beat plan did not already move the party. objectiveUpdate: use scenario ids only for objectiveReveal and objectiveRevealIds. On OOC-only beats omit mapUpdate except entityStates (blueprint defeats) and doorStates (blocked exit corrections per OOC rules—use ROOM EXITS "to open" hints).`;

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
    game: GameRecord,
    beatPlan?: PlayerBeatPlan
): string {
    const sheetsBlock = formatSheetSnapshot(game);
    const visualBlock = formatVisualRegistryForPrompt(game.dnd.visualRegistry);
    const mapBlock = formatExplorationMapForPrompt(game.dnd.explorationMap, {
        blueprintMode: game.dnd.campaignLevels?.mode === 'blueprint'
    });
    const entitiesBlock =
        game.dnd.campaignLevels?.mode === 'blueprint'
            ? formatBlueprintEntitiesForPrompt(game)
            : undefined;
    const anchorSlot = Object.keys(game.dnd.sheets)
        .map((k) => parseInt(k, 10))
        .find((n) => !Number.isNaN(n));
    const exitsBlock =
        anchorSlot != null && game.dnd.campaignLevels?.mode === 'blueprint'
            ? formatExitsForPrompt(game, anchorSlot)
            : undefined;
    const scenario = getScenarioById(game.dnd.scenarioId);
    const objectivesBlock = formatObjectivesForPrompt(scenario, game.dnd.objectiveProgress);
    const beatPlanBlock = beatPlan
        ? `\n\nAUTHORITATIVE PLAYER BEAT PLAN (server-validated intent; align bookkeeping with this):\n${formatBeatPlanForPrompt(beatPlan)}`
        : '';
    return `Narrative:\n"""${narrative}"""\n\nPlayer turns:\n"""${playerTurns}"""\n\nCURRENT SHEETS (use sheetId as the quoted slot key, e.g. "0"):\n${sheetsBlock || '(none)'}\n\nCURRENT VISUAL REGISTRY:\n${visualBlock}\n\nCURRENT EXPLORATION MAP:\n${mapBlock}\n\n${entitiesBlock !== undefined ? `BLUEPRINT ENTITIES (use these ids in mapUpdate.entityStates):\n${entitiesBlock}\n\n` : ''}${exitsBlock !== undefined ? `ROOM EXITS (from anchor PC — use "to open" hints for mapUpdate.doorStates):\n${exitsBlock}\n\n` : ''}SCENARIO OBJECTIVES (use these ids in objectiveUpdate.objectiveReveal):\n${objectivesBlock}${beatPlanBlock}`;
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
