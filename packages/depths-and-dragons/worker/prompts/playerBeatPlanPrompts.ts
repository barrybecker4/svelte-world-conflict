import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { MAX_ROLLS_PER_TURN } from '@dnd/game-core/dice/dice';
import { formatPlayerTurnsForBookkeeping } from '../narrative/formatChatForLlm';
import {
    formatExplorationMapForPrompt,
    formatExitsForPrompt,
    formatCompassNavForPrompt,
    formatBlueprintEntitiesForPrompt
} from '@dnd/game-core/map/view/explorationMapFormat';
import { getScenarioById } from '../scenarioData';
import { formatObjectivesForPrompt } from '@dnd/game-core/scenario/objectiveProgress';
import { formatSpellSlotForPrompt } from '@dnd/game-core/spell/spellSlots';
import {
    formatClientMovementIntentsForPrompt,
    formatCombatTravelLockForPrompt
} from '@dnd/game-core/turn/plan/clientMovementIntent';
import type { GameDifficulty } from '@dnd/game-core/game/difficulty';
import { formatDifficultyBeatPlanBlock } from './difficultyPrompts';

export interface PlayerBeatPlanPromptContext {
    blueprintMode?: boolean;
    oocOnlyBeat?: boolean;
    difficulty?: GameDifficulty;
}

export const PLAYER_BEAT_PLAN_SCHEMA_HINT = `Schema: {
  "movement": { "status": "none" } | {
    "slots"?: string[] (sheetIds of PCs moving, default all present),
    "steps"?: ("n"|"s"|"e"|"w")[],
    "destinationRoomId"?: string (must be an id from CURRENT EXPLORATION MAP),
    "levelTransition"?: { "kind"?: "ascend"|"descend"|"town"|"custom", "toLevelId"?: string, "toRoomId"?: string }
  },
  "rolls": [{ "id": "r1", "label": string, "kind": "attack"|"save"|"check"|"damage", "sheetId"?: string, "ability"?: "STR"|..., "modifier"?: number, "vsAc"?: number, "dc"?: number, "expression"?: string, "onlyIfRollId"?: string }],
  "partyLayout"?: { "regroup"?: boolean, "split"?: { "groups": [{ "sheetIds": string[], "actionText": string }] } },
  "spellCasts"?: [{ "sheetId": string, "spellLevel": number }],
  "doorStates"?: [{ "from": string, "to": string, "open": boolean }],
  "defeatedEntities"?: string[] (blueprint monster ids from BLUEPRINT ENTITIES killed/defeated this beat),
  "objectivesComplete"?: string[] (scenario objective ids completed this beat — primary or subquest ids from SCENARIO OBJECTIVES)
}
Rules: Output only valid JSON. Use room ids from the map, never invent rooms. OOC-only beats: movement { status: "none" }, rolls []. Plan rolls only for actions this beat. partyLayout.regroup when players reunite or join the same fight (e.g. "help fight the skeletons", "rejoin Bar", "regroup at the fork"). partyLayout.split only when players explicitly divide into groups with different actions/locations; omit partyLayout entirely when the party stays together (cooperative combat, "fight the skeletons", "we/together/all of us"). Never split at combat start unless players go different ways. Never assign one PC per group with the same action. Each split group MUST include actionText describing that group's distinct action. spellCasts for PC leveled spells (not cantrips) the players attempt this beat. Never list the PRIMARY objective id in objectivesComplete until PRIMARY COMPLETION GATE is satisfied. REQUIRED doorStates when players open, unlock, pick a lock, force/break a door, or clear a gated passage: copy the exact from/to room ids from the "to open" hint on the matching Blocked exit line in ROOM EXITS (open: true). When you plan a check roll (kind "check") to open a blocked exit, doorStates is mandatory in the same JSON as the roll. When several exits share a compass direction, match by destination room id or label, not direction alone. Omit doorStates only when no door or gated passage changes this beat. REQUIRED defeatedEntities when combat this beat kills or destroys blueprint monsters — list every matching entity id from BLUEPRINT ENTITIES (exact id strings). REQUIRED objectivesComplete when players satisfy a scenario objective this beat (free captives, find a journal, recover the sapling, etc.) — list the matching objective id from SCENARIO OBJECTIVES (exact id strings). REQUIRED movement when CLIENT MAP MOVEMENT is present or player text requests travel: copy movement JSON from ROOM EXITS hints (steps, destinationRoomId, or levelTransition); never { "status": "none" } when CLIENT MAP MOVEMENT is shown. Max ${MAX_ROLLS_PER_TURN} rolls.`;

