import type { CharacterSheet, GameRecord } from '@dnd/game-core/types';
import type { RagSnippet } from './llm';
import { CHAT_HISTORY_PROMPT_MAX } from '@dnd/game-core/chat/constants';
import { RECENT_EVENTS_PROMPT_MAX } from '@dnd/game-core/event/constants';
import { getScenarioById } from './scenarioData';
import { ensurePartyLayout } from '@dnd/game-core/party/partyMigration';
import { groupLabel } from '@dnd/game-core/party/partyLayout';
import {
    buildCompressedHistoryForPrompt,
    selectEventsForPrompt
} from '@dnd/game-core/event/eventLogVisibility';
import { formatPlayerTurnsForBookkeeping } from './formatChatForLlm';
import { formatBeatPlanForPrompt, type PlayerBeatPlan } from '@dnd/game-core/turn/plan/playerBeatPlan';
import { pcAttackRollCount, enemyAttackDamagePairs } from '@dnd/game-core/turn/combat/combatBeatPlanUtils';
import { formatCombatSceneAuthorityForPrompt } from '@dnd/game-core/turn/combat/combatSceneAuthority';
import type { ResolvedRoll } from '@dnd/game-core/dice/resolveRolls';
import type { ChatMessage } from '@dnd/game-core/types';
import { formatSpellSlotForPrompt } from '@dnd/game-core/spell/spellSlots';
import { formatPronounsLabel } from '@dnd/game-core/character/helpers/characterPronouns';
import { pcVisualEntityId } from '@dnd/game-core/character/visuals/characterPortraitAppearance';
import { formatVisualRegistryForPrompt } from '@dnd/game-core/visual/visualRegistry';
import {
    formatExplorationMapForPrompt,
    formatExitsForPrompt,
    formatCompassNavForPrompt,
    formatBlueprintEntitiesForPrompt,
    formatMapCreatureTokensAtRoom,
    formatMapCreatureTokensForPrompt
} from '@dnd/game-core/map/view/explorationMapFormat';
import {
    formatMovementResolutionForPrompt,
    type PlayerMovementResolution
} from '@dnd/game-core/level/resolvePlayerMovement';
import {
    formatObjectivesForPrompt,
    formatObjectivesKnownToPartyForPrompt,
    formatOutcomesForPrompt
} from '@dnd/game-core/scenario/objectiveProgress';
import { resolveDifficulty } from '@dnd/game-core/game/difficulty';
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
    /** True when every OOC message is a WWIK knowledge check. */
    oocKnowledgeBeat?: boolean;
    lore?: RagSnippet[];
    /** Pre-validated player movement for this beat */
    validatedMovement?: PlayerMovementResolution;
    /** Client map button sent movementIntent but beat plan/resolution did not move. */
    movementClientIntentIgnored?: boolean;
    /** Server-validated beat plan (doorStates, movement, rolls) for this beat. */
    beatPlan?: PlayerBeatPlan;
    /** Resolved dice for this beat (movement phase, before narrative). */
    resolvedRolls?: ResolvedRoll[];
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
    const compassNavBlock =
        anchorSlot != null ? formatCompassNavForPrompt(game, anchorSlot) : '(unknown)';
    const partyRoomLabel =
        partyRoomId && map?.locations[partyRoomId]?.label
            ? map.locations[partyRoomId].label
            : undefined;
    const movementBlock = ctx?.validatedMovement
        ? formatMovementResolutionForPrompt(ctx.validatedMovement, {
              clientIntentIgnored: ctx.movementClientIntentIgnored,
              partyRoomId,
              partyRoomLabel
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

    const oocBlock =
        ctx?.oocKnowledgeBeat
            ? `
WWIK BEAT ("What would I know?" — out-of-character knowledge check):
- Answer what the requesting PC would recall from training and experience. Use OOC table-talk tone (not in-fiction scene narration).
- SERVER ROLLS in the user message are authoritative. State the skill check result clearly (pass when total >= DC, fail otherwise) and include the roll line.
- On success: draw answers from RELEVANT LORE and OBJECTIVES ON PARTY TRACKER when relevant. You may connect dots the PC would reasonably infer from known objectives and lore.
- On failure: vague impressions, wrong half-memories, or "you draw a blank" — never reveal hidden lore, undiscovered objectives, or GM-only secrets.
- Never narrate movement, combat, enemy turns, new locations, or scene art (<IMAGE> tags).
- One short beat only — answer the knowledge question and stop.
`
            : ctx?.oocOnlyBeat
              ? `
OOC BEAT (out-of-character — not an in-fiction action beat):
- Answer the player's rules or table question directly in one short beat. Do not narrate combat, enemy turns, or new scene action.
- Character sheets are updated by server bookkeeping only — never claim HP or XP on the sheet already match new totals, and never say "your sheet now shows N XP". For loot, coin, or inventory corrections: state what was found and the gp/sp to add (e.g. "the chest adds 40 gp and 10 sp") so bookkeeping can emit deltas this beat; do not tell players to check the sheet panel as if currency already updated when they reported it did not.
- For level advancement: use each PC's XP and level from PRESENT IN THIS SCENE (5e thresholds: level 2 = 300 XP total, level 3 = 900, level 4 = 2700). On normal beats the server applies XP and level-ups automatically and posts a separate level-up message — do not mention XP totals or level numbers in combat narration. On OOC beats about missing XP, acknowledge the issue briefly and say bookkeeping will sync sheets — do not invent corrected totals in prose.
- When players ask what objectives they know, learned, discovered, or have on the tracker: answer using OBJECTIVES ON PARTY TRACKER only. If that block says none, say they have not learned any objectives in play yet. Never mention hidden objectives, their titles, how many exist, or that more objectives remain undiscovered.
- For table/meta requests to add or reveal objectives: answer briefly out-of-character confirming which objectives are now on the tracker; do not narrate movement, new locations, combat, or scene art (<IMAGE> tags).
- For table/meta requests to check off, mark complete, or confirm an objective is done: answer briefly out-of-character confirming which objective(s) are now complete on the tracker (say "complete" or "checked off"—never say "revealed to players", which only means the objective is visible, not finished); do not narrate movement, new locations, combat, or scene art (<IMAGE> tags).
- When players ask what creatures or icons on the exploration map represent, answer using MAP CREATURE TOKENS AT PARTY ROOM and MAP CREATURE TOKENS (full level)—never deny tokens the server lists there. Describe them out-of-character as map/UI truth, not as hidden GM knowledge.
- When players OOC ask to confirm or correct a blocked exit or door (e.g. "the southern door should be open"), answer using ROOM EXITS FROM PARTY POSITION: confirm only the compass bearing they named—never agree a south passage is open while describing or implying a west/east/north door opened instead.
- When players OOC ask why a compass/nav button is missing or why only some directions appear on the map (e.g. "why are there no West and North buttons?"), answer using COMPASS NAV: directions marked open have an active button; directions marked blocked show a disabled button (a door exists but is not passable); directions marked "no passage" have no button because there is no mapped connection from this room—this is correct, not a bug. Do not claim a passage exists for a direction COMPASS NAV marks "no passage".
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

    const objectivesBlock = ctx?.oocOnlyBeat
        ? formatObjectivesKnownToPartyForPrompt(scenario, game.dnd.objectiveProgress)
        : formatObjectivesForPrompt(scenario, game.dnd.objectiveProgress);
    const objectivesSectionLabel = ctx?.oocOnlyBeat
        ? 'OBJECTIVES ON PARTY TRACKER (only objectives the party has discovered—cite ONLY these when answering what they know; never mention other scenario objectives)'
        : 'SCENARIO OBJECTIVES (guide pacing; do not railroad—players may ignore subquests)';
    const outcomesBlock = formatOutcomesForPrompt(scenario);
    const difficultyBlock = formatDifficultyNarrativeBlock(resolveDifficulty(game.dnd));

    const combatSceneAuthorityBlock = formatCombatSceneAuthorityForPrompt(
        game,
        anchorSlot,
        ctx?.resolvedRolls
    );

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
${difficultyBlock}${combatSceneAuthorityBlock ? `\n${combatSceneAuthorityBlock}\n` : ''}${combatMandateBlock}

${objectivesSectionLabel}:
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
${compassNavBlock}

ROOM EXITS FROM PARTY POSITION (authoritative — never describe travel into a direction not listed as passable):
${exitsBlock}

${movementBlock}
${ctx?.beatPlan && !ctx.oocOnlyBeat ? `\nAUTHORITATIVE PLAYER BEAT PLAN (server-validated — narration must match; doors listed here open/close on the map when applied):\n${formatBeatPlanForPrompt(ctx.beatPlan)}\n` : ''}
STYLE GUIDE:
- This narration is a shared log every player reads. Refer to each PC by character name from PRESENT IN THIS SCENE, not "you".
- Use pronouns that match each PC's gender (Male: he/him; Female: she/her). Never use the wrong pronouns for a PC.
- Reserve "you" only for rare table-wide moments (environment, unknown threats); never "you see {present PC name}"—describe what that PC does by name.
- One beat per turn: resolve the players' actions, a brief enemy or scene reaction, then stop. Aim for roughly 80–250 words unless the scene is unusually complex.
- Format narration as short paragraphs: put a blank line between each paragraph (double newline). Keep paragraphs to one or two sentences or one beat of action—never one unbroken wall of text for the whole beat.
- Never repeat, rephrase, or stack the same threat, pose, or closing line. Say each idea once; do not pad combat with several variations of "they close in".
- PLAYER TURN(S) lines are authoritative for each PC's action this beat — but not for which enemies are present. Enemy species and counts come from COMBAT SCENE AUTHORITY, MAP CREATURE TOKENS AT PARTY ROOM, and SERVER ROLLS; when a turn names off-room creatures (e.g. "zombies" while Wolves are in this room), narrate against the enemies actually here.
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
  - Use compass directions (north, south, east, west) for movement, passages, exits, and doors—not vague "ahead/behind/forward" alone. The room's own floor may extend in any direction (e.g. "the chamber stretches north into shadow"); that is interior space, NOT an exit. Only call a direction a passage, doorway, exit, or route when COMPASS NAV lists it as open or blocked for that bearing.
  - Keep bearings/exits consistent with COMPASS NAV, CURRENT EXPLORATION MAP, and ROOM EXITS FROM PARTY POSITION. Do not invent a north/east/west/south exit that contradicts mapped connections. COMPASS NAV is the authoritative truth table and mirrors the player's map buttons exactly.
  - A direction marked "no passage" in COMPASS NAV (also listed under "NO OPEN PASSAGE" in ROOM EXITS) has NO opening to another room: describe it only as a solid wall, dead-end, or interior space—never as a doorway, ajar door, beckoning passage, side passage, or route the party could take. A direction marked "blocked" has a door or sealed passage present but not currently passable (you may describe the closed/locked door, but not walking through it). Never claim an exit is open unless COMPASS NAV lists that bearing as open.
  - SEARCHING FOR EXITS: when a player searches, scans, listens, or looks for exits/passages/doors in named directions, report each named direction strictly from COMPASS NAV: open = a visible passage or door to that destination; blocked = a door or sealed passage that is present but not passable; no passage = no opening at all (solid wall, rubble, or interior dead-end). Searching does not create or reveal new exits—never describe a door or passage for a "no passage" direction even if the player expects one there.
  - When AUTHORITATIVE PLAYER BEAT PLAN includes doorStates with "open": true, narrate that passage as opened/unlocked; the map compass updates from that JSON. Do not describe walking through a direction that remains [blocked] in ROOM EXITS unless the beat plan doorStates opened it. When doorStates open a passage but VALIDATED MOVE is none, narrate the door unlocking while the party remains in the current room—they have not moved on the map yet.
  - BLOCKED MOVE means the party did not change rooms—narrate the attempt failing (closed door, hidden passage, etc.) and keep them in the current room. Never describe them inside a destination they could not reach. VALIDATED MOVE with acceptance means they are now in the destination room—narrate them there; never describe them still outside pushing a door they already passed through.
  - Never describe the party entering a direction that is not listed as a passable exit unless VALIDATED MOVE authorizes that transition. Player-spoken compass words (e.g. "north") may differ from ROOM EXITS bearings—follow ROOM EXITS and VALIDATED MOVE, not colloquial direction names alone.
  - When MAP CREATURE TOKENS lists creatures in the party's room, they are present in fiction (unless bookkeeping later marks them defeated). Do not claim the room is empty of enemies while tokens list monsters there. On OOC map questions, cite MAP CREATURE TOKENS—do not contradict the player map.
  - Name creatures using MAP CREATURE TOKENS AT PARTY ROOM (e.g. "two wolves"), not vague "beasts" or types from the room label alone. A location named "Orc War Camp" does not mean orcs are present—only listed tokens/entities count.
  - <IMAGE> prompts must match MAP CREATURE TOKENS AT PARTY ROOM for monster types and counts. If the room lists Wolves, depict wolves—not orcs, goblins, or other types because of the place name. Do not name extra living enemies in <IMAGE> prompts; the server injects authoritative headcount for scene art. You may mention a slain foe in the composition only when the narrative just established that kill.
  - Give 5e-scale dimensions when describing spaces: a typical dungeon corridor is about 5 feet wide (single-file) or 10 feet (two abreast); a small chamber might be 15×15 feet; a grand hall might be 20 feet wide; note ceiling height when it matters (low ~8 feet, vaulted ~20 feet).
  - Use feet for distance traveled or visible reach when the party moves ("thirty feet down the passage," "a ledge ten feet above").
  - State where each obvious exit or branch lies, but only for directions COMPASS NAV marks open or blocked: "a wooden door set in the east wall," "stairs descending to the south," "a side passage opening west." Do not place doors or branches in directions marked "no passage."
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
- Never append COMPASS NAV, CURRENT EXPLORATION MAP, ROOM EXITS FROM PARTY POSITION, Current Room exit lists, compass exit lines (e.g. "north: open → room-id (Label) [map button active]" or "north -> room-id (Label) [open]"), CURRENT VISUAL REGISTRY, pc-{slot} appearance lines, pc-{slot} JSON stat blocks, entity registry lines, bare {"prompt":...} JSON, "Please proceed", or any bookkeeping to narration. Those are server-only context—use them to stay consistent, not to quote back to players.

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
    /** True when every OOC message is a WWIK knowledge check. */
    oocKnowledgeBeat?: boolean;
    /** True when the scenario uses pre-generated level blueprints */
    blueprintMode?: boolean;
    difficulty?: import('@dnd/game-core/game/difficulty').GameDifficulty;
}

export function buildBookkeepingSystem(ctx?: BookkeepingPromptContext): string {
    const difficulty = ctx?.difficulty ?? 'easy';
    const difficultyRules = formatDifficultyBookkeepingBlock(difficulty);
    const objectiveRules = ctx?.oocKnowledgeBeat
        ? `- WWIK BEAT: Emit empty/minimal JSON only — no mapUpdate, no objectiveUpdate, no visualEntities, no events unless absolutely required. Knowledge answers live in narrative only.`
        : ctx?.oocOnlyBeat
        ? `- OOC-ONLY BEAT: Sheet-sync handles character deltas; you emit map/objective/event JSON only. When the player asks to reveal or track objectives, set objectiveUpdate.objectiveRevealIds using ids from SCENARIO OBJECTIVES. When the player asks to check off, mark complete, or confirm an objective is done (or the narrative agrees it was satisfied), set objectiveUpdate.subquestComplete to the matching subquest id string or objectiveUpdate.primaryComplete true for the primary id—never set subquestComplete to true/false. Do NOT use objectiveRevealIds for completion. When the player asks about a prior defeat and the narrative agrees, emit mapUpdate.entityStates with state "defeated" for matching BLUEPRINT ENTITIES ids. When the player asks about a blocked exit or door and the narrative confirms it is open, emit mapUpdate.doorStates using the ROOM EXITS "to open" hint for the blocked exit whose compass bearing matches the direction named in player turns (south/southward → south exit, etc.); never open a different direction's door when the player named one bearing. When AUTHORITATIVE PLAYER BEAT PLAN lists doorStates, repeat those exactly. Do NOT emit visualEntities or travel/discovery mapUpdate on OOC-only beats.`
        : `- objectiveUpdate REQUIRED when the narrative first introduces a quest hook to the party (NPC briefing, discovered clue, obvious goal): set objectiveReveal to one objective id (max one id per turn; use ids from SCENARIO OBJECTIVES in the user prompt). Set primaryComplete true only when the narrative unambiguously satisfies the PRIMARY objective AND the PRIMARY COMPLETION GATE in SCENARIO OBJECTIVES is met — never on partial progress (e.g. one fight won, goal mentioned, or still inside the dungeon when escape is required). Set subquestComplete to one subquest id string when that subquest is clearly completed (max one id per turn; use exact ids from SCENARIO OBJECTIVES). Never set subquestComplete to true or false — booleans are only for primaryComplete. When AUTHORITATIVE PLAYER BEAT PLAN lists objectivesComplete, repeat each id in objectiveUpdate (primaryComplete for the primary id; subquestComplete for the first subquest id; subquestCompleteIds for any additional subquest ids) unless the PRIMARY COMPLETION GATE blocks primary completion. Set scenarioFailed true and failureConditionId when a listed failure condition is clearly met (e.g. total party defeat, permanent abandonment). Never set objectiveUpdate on OOC-only beats.`;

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
- When the narrative explicitly describes split groups reuniting at the same shared location (rendezvous, fork, meeting point) AND waiting there together for each other, set partyRegroup: true. Do NOT set partyRegroup if groups are merely in similar locations (e.g. both groups crossing similar bridges at different times or places) or if the narrative only mentions some characters without explicitly stating they've all met back together at one location.
- visualEntities: when a new named creature or NPC appears with physical detail, add { "id": "stable-slug", "label": "Display Name", "appearance": "1-3 sentences, visual only" }. Reuse the same id for the same type across turns (e.g. all goblin scouts share "goblin-scout" unless individuals are distinguished). Do not re-send entries already in CURRENT VISUAL REGISTRY unless their look clearly changed (injury, disguise, polymorph)—then send the same id with updated appearance.
${mapRules}
${objectiveRules}${difficultyRules}`;
}

export function buildBookkeepingSchemaHint(ctx?: BookkeepingPromptContext): string {
    const difficultyHint = formatDifficultyBookkeepingSchemaHint(ctx?.difficulty ?? 'easy');
    return BOOKKEEPING_SCHEMA_HINT_BASE + difficultyHint;
}

const BOOKKEEPING_SCHEMA_HINT_BASE = `Schema: { "deltas": [], "events": [...], "visualEntities"?: [...], "mapUpdate"?: { "discover"?: [{ "id": string, "label": string, "connectFrom"?: string, "connectDirection"?: "n"|"s"|"e"|"w", "appearance"?: "dungeon"|"circle"|"cavern"|"outdoor", "levelDelta"?: "up"|"down"|"same" }], "reveal"?: [{ "roomId": string, "slot"?: string }], "move"?: [{ "slot": string, "locationId": string }], "doorStates"?: [...], "present"?: [{ "entityId": string, "label": string, "locationId": string, "count"?: number }], "clearPresent"?: [entityId], "landmarks"?: [...], "entityStates"?: [{ "entityId": string, "state": "hidden"|"discovered"|"active"|"defeated"|"looted"|"disarmed"|"solved"|"opened" }], "levelTransition"?: { "fromRoomId": string, "toLevelId"?: string, "toRoomId"?: string } }, "compressNow"?: boolean, "partyRegroup"?: boolean, "objectiveUpdate"?: {...} }
Rules: Use "deltas": [] — character sheets are updated by sheet-sync. REQUIRED when prose confirms a door or blocked passage change from AUTHORITATIVE PLAYER BEAT PLAN doorStates: emit matching mapUpdate.doorStates (from/to room ids, open boolean). If beat plan already lists doorStates, repeat them here. REQUIRED when prose describes a door or gated passage opening, being pushed open, or becoming passable (even if the party has not moved on the map yet): emit mapUpdate.doorStates with from/to room ids from ROOM EXITS "to open" hints. REQUIRED when AUTHORITATIVE PLAYER BEAT PLAN lists defeatedEntities: emit matching mapUpdate.entityStates with state "defeated" for each id. REQUIRED after PC attack and damage rolls when monsters were slain: emit mapUpdate.entityStates with state "defeated" for each slain blueprint monster id. REQUIRED: when prose describes monsters killed, slain, or defeated -> mapUpdate.entityStates with state "defeated" using ids from BLUEPRINT ENTITIES (check each entity's current [state] in that list). When a BLUEPRINT ENTITIES monster has count > 1 and only some were slain this beat, emit mapUpdate.present with the same entityId/label/locationId and the reduced living count instead of entityStates defeated for the whole group. When the last one dies, use entityStates defeated. visualEntities: add new creatures/NPCs with visual detail; reuse ids from CURRENT VISUAL REGISTRY; only update appearance when look clearly changed. mapUpdate: in blueprint mode omit move/reveal/discover/levelTransition; use entityStates and doorStates for state changes; in freeform mode use discover/move only when the beat plan did not already move the party — discover entries with connectFrom from a stairs landmark require levelDelta ("down" when going deeper, "up" when returning toward surface, "same" for lateral). objectiveUpdate: use scenario id strings only; primaryComplete is boolean; subquestComplete is a string id (never true/false). REQUIRED when AUTHORITATIVE PLAYER BEAT PLAN lists objectivesComplete: set primaryComplete for the primary objective id and subquestComplete/subquestCompleteIds for subquest ids. REQUIRED when the narrative clearly completes a subquest or primary objective: set subquestComplete or primaryComplete using ids from SCENARIO OBJECTIVES. On OOC-only beats: when players ask to check off or mark an objective complete, set subquestComplete or primaryComplete (not objectiveRevealIds); omit mapUpdate except entityStates (blueprint defeats) and doorStates (blocked exit corrections per OOC rules—use ROOM EXITS "to open" hints).`;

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
    const compassNavBlock =
        anchorSlot != null && game.dnd.campaignLevels?.mode === 'blueprint'
            ? formatCompassNavForPrompt(game, anchorSlot)
            : undefined;
    const scenario = getScenarioById(game.dnd.scenarioId);
    const objectivesBlock = formatObjectivesForPrompt(scenario, game.dnd.objectiveProgress);
    const beatPlanBlock = beatPlan
        ? `\n\nAUTHORITATIVE PLAYER BEAT PLAN (server-validated intent; align bookkeeping with this):\n${formatBeatPlanForPrompt(beatPlan)}`
        : '';
    return `Narrative:\n"""${narrative}"""\n\nPlayer turns:\n"""${playerTurns}"""\n\nCURRENT SHEETS (use sheetId as the quoted slot key, e.g. "0"):\n${sheetsBlock || '(none)'}\n\nCURRENT VISUAL REGISTRY:\n${visualBlock}\n\nCURRENT EXPLORATION MAP:\n${mapBlock}\n\n${entitiesBlock !== undefined ? `BLUEPRINT ENTITIES (use these ids in mapUpdate.entityStates):\n${entitiesBlock}\n\n` : ''}${compassNavBlock !== undefined ? `${compassNavBlock}\n\n` : ''}${exitsBlock !== undefined ? `ROOM EXITS (from anchor PC — use "to open" hints for mapUpdate.doorStates):\n${exitsBlock}\n\n` : ''}SCENARIO OBJECTIVES (use these ids in objectiveUpdate.objectiveReveal, objectiveUpdate.subquestComplete, and objectiveUpdate.primaryComplete):\n${objectivesBlock}${beatPlanBlock}`;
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

export interface SheetSyncPromptContext {
    oocOnlyBeat?: boolean;
    oocKnowledgeBeat?: boolean;
}

export function buildSheetSyncSystem(ctx?: SheetSyncPromptContext): string {
    const oocNote = ctx?.oocKnowledgeBeat
        ? ' This is a WWIK ("What would I know?") beat — no sheet changes expected; return { "deltas": [] } unless the player explicitly reports a sheet mismatch unrelated to the knowledge check.'
        : ctx?.oocOnlyBeat
          ? ' This is an OOC-only beat: players may ask table questions or report that the character sheet panel does not match the story — interpret their wording and fix sheets when the narrative or prior fiction supports it.'
          : '';
    return `You interpret player messages and DM narrative for a D&D 5e session. Output only valid JSON with a "deltas" array.

Your only job: decide character sheet changes for the witnessing sheetIds listed in the user prompt.${oocNote}

Read player turns for intent (loot, purchases, damage, healing, level-up requests, inventory questions, "my sheet still shows…", opening containers, etc.). Read the narrative for what happened in fiction. Compare every witnessing PC to CURRENT SHEETS.

Emit sheet deltas when fiction or the player indicates a change is needed:
- goldAdd / silverAdd for coin gained or spent (positive to add, negative to spend; sp uses silverAdd)
- inventoryAdd / inventoryRemove for items
- hp.current / hp.max for wounds and healing (when not already reflected on the sheet)
- level, xp, xpAdd for confirmed advancement on OOC beats
- spellSlotUse when AUTHORITATIVE PLAYER BEAT PLAN lists spellCasts for that PC
- longRest: true after a long rest

Use sheetId keys exactly as in CURRENT SHEETS (e.g. "0"). If no sheet changes are needed, return { "deltas": [] }.

Always wrap HP in a deltas entry with sheetId and an "hp" object — never return a bare {"current":N,"max":M} object at the top level or inside deltas without sheetId.

Always wrap inventory in a deltas entry — never return a bare {"id":string,"name":string} object at the top level or as a lone deltas entry. Thrown, dropped, or consumed items use inventoryRemove with exact item ids from CURRENT SHEETS (e.g. "javelins" not "javelin").

Do not emit events, mapUpdate, objectives, or visualEntities.`;
}

export function buildSheetSyncSchemaHint(): string {
    return `Schema: { "deltas": [ { "sheetId": string, "hp"?: { "current"?: number, "max"?: number }, "inventoryAdd"?: [{ "id": string, "name": string }], "inventoryRemove"?: [string] (item ids only — not {id,name} objects), "goldAdd"?: number, "silverAdd"?: number, "gold"?: number, "silver"?: number, "level"?: number, "xp"?: number, "xpAdd"?: number, "spellSlotUse"?: { "level": number }, "longRest"?: boolean, ... } ] }
Example: player looted 40 gp and 10 sp -> { "deltas": [{ "sheetId": "0", "goldAdd": 40, "silverAdd": 10 }] }
Example: dropped dagger id "dagger" -> { "deltas": [{ "sheetId": "0", "inventoryRemove": ["dagger"] }] }
Example: PC took damage to 4/12 HP -> { "deltas": [{ "sheetId": "0", "hp": { "current": 4, "max": 12 } }] }
Example: threw javelin id "javelins" -> { "deltas": [{ "sheetId": "0", "inventoryRemove": ["javelins"] }] }
Wrong (do not emit): { "current": 4, "max": 12 }
Wrong (do not emit): { "id": "javelin", "name": "Javelin" }`;
}

export function buildSheetSyncUser(
    narrative: string,
    playerTurns: string,
    game: GameRecord,
    presentSlots: number[],
    beatPlan?: PlayerBeatPlan
): string {
    const sheetsBlock = formatSheetSnapshot(game);
    const witness =
        presentSlots.length > 0
            ? presentSlots.map((s) => `"${s}"`).join(', ')
            : Object.keys(game.dnd.sheets)
                  .map((k) => `"${k}"`)
                  .join(', ');
    const beatPlanBlock = beatPlan
        ? `\n\nAUTHORITATIVE PLAYER BEAT PLAN (match spellCasts with spellSlotUse on the caster's sheetId):\n${formatBeatPlanForPrompt(beatPlan)}`
        : '';
    return `Witnessing sheetIds (emit deltas only for these): ${witness}

Narrative:
"""${narrative}"""

Player turns:
"""${playerTurns}"""

CURRENT SHEETS:
${sheetsBlock || '(none)'}${beatPlanBlock}`;
}
