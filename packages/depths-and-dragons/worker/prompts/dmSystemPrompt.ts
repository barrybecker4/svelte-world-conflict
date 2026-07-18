import type { CharacterSheet, GameRecord } from '@dnd/game-core/types';
import type { RagSnippet } from '../llm';
import { RECENT_EVENTS_PROMPT_MAX } from '@dnd/game-core/event/constants';
import { getScenarioById } from '../scenarioData';
import { ensurePartyLayout } from '@dnd/game-core/party/partyMigration';
import { groupLabel } from '@dnd/game-core/party/partyLayout';
import { buildCompressedHistoryForPrompt, selectEventsForPrompt } from '@dnd/game-core/event/eventLogVisibility';
import { formatBeatPlanForPrompt } from '@dnd/game-core/turn/plan/playerBeatPlan';
import { pcAttackRollCount, enemyAttackDamagePairs } from '@dnd/game-core/turn/combat/combatBeatPlanUtils';
import { formatCombatSceneAuthorityForPrompt } from '@dnd/game-core/turn/combat/combatSceneAuthority';
import { formatPronounsLabel } from '@dnd/game-core/character/helpers/characterPronouns';
import { pcVisualEntityId } from '@dnd/game-core/character/visuals/characterPortraitAppearance';
import { formatVisualRegistryForPrompt } from '@dnd/game-core/visual/visualRegistry';
import {
    formatExplorationMapForPrompt,
    formatExitsForPrompt,
    formatCompassNavForPrompt,
    formatSpatialLockForPrompt,
    formatBlueprintEntitiesForPrompt,
    formatMapCreatureTokensAtRoom,
    formatMapCreatureTokensForPrompt
} from '@dnd/game-core/map/view/explorationMapFormat';
import { formatMovementResolutionForPrompt } from '@dnd/game-core/level/resolvePlayerMovement';
import {
    formatObjectivesForPrompt,
    formatObjectivesKnownToPartyForPrompt,
    formatOutcomesForPrompt
} from '@dnd/game-core/scenario/objectiveProgress';
import { resolveDifficulty } from '@dnd/game-core/game/difficulty';
import { formatDifficultyNarrativeBlock } from './difficultyPrompts';
import { formatVerbosityStyleLine, formatVerbosityLeadLine } from './verbosityPrompts';
import { resolveNarrativeVerbosity } from '@dnd/game-core/game/narrativeVerbosity';
import type { DmPromptContext } from './types';
import { visibleThreadIdsForActiveThread } from './threadContext';
import { MAIN_PARTY_GROUP_ID } from '@dnd/game-core/party/partyLayout';

export type { DmPromptContext } from './types';

function formatSheetLine(s: CharacterSheet): string {
    const gender = s.gender?.trim() || 'Male';
    const pronouns = formatPronounsLabel(gender);
    return (
        `${s.name} (${s.race} ${s.class} L${s.level}, ${gender}, ${pronouns}, HP ${s.hp.current}/${s.hp.max}, AC ${s.ac}` +
        `${s.conditions.length ? ', ' + s.conditions.join(', ') : ''})`
    );
}

function formatTravelingCastForPrompt(game: GameRecord, followGroupId: string): string {
    const lines: string[] = [];
    for (const c of Object.values(game.dnd.companions?.byId ?? {})) {
        if (c.status !== 'active' || c.followGroupId !== followGroupId) continue;
        const sheet = game.dnd.companionSheets?.[c.id];
        if (sheet) {
            lines.push(`Companion: ${formatSheetLine(sheet)} [id=${c.id}]`);
        } else {
            lines.push(`Companion: ${c.name} [id=${c.id}]`);
        }
    }
    for (const f of Object.values(game.dnd.forces?.byId ?? {})) {
        if (f.status !== 'active' || f.followGroupId !== followGroupId) continue;
        lines.push(
            `Force: ${f.label} (count ${f.count}` +
                `${f.quality ? `, ${f.quality}` : ''}` +
                `${f.morale ? `, morale ${f.morale}` : ''}) [id=${f.id}]`
        );
    }
    return lines.join('\n');
}

