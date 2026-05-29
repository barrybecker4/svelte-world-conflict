import type { ChatMessage, GameRecord } from '../src/lib/game/types';
import { MAX_ROLLS_PER_TURN } from '../src/lib/game/dice/dice';
import { formatPlayerTurnsForBookkeeping } from './formatChatForLlm';
import { formatExplorationMapForPrompt, formatExitsForPrompt } from '../src/lib/game/map/explorationMapFormat';
import { getScenarioById } from './scenarioData';
import { formatObjectivesForPrompt } from '../src/lib/game/scenario/objectiveProgress';
import { formatSpellSlotForPrompt } from '../src/lib/game/spell/spellSlots';
import { formatClientMovementIntentsForPrompt } from '../src/lib/game/turn/clientMovementIntent';

export interface PlayerBeatPlanPromptContext {
    blueprintMode?: boolean;
    oocOnlyBeat?: boolean;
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
  "doorStates"?: [{ "from": string, "to": string, "open": boolean }]
}
Rules: Output only valid JSON. Use room ids from the map, never invent rooms. OOC-only beats: movement { status: "none" }, rolls []. Plan rolls only for actions this beat. partyLayout.regroup only when players explicitly reunite. partyLayout.split only when players explicitly divide into groups with different actions/locations; omit partyLayout entirely when the party stays together (cooperative combat, "we/together/all of us"). Each split group MUST include actionText describing that group's distinct action. spellCasts for PC leveled spells (not cantrips) the players attempt this beat. doorStates when players unlock, open, close, break through, or clear a blocked exit this beat: use from/to room ids from CURRENT EXPLORATION MAP and ROOM EXITS (match a blocked exit to open: true). Max ${MAX_ROLLS_PER_TURN} rolls.`;

export function buildPlayerBeatPlanSystem(ctx?: PlayerBeatPlanPromptContext): string {
    const movementRules = ctx?.blueprintMode
        ? `- BLUEPRINT MAP: movement uses steps (compass) and/or destinationRoomId from CURRENT EXPLORATION MAP. Use levelTransition when players ascend, descend, or return to town per ROOM EXITS. Do not invent room ids.`
        : `- FREEFORM MAP: movement uses steps along known connections; destinationRoomId must exist on CURRENT EXPLORATION MAP.`;

    const oocRules = ctx?.oocOnlyBeat
        ? `- OOC-ONLY BEAT: movement must be { "status": "none" }, rolls must be [], omit partyLayout and spellCasts unless the ask is purely meta.`
        : '';

    return `You interpret player turns into structured mechanics for a 5e tabletop session. Output only valid JSON.
Rules:
- Read player messages and produce movement, dice rolls, party layout, and spell casts for THIS beat only.
- REQUIRED: When a player action or speech requests travel (go/walk/head/move north|south|east|west, enter a room, descend stairs, return to town), movement MUST NOT be { "status": "none" }. Emit movement.steps as a compass sequence (e.g. ["w"] for west) using ROOM EXITS, and/or destinationRoomId / levelTransition as appropriate.
- When no travel is requested, set movement to { "status": "none" }.
- When no dice are needed, set rolls to [].
- REQUIRED: When players pick a lock, force open a door, break down a door, clear rubble from a passage, or otherwise open/close a connection listed under Blocked exits in ROOM EXITS, emit doorStates with the matching from/to room ids and open: true or false. Omit doorStates when no door or passage state changes this beat.
${movementRules}
${oocRules}
- For PC attack rolls include sheetId, vsAc, and a damage roll with onlyIfRollId.
- For enemy attacks use modifier, omit sheetId.
- partyLayout.split: only when players clearly divide (different locations or tasks). Omit when they act as one unit. Every group needs sheetIds plus actionText for that group's action.
- Example — omit split: player says "together we kill the leader" -> no partyLayout field.
- Example — use split: "Barry goes east while Withers goes west" -> split with two groups, each with sheetIds and actionText.`;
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
    const exitsBlock =
        anchorSlot != null ? formatExitsForPrompt(game, anchorSlot) : '(unknown)';
    const pcs = formatPresentPcs(game, presentSlots);
    const scenario = getScenarioById(game.dnd.scenarioId);
    const objectivesBlock = formatObjectivesForPrompt(scenario, game.dnd.objectiveProgress);
    const clientMovement = formatClientMovementIntentsForPrompt(userBatch);
    const clientMovementBlock = clientMovement
        ? `CLIENT MAP MOVEMENT (authoritative — copy into movement, do not contradict):\n${clientMovement}\n\n`
        : '';

    return (
        `Player turns:\n"""${playerTurns}"""\n\n` +
        clientMovementBlock +
        `PRESENT PCS (use sheetId in rolls and spellCasts):\n${pcs}\n\n` +
        `CURRENT EXPLORATION MAP:\n${mapBlock}\n\n` +
        `ROOM EXITS (from anchor PC):\n${exitsBlock}\n\n` +
        `SCENARIO OBJECTIVES (ids for reference only):\n${objectivesBlock}\n\n` +
        `Active thread: ${threadId}`
    );
}