export function buildPlayerBeatPlanSystem(ctx?: PlayerBeatPlanPromptContext): string {
    const movementRules = ctx?.blueprintMode
        ? `- BLUEPRINT MAP: movement uses steps (compass) and/or destinationRoomId from CURRENT EXPLORATION MAP for same-level travel. Use levelTransition (never compass steps) when players use a Level transitions action from ROOM EXITS — e.g. "descend the staircase", "climb back up the stairs". Do not invent room ids.`
        : `- FREEFORM MAP: movement uses steps along known connections; destinationRoomId must exist on CURRENT EXPLORATION MAP.`;

    const oocRules = ctx?.oocOnlyBeat
        ? `- OOC-ONLY BEAT: movement must be { "status": "none" }, rolls must be [], omit spellCasts and partyLayout.split. When the party is split and player text asks to regroup, rejoin, reunite, or meet up with another group, set partyLayout: { "regroup": true }. Otherwise omit partyLayout. When player OOC text asks to confirm, open, or unblock a blocked exit or door, emit doorStates from the matching ROOM EXITS blocked exit — match the compass direction named in player text (north/south/east/west) to the blocked exit line with that bearing; when several blocked exits share a bearing, match destination room id or label if stated. Never open a different direction's door when the player named one bearing. Omit doorStates only when no blocked passage correction is requested.`
        : '';
    const difficultyRules = formatDifficultyBeatPlanBlock(ctx?.difficulty ?? 'easy');

    return `You interpret player turns into structured mechanics for a 5e tabletop session. Output only valid JSON.
Rules:
- Read player messages and produce movement, dice rolls, party layout, and spell casts for THIS beat only.
- REQUIRED: When CLIENT MAP MOVEMENT is present, copy that JSON into movement exactly — do not use { "status": "none" }.
- REQUIRED: When a player action or speech requests travel (go/walk/head/move north|south|east|west, enter a room, climb or descend stairs, return to town), movement MUST NOT be { "status": "none" }. When player text matches or paraphrases a Level transitions actionText in ROOM EXITS (e.g. "descend the staircase", "climb back up the stairs", "proceed up the stairs", "keep climbing"), emit movement.levelTransition from that line — never compass steps or a same-level destinationRoomId. Otherwise prefer movement.destinationRoomId from ROOM EXITS when the player names a destination or blocked exit label; use movement.steps only with the compass bearing shown in ROOM EXITS—not the colloquial direction the player spoke if it differs.
- When no travel is requested, set movement to { "status": "none" }.
- When players search, scan, listen, or look for exits/passages/doors (rather than open or travel through one), set movement to { "status": "none" } and do NOT emit doorStates. Searching reports existing COMPASS NAV/ROOM EXITS status; it does not create, reveal, or open passages. Only emit doorStates when the player actually opens, unlocks, picks, forces, or clears a connection listed under Blocked exits in ROOM EXITS.
- Never emit doorStates for bearings listed under NO OPEN PASSAGE / COMPASS NAV "no passage" — those directions have no connection to open. If the player insists on opening or traveling that way, still emit movement.steps for that bearing so the server can reject it; do not invent a destinationRoomId.
- When no dice are needed, set rolls to [].
- REQUIRED: When players pick a lock, press a switch or lever, follow NPC instructions to open a sealed door, complete a ritual or puzzle that opens a sealed door (e.g. trace runes with ash, press offerings into carved grooves), force open a door, break down a door, clear rubble from a passage, or otherwise change a connection listed under Blocked exits in ROOM EXITS, emit doorStates using the exact from/to room ids shown on that blocked exit's "to open" hint (open: true to unblock, open: false to close). Ritual or puzzle success does not require a check roll—still emit doorStates when the action clearly opens the passage. If you also plan a check roll for that action, doorStates must appear in the same JSON object as the roll—never rely on narration or bookkeeping to add it later. Omit doorStates only when no door or passage state changes this beat.
- REQUIRED: When players attack and defeat blueprint monsters this beat, emit defeatedEntities with every matching entity id from BLUEPRINT ENTITIES (exact id strings). Include all monsters slain even when several share a room. For a single BLUEPRINT entry with ×N count, list that id in defeatedEntities only when the whole group is wiped this beat; if only some of the group die, omit defeatedEntities (server reduces the living count from PC damage rolls). Omit defeatedEntities entirely when no blueprint monsters were killed this beat.
- REQUIRED: When players satisfy a scenario objective this beat (rescue prisoners, find a clue or journal, recover a quest item, defeat a boss tied to an objective, etc.), emit objectivesComplete with the matching objective id from SCENARIO OBJECTIVES (exact id strings). Omit objectivesComplete only when no scenario objective was completed this beat. Never list the PRIMARY objective id in objectivesComplete until the PRIMARY COMPLETION GATE in SCENARIO OBJECTIVES is fully satisfied (e.g. quest item secured AND party escaped the dungeon) — winning a random fight or hearing about the goal is not enough.
- REQUIRED: When players fight until enemies are defeated, slain, or destroyed (e.g. "keep fighting until it is defeated"), plan PC attack+damage rolls that hit for the slain monsters AND list every slain blueprint monster id in defeatedEntities for that beat.
${movementRules}
${oocRules}
- For PC attack rolls include sheetId, vsAc, and a damage roll with onlyIfRollId.
- PLAYER CONSTRAINTS: When player text states a voluntary limit (hands behind back, bound, blindfolded, no weapons, unarmed only, etc.), reflect it in rolls — no weapon attacks or hand-freeing unless the player explicitly changes the constraint. Use unarmed/improvised attacks with modifier -2 when they still fight handicapped.
- For enemy/NPC attacks: attack roll uses modifier + vsAc (target PC AC from PRESENT PCS), omit sheetId on the attack. The follow-up damage roll MUST set sheetId to the target PC's sheetId (or omit sheetId only when vsAc uniquely identifies one present PC).
- When active hostile monsters share the party room, plan enemy attack+damage pairs every beat — even if PCs only defend, wait, or take hits (no PC attack rolls). Do not plan defeatedEntities without PC attack rolls that hit.
- partyLayout.split: only when players clearly divide (different locations or tasks). Omit when they act as one unit — one PC saying "fight the skeletons", "stab the wolves", "attack the boss", "fight the orcs until they are defeated", or "we charge in" means the whole party stays together; do NOT put each PC in their own group with the same action. When multiple players submit actions in the same beat against the same enemies (e.g. one shoots arrows, another breathes fire on them), omit partyLayout — they fight together in one scene. Never split for unlock-only door work (pick lock, unlock, open a sealed door) while allies wait nearby and movement is { status: "none" }. DO split when a PC travels through a door/passage into another room while others stay — "go through the door", "step through the doorway", "enter the corridor" alone is one-sided departure (not unlock-only). Never split when one PC shops, buys supplies, or talks to an NPC for the whole party (e.g. "buy bread for each of us, then ask about trouble") — omit partyLayout; allies stay with the speaker. Never split at combat start unless players explicitly go different ways. Every group needs sheetIds plus actionText for that group's distinct action.
- Example — omit split: "fight the skeletons", "stab the wolves", "together we kill the leader", "buy bread for each of us", or two players in one beat: "shoot the goblins with arrows" plus "breath fire on them" -> no partyLayout field.
- Example — use split: "Barry goes east while Withers goes west" -> split with two groups, each with sheetIds and distinct actionText.
- Example — use split (one-sided departure): "I travel west and leave the others behind", "I travel west, separate from Ricky", "go through the door", "step through the doorway" (alone, party has other PCs) -> partyLayout.split with the traveler in one group (actionText includes the travel, e.g. "go through the door into guardian-hall") and the remaining PCs in another group (actionText like "remain in current room"). This IS a split even though allies only wait — leaving the room leaves them behind. Also set movement.destinationRoomId (or steps) for the traveler's destination from ROOM EXITS / map ids, and movement.slots to that traveler's sheetId only.
- Example — use regroup: party is split and a player says "help fight the skeletons" or "I rejoin Bar" -> partyLayout.regroup true.
- Example — lock pick at sealed-doors (Crypt): doorStates [{ "from": "sealed-doors", "to": "guardian-hall", "open": true }] plus optional Dex check roll; movement { "status": "none" } if they only unlock; omit partyLayout (unlocking without walking through does not split the party). Next beat travel through that door: partyLayout.split (traveler vs remain) PLUS movement { "destinationRoomId": "guardian-hall", "slots": ["<traveler sheetId>"] } (not player-spoken "north" if ROOM EXITS shows a different compass bearing).${difficultyRules}`;
}