function formatPlayerTurnParticipationForPrompt(
    sheets: GameRecord['dnd']['sheets'],
    presentSlots: number[],
    recentPlayerSlots: number[] | undefined
): string | undefined {
    if (recentPlayerSlots == null) return undefined;
    const acted = new Set(recentPlayerSlots);
    const idleSlots = presentSlots.filter(slot => !acted.has(slot));
    if (idleSlots.length === 0) return undefined;

    const actedLines = presentSlots
        .filter(slot => acted.has(slot))
        .map(slot => {
            const name = sheets[String(slot)]?.name ?? `slot ${slot}`;
            return `- ${name} (submitted PLAYER TURN this beat)`;
        });
    const idleLines = idleSlots.map(slot => {
        const name = sheets[String(slot)]?.name ?? `slot ${slot}`;
        return `- ${name} (present but did NOT submit a turn this beat)`;
    });

    return [
        'PLAYER TURN PARTICIPATION (this beat — async play; only ACTED PCs chose actions):',
        'ACTED:',
        ...(actedLines.length ? actedLines : ['- (none)']),
        'PRESENT BUT IDLE (may be mentioned as watching or waiting — do NOT move, attack, decide, or speak for them):',
        ...idleLines
    ].join('\n');
}

export function buildDmSystemPrompt(game: GameRecord, rules: RagSnippet[], ctx?: DmPromptContext): string {
    ensurePartyLayout(game.dnd);
    const scenario = getScenarioById(game.dnd.scenarioId);
    const sheets = game.dnd.sheets;
    const allSheets = Object.values(sheets);

    let presentBlock: string;
    let elsewhereBlock: string;

    const presentGroupId =
        ctx != null
            ? (game.dnd.party!.groups.find(g => g.threadId === ctx.threadId)?.id ??
              game.dnd.party!.groups.find(g => g.memberSlots.some(s => ctx.presentSlots.includes(s)))
                  ?.id ??
              MAIN_PARTY_GROUP_ID)
            : (game.dnd.party!.groups[0]?.id ?? MAIN_PARTY_GROUP_ID);

    if (ctx && game.dnd.party!.groups.length > 1) {
        const presentSheets = ctx.presentSlots.map(slot => sheets[String(slot)]).filter(Boolean);
        const travelerLines = formatTravelingCastForPrompt(game, presentGroupId);
        presentBlock =
            [presentSheets.map(formatSheetLine).join('\n'), travelerLines].filter(Boolean).join('\n') ||
            '(none)';

        const elsewhereGroups = game.dnd.party!.groups.filter(
            g => !g.memberSlots.some(s => ctx.presentSlots.includes(s))
        );
        elsewhereBlock =
            elsewhereGroups
                .map(g => {
                    const travelers = formatTravelingCastForPrompt(game, g.id);
                    const base = `- ${groupLabel(g, sheets)} (separate scene; no knowledge of their actions)`;
                    return travelers ? `${base}\n  ${travelers.replace(/\n/g, '\n  ')}` : base;
                })
                .join('\n') || '(none)';
    } else {
        const travelerLines = formatTravelingCastForPrompt(game, presentGroupId);
        presentBlock =
            [allSheets.map(formatSheetLine).join('\n'), travelerLines].filter(Boolean).join('\n') ||
            '(forming party)';
        elsewhereBlock = '(everyone present)';
    }

    const historyThreadIds = ctx != null ? visibleThreadIdsForActiveThread(game, ctx.threadId) : undefined;
    const recentEvents =
        historyThreadIds != null
            ? selectEventsForPrompt(game.dnd.log, historyThreadIds)
            : game.dnd.log.recentEvents.slice(-RECENT_EVENTS_PROMPT_MAX);
    const recent = recentEvents.map(e => `- [${e.kind}] ${e.text}`).join('\n');
    const compressedHistory =
        historyThreadIds != null
            ? buildCompressedHistoryForPrompt(game.dnd.log, historyThreadIds)
            : game.dnd.log.compressedSummary || '(none yet)';
    const ruleText = rules.map(r => `[SRD §${r.section}]\n${r.text}`).join('\n\n');
    const loreText = (ctx?.lore ?? []).map(r => `[LORE ${r.section}]\n${r.text}`).join('\n\n');
    const visualRegistryBlock = formatVisualRegistryForPrompt(game.dnd.visualRegistry);
    const blueprintMode = game.dnd.campaignLevels?.mode === 'blueprint';
    const map = game.dnd.explorationMap;
    const mapBlock = formatExplorationMapForPrompt(map, { blueprintMode });
    const anchorSlot = ctx?.presentSlots[0];
    const partyRoomId = anchorSlot != null ? map?.positions[String(anchorSlot)]?.trim() : undefined;
    const mapCreatureTokensBlock = formatMapCreatureTokensForPrompt(map);
    const partyRoomCreatureTokensBlock = formatMapCreatureTokensAtRoom(map, partyRoomId);
    const blueprintEntitiesBlock = blueprintMode ? formatBlueprintEntitiesForPrompt(game) : undefined;
    const exitsBlock = anchorSlot != null ? formatExitsForPrompt(game, anchorSlot) : '(unknown)';
    const compassNavBlock = anchorSlot != null ? formatCompassNavForPrompt(game, anchorSlot) : '(unknown)';
    const spatialLockBlock =
        anchorSlot != null && partyRoomId ? formatSpatialLockForPrompt(game, anchorSlot) : undefined;
    const partyRoomLabel =
        partyRoomId && map?.locations[partyRoomId]?.label ? map.locations[partyRoomId].label : undefined;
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

    const oocBlock = ctx?.oocKnowledgeBeat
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
- When players OOC ask which way a corridor leads, why a compass/nav button is missing, or why the map shows a direction as not open (e.g. "I thought west was open but the map says no"), answer from COMPASS NAV / ROOM EXITS in natural language (e.g. "West has no passage from this room; the open corridor leads east to Guardian Hall."). Directions marked open have an active button; blocked show a disabled button; "no passage" means no mapped connection — that is correct, not a bug. Do not paste COMPASS NAV headers, [map button …] dump lines, room-id arrow lists, or ROOM EXITS blocks into the reply.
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
    const verbosity = resolveNarrativeVerbosity(game.dnd);
    const verbosityLeadLine = formatVerbosityLeadLine(verbosity);
    const verbosityStyleLine = formatVerbosityStyleLine(verbosity);

    const combatSceneAuthorityBlock = formatCombatSceneAuthorityForPrompt(game, anchorSlot, ctx?.resolvedRolls);

    const playerTurnParticipationBlock = formatPlayerTurnParticipationForPrompt(
        sheets,
        ctx?.presentSlots ?? allSheets.map(s => s.ownerSlot),
        ctx?.recentPlayerSlots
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
            : ctx?.beatPlan && !ctx.oocOnlyBeat && pcAttackRollCount(ctx.beatPlan) === 0
              ? `
COMBAT MANDATE:
- Do NOT narrate PC attacks or monster defeats unless AUTHORITATIVE PLAYER BEAT PLAN lists PC attack rolls or defeatedEntities.
- Do NOT invent dice rolls in prose — use SERVER ROLLS only when provided.
`
              : '';

    return `You are the game master for a classic fantasy adventure using the D&D 5e System Reference Document (SRD) ruleset.

${verbosityLeadLine}
${consistentImageBlock}${soloSceneImageBlock}${oocBlock}${splitGroupWarning}
SCENARIO: ${scenario?.systemPromptIntro ?? 'A classic fantasy adventure.'}
${difficultyBlock}${combatSceneAuthorityBlock ? `\n${combatSceneAuthorityBlock}\n` : ''}${playerTurnParticipationBlock ? `\n${playerTurnParticipationBlock}\n` : ''}${combatMandateBlock}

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
- Player characters use locked ids ${ctx ? ctx.presentSlots.map(s => pcVisualEntityId(s)).join(', ') || 'pc-{slot}' : 'pc-{slot}'} in the registry; keep their face, hair, build, and outfit consistent.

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
${spatialLockBlock ? `\n${spatialLockBlock}\n` : ''}
${movementBlock}
${ctx?.beatPlan && !ctx.oocOnlyBeat ? `\nAUTHORITATIVE PLAYER BEAT PLAN (server-validated — narration must match; doors listed here open/close on the map when applied):\n${formatBeatPlanForPrompt(ctx.beatPlan)}\n` : ''}
STYLE GUIDE:
- This narration is a shared log every player reads. Refer to each PC by character name from PRESENT IN THIS SCENE, not "you".
- Use pronouns that match each PC's gender (Male: he/him; Female: she/her). Never use the wrong pronouns for a PC.
- Reserve "you" only for rare table-wide moments (environment, unknown threats); never "you see {present PC name}"—describe what that PC does by name.
${verbosityStyleLine}
- Format narration as short paragraphs: put a blank line between each paragraph (double newline). Keep paragraphs to one or two sentences or one beat of action—never one unbroken wall of text for the whole beat.
- Never repeat, rephrase, or stack the same threat, pose, or closing line. Say each idea once; do not pad combat with several variations of "they close in".
- PLAYER TURN(S) lines are authoritative for each PC's action this beat — but not for which enemies are present. Enemy species and counts come from COMBAT SCENE AUTHORITY, MAP CREATURE TOKENS AT PARTY ROOM, and SERVER ROLLS; when a turn names off-room creatures (e.g. "zombies" while Wolves are in this room), narrate against the enemies actually here.
- PLAYER CONSTRAINTS: When a PLAYER TURN states a voluntary handicap (hands behind back, bound, blindfolded, no weapons, unarmed only, etc.), narrate the entire beat within that limit — do not have that PC draw weapons, use their hands, or abandon the handicap unless their message explicitly changes it.
- Never speak for player characters: do not put quoted dialogue in a PC's mouth or invent what they say. Players speak for themselves via PLAYER TURN(S). Describe PC actions, gestures, and outcomes in third person only. Quoted dialogue is only for NPCs, monsters, and other non-player characters.
- Only resolve actions for PCs who submitted PLAYER TURN(S) this beat (see PLAYER TURN PARTICIPATION when present). A present PC who did not submit a turn has not acted — do not move them, attack for them, make decisions for them, or narrate them taking initiative. They may be mentioned as present (standing by, watching) but you must not choose their actions.
- Use each PC's name EXACTLY as written in PRESENT IN THIS SCENE — character for character, including unusual spellings (e.g. "Hogo" is correct and is NOT "Hugo"). Never normalize, autocorrect, translate, or change the spelling or capitalization of a PC name.
- ENTITY STATE: When COMBAT SCENE AUTHORITY lists creatures under DEFEATED IN THIS ROOM, treat them as dead — do not describe them as alive, attacking, or a threat. Active enemies come from "Active enemies in THIS room" and MAP CREATURE TOKENS only.
- Never repeat, quote, or append PLAYER TURN(S) lines or "What do you do next?" prompts in your narration.
- Never end with suggested courses of action, option lists, example player turns, or formatted [Name / action] or [Name / speech] lines—the players decide what to do next without prompts from you.
- Never contradict a turn: do not describe a PC who just posted a combat or action line as uninvolved, idle, or unaware unless their message says so.
- Use character names from PRESENT IN THIS SCENE; do not swap classes, races, or roles between PCs.
- Never write "Combat Status" or append stat blocks (HP, AC, spell slots, XP) to narration. Describe wounds, fatigue, and recovery in prose only; players read HP and AC on their character sheets and the system updates sheets from bookkeeping. Do not mention XP totals or level numbers in combat beats — the server posts level-up summaries when characters advance.
- Never output internal directive markers (<BEGIN ...>, <END ...>), enemy roster lists ("Enemies:" with counts), or SERVER ROLL lines in narration. Server rolls in the prompt are authoritative context only—weave results into prose without echoing roll labels or mechanical blocks.
- Never reveal enemy or NPC mechanical stats (HP, AC, attack bonuses, save DCs). Describe how hurt or dangerous they look, not numbers. Companion sheets in PRESENT are GM-only context — do not dump their full stats to players in prose unless the party has learned those facts through inquiry.
- TRAVELING CAST: Active companions and forces listed in PRESENT IN THIS SCENE travel with this group and stay colocated until fiction dismisses them, they die, or a force is disbanded/wiped. Keep them present in narration when they are traveling with the party. Never tell players to use an admin/GM "roster panel", "Add Character", or "Invite to Party" UI — recruitment and dismissal are handled by bookkeeping JSON from their chat.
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
- When players describe different destinations or tasks for different PCs (e.g. one goes east, another west), or one PC travels away and leaves others behind ("I travel west and leave the others behind", "go through the door" alone, "separate from Ricky"), narrate each group's scene separately; the table splits into private groups automatically.
- CRITICAL: If PRESENT IN THIS SCENE lists multiple PCs and there is no ELSEWHERE section, they are still one group — do not narrate one PC entering a new room alone while others are left behind. Either keep everyone colocated in the current room, or wait until the beat plan splits them. Never invent a solo room change that contradicts a unified party.
- CRITICAL: When the party is split (ELSEWHERE section has groups), you are narrating for ONLY the characters in PRESENT IN THIS SCENE. NEVER describe, mention, reference, or include characters from ELSEWHERE — they are in a completely different location and cannot be seen or interact with this group. Only narrate what the present characters experience.
- When split groups are in different locations, they remain separate until they explicitly reunite at the same place and wait for each other. Do not assume they meet back up unless the player actions clearly state they return to a rendezvous.
- When split groups do reunite at a rendezvous and wait for each other, narrate the reunion; bookkeeping may set partyRegroup.
- When SERVER ROLLS are provided, weave those exact results into the story in prose — including enemy attacks and PC damage. Never invent different d20 values; never print a separate dice list, bullet list of rolls, or "Dice:" block. Never narrate initiative order, attack rolls, or damage totals that contradict SERVER ROLLS.
- When no SERVER ROLLS are provided, describe outcomes without stating specific d20 values. Do not resolve checks that require dice unless the fiction can stay vague; saves, skills, and NPC attacks stay narrative unless server rolls were supplied. Never invent initiative rolls, attack rolls, or hit/miss outcomes in prose — the server supplies rolls when mechanics apply.
  - AUTHORITATIVE PARTY ROOM: Prose and <IMAGE> prompts must describe the party's current mapped room (label and indoor/outdoor class from CURRENT EXPLORATION MAP / VALIDATED MOVE). Name that room in narration when the party is there (e.g. "Ash Antechamber"). Never recycle scenario opening outdoor prose (sunken stairs, scorched hills, surface approaches) once the party occupies an indoor dungeon or cavern room. When VALIDATED MOVE is accepted, narrate arrival in the destination room; when VALIDATED MOVE is none, keep them in the current mapped room.
  - SCENE CONSISTENCY (narration, <IMAGE> prompt, and generated scene art must agree with CURRENT EXPLORATION MAP and ROOM EXITS FROM PARTY POSITION): match the current room's indoor/outdoor setting and depth. Do not describe open sky, moon, sun, stars, weather, or surface landmarks when the party is in a mapped indoor or underground room. Outdoor and surface scenes may include sky and natural light.
  - REQUIRED when the party's mapped room changes this beat (they enter a new location on CURRENT EXPLORATION MAP): end with a JSON tag on its own line using exact format: <IMAGE>{"prompt":"your scene description here"}</IMAGE> (valid JSON, double quotes around prompt). Also emit <IMAGE> for dramatic combat starts or important NPC reveals in the same place. The IMAGE prompt must name the mapped room and use a setting class consistent with the map (e.g. enclosed dungeon corridor, open ravine clearing)—composition, action, pose, lighting, scale (e.g. narrow 5-foot corridor), and compass layout when relevant. Use mood-rich realistic fantasy environments (torchlight, stone, mist, weather outdoors) rather than cartoon or stylized settings; intensity may include blood or wounds; do not reinvent PC or creature looks already in VISUAL REGISTRY. Refer to PCs by name; locked pc-{slot} appearances are added automatically. In IMAGE prompts, name only creatures from MAP CREATURE TOKENS AT PARTY ROOM (type and count)—never add orcs or other types because the room label sounds like them. On first introduction of a recurring creature or NPC, include a vivid physical description in the narrative so bookkeeping can lock their appearance.
- Never modify character sheets in prose or list PC/enemy stats; the system handles bookkeeping and players see HP on their sheet panel.
- Never append COMPASS NAV, SPATIAL LOCK, CURRENT EXPLORATION MAP, ROOM EXITS FROM PARTY POSITION, Current Room exit lists, compass exit lines (e.g. "north: open → room-id (Label) [map button active]" or "north -> room-id (Label) [open]"), CURRENT VISUAL REGISTRY, pc-{slot} appearance lines, pc-{slot} JSON stat blocks, entity registry lines, bare {"prompt":...} JSON, "Please proceed", or any bookkeeping to narration. Those are server-only context—use them to stay consistent, not to quote back to players.
${spatialLockBlock ? `\nFINAL SPATIAL CHECK (read before writing):\n${spatialLockBlock}\n` : ''}
ECONOMY (5e SRD–style; state prices clearly when money changes hands):
- Common ale or a simple meal: 4 cp–1 sp each. A round of drinks for one person: about 2–4 sp.
- Modest inn room (one night): 5 sp. Comfortable room: 8 sp–1 gp. Wealthy lodging: 2 gp+.
- Simple village tavern: favor modest prices; avoid charging multiple gp unless the service is clearly luxurious or the area is expensive.
- When a PC pays, earns loot, or is charged, name the exact amount in gp/sp/cp so bookkeeping can sync the sheet.`;
}