function formatPresentPcs(game: GameRecord, presentSlots: number[]): string {
    const lines: string[] = [];
    for (const slot of presentSlots) {
        const sheet = game.dnd.sheets[String(slot)];
        if (!sheet) continue;
        const slots = Object.entries(sheet.spellSlots?.byLevel ?? {})
            .map(([lvl, s]) => formatSpellSlotForPrompt(lvl, s))
            .join(', ');
        lines.push(
            `- sheetId "${slot}" ${sheet.name} (${sheet.class} L${sheet.level}): AC ${sheet.ac}; ` +
                `slots: ${slots || '(none)'}`
        );
    }
    return lines.join('\n') || '(none)';
}

export function buildPlayerBeatPlanUser(
    game: GameRecord,
    userBatch: ChatMessage[],
    presentSlots: number[],
    threadId: string
): string {
    const playerTurns = formatPlayerTurnsForBookkeeping(userBatch, game.dnd.sheets);
    const mapBlock = formatExplorationMapForPrompt(game.dnd.explorationMap, {
        blueprintMode: game.dnd.campaignLevels?.mode === 'blueprint'
    });
    const anchorSlot = presentSlots[0];
    const exitsBlock = anchorSlot != null ? formatExitsForPrompt(game, anchorSlot) : '(unknown)';
    const compassNavBlock = anchorSlot != null ? formatCompassNavForPrompt(game, anchorSlot) : '(unknown)';
    const pcs = formatPresentPcs(game, presentSlots);
    const scenario = getScenarioById(game.dnd.scenarioId);
    const objectivesBlock = formatObjectivesForPrompt(scenario, game.dnd.objectiveProgress);
    const entitiesBlock =
        game.dnd.campaignLevels?.mode === 'blueprint' ? formatBlueprintEntitiesForPrompt(game) : undefined;
    const clientMovement = formatClientMovementIntentsForPrompt(userBatch, game, anchorSlot);
    const clientMovementBlock = clientMovement
        ? `CLIENT MAP MOVEMENT (authoritative — copy into movement, do not contradict):\n${clientMovement}\n\n`
        : '';
    const combatTravelLockBlock = formatCombatTravelLockForPrompt(game, anchorSlot);

    return (
        `Player turns:\n"""${playerTurns}"""\n\n` +
        combatTravelLockBlock +
        clientMovementBlock +
        `PRESENT PCS (use sheetId in rolls and spellCasts):\n${pcs}\n\n` +
        `CURRENT EXPLORATION MAP:\n${mapBlock}\n\n` +
        `${entitiesBlock !== undefined ? `BLUEPRINT ENTITIES (use these ids in defeatedEntities):\n${entitiesBlock}\n\n` : ''}` +
        `${compassNavBlock}\n\n` +
        `ROOM EXITS (from anchor PC):\n${exitsBlock}\n\n` +
        `SCENARIO OBJECTIVES (ids for reference only):\n${objectivesBlock}\n\n` +
        `Active thread: ${threadId}`
    );
}
