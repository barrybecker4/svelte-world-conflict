import type { GameDifficulty } from '../difficulty';
import type { ChatMessage, GameRecord } from '../types';
import type { PlayerBeatPlan } from './playerBeatPlan';
import { isMovementNone } from './playerBeatPlan';
import { combatHostilesForAnchorSlot } from './combatHostiles';
import {
    enemyAttackDamagePairs,
    isLikelyFleeingBeat,
    pcAttackRollCount,
    requiredEnemyAttackPairs
} from './combatBeatPlanUtils';
import { inferDoorStatesForBeatPlanMovement } from './inferDoorStatesForBeatPlanMovement';
import { normalizeBeatPlanDoorStates } from './applyDoorStatesFromBeatPlan';
import { movementIntentFromBatch } from './clientMovementIntent';
import { getGroupForSlot } from '../party/partyLayout';
import {
    splitPlanHasDistinctGroupTasks,
    splitPlanHasGeographicDivergence,
    splitPlanIsPerPcCooperativeCombat,
    splitPlanIsSoloTaskWithWaitingAllies
} from '../party/partyLayoutFromText';
import { blockedClosedDoorExitsForSlot } from './beatPlanDoors';

export interface BeatPlanValidationWarning {
    code: string;
    message: string;
}

export interface BeatPlanValidationOptions {
    difficulty?: GameDifficulty;
    userBatch?: ChatMessage[];
}

function formatBlockedExitHints(game: GameRecord, anchorSlot: number): string {
    const map = game.dnd.explorationMap;
    const roomId = map?.positions[String(anchorSlot)]?.trim();
    if (!roomId) return '';

    return blockedClosedDoorExitsForSlot(game, anchorSlot)
        .map(
            (e) =>
                `doorStates [{ "from": "${roomId}", "to": "${e.roomId}", "open": true }] (${e.direction ?? '?'})` +
                ` — after open: movement { "destinationRoomId": "${e.roomId}" }`
        )
        .join('\n');
}

export function movementTargetRoomId(beatPlan: PlayerBeatPlan): string | undefined {
    const movement = beatPlan.movement;
    if (isMovementNone(movement)) return undefined;
    if ('levelTransition' in movement && movement.levelTransition?.toRoomId) {
        return movement.levelTransition.toRoomId;
    }
    if ('destinationRoomId' in movement && movement.destinationRoomId) {
        return movement.destinationRoomId;
    }
    return undefined;
}

function validateMovementAndParty(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    userBatch?: ChatMessage[]
): BeatPlanValidationWarning[] {
    const warnings: BeatPlanValidationWarning[] = [];
    const clientIntent = userBatch ? movementIntentFromBatch(userBatch) : undefined;
    const movementNone = isMovementNone(beatPlan.movement);

    if (clientIntent && movementNone) {
        warnings.push({
            code: 'movement_missing_with_client_intent',
            message:
                `CLIENT MAP MOVEMENT was attached but movement is { "status": "none" }. Copy the client intent JSON into movement exactly: ${JSON.stringify(clientIntent)}`
        });
    }

    const map = game.dnd.explorationMap;
    const party = game.dnd.party;
    const targetRoom = movementTargetRoomId(beatPlan);
    if (
        party &&
        party.groups.length > 1 &&
        !beatPlan.partyLayout?.regroup &&
        targetRoom &&
        map
    ) {
        const anchorGroup = getGroupForSlot(party, anchorSlot);
        if (anchorGroup) {
            for (const group of party.groups) {
                if (group.id === anchorGroup.id) continue;
                const otherRoom = map.positions[String(group.memberSlots[0]!)]?.trim();
                if (otherRoom && otherRoom === targetRoom) {
                    warnings.push({
                        code: 'party_regroup_missing',
                        message:
                            `Movement targets room "${targetRoom}" where another split group is located, but partyLayout.regroup is missing. Emit partyLayout: { "regroup": true } when reuniting the party.`
                    });
                    break;
                }
            }
        }
    }

    return warnings;
}

function validatePartySplit(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    userBatch?: ChatMessage[]
): BeatPlanValidationWarning[] {
    const split = beatPlan.partyLayout?.split;
    if (!split || split.groups.length < 2 || !userBatch?.length) return [];

    const actionAuthors = [
        ...new Set(
            userBatch
                .filter((m) => typeof m.authorSlot === 'number' && m.kind === 'action')
                .map((m) => m.authorSlot as number)
        )
    ];
    if (actionAuthors.length < 1) return [];

    const party = game.dnd.party;
    const group = party ? getGroupForSlot(party, actionAuthors[0]!) : undefined;
    if (!group || group.memberSlots.length < 2) return [];

    if (splitPlanIsSoloTaskWithWaitingAllies(split, game.dnd.sheets)) {
        return [
            {
                code: 'party_split_solo_with_waiting_allies',
                message:
                    'One PC acts while allies only wait nearby — omit partyLayout entirely (party stays together). Same rule as lock-picking or buying supplies for the group.'
            }
        ];
    }

    if (
        actionAuthors.length >= 2 &&
        splitPlanIsPerPcCooperativeCombat(split, game.dnd.sheets)
    ) {
        return [
            {
                code: 'party_split_cooperative_combat',
                message:
                    'Multiple players each attacked the same encounter this beat — omit partyLayout entirely (they fight together in one scene). Different weapons or spells against the same enemies still count as one fight.'
            }
        ];
    }

    if (actionAuthors.length !== 1) return [];

    if (
        splitPlanHasDistinctGroupTasks(split, game.dnd.sheets) &&
        !splitPlanHasGeographicDivergence(split, game.dnd.sheets)
    ) {
        return [
            {
                code: 'party_split_single_actor',
                message:
                    'Only one player submitted an action, but partyLayout.split divides the party into different tasks. Omit partyLayout unless the player text explicitly sends different PCs to different locations (e.g. "Bar goes east while Withers goes west").'
            }
        ];
    }

    return [];
}

function validateCombatRolls(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    difficulty: GameDifficulty
): BeatPlanValidationWarning[] {
    if (difficulty === 'easy') return [];

    const hostiles = combatHostilesForAnchorSlot(game, anchorSlot);
    if (hostiles.length === 0 || isLikelyFleeingBeat(game, beatPlan, anchorSlot)) return [];

    const warnings: BeatPlanValidationWarning[] = [];
    const enemyPairs = enemyAttackDamagePairs(beatPlan);
    const requiredPairs = requiredEnemyAttackPairs(hostiles.length, difficulty);
    const pcAttacks = pcAttackRollCount(beatPlan);
    const defeatCount = beatPlan.defeatedEntities?.length ?? 0;

    if (enemyPairs < requiredPairs) {
        warnings.push({
            code: 'enemy_attacks_missing_in_combat',
            message:
                `Active hostiles (${hostiles.length}) share the party room this beat, but only ${enemyPairs} enemy attack+damage pair(s) were planned. ` +
                `Plan at least ${requiredPairs} even when PCs only defend, wait, or take hits — passive stances still draw enemy attacks unless the party clearly flees to another room. ` +
                `Enemy attack (modifier, vsAc = PC AC, no sheetId) plus damage (sheetId = target PC, onlyIfRollId = attack id). ` +
                `Example: { "id": "e1", "kind": "attack", "label": "Zombie claw", "modifier": 3, "vsAc": 15 }, { "id": "e1d", "kind": "damage", "label": "Zombie damage", "expression": "1d6+1", "sheetId": "0", "onlyIfRollId": "e1" }.`
        });
    }

    if (defeatCount > 0 && pcAttacks === 0) {
        warnings.push({
            code: 'defeats_without_pc_attacks',
            message:
                `defeatedEntities lists ${defeatCount} monster(s) but no PC attack rolls were planned. ` +
                `Do not defeat monsters when the PC only waits, dodges, or takes damage — plan PC attack+damage rolls that hit first, or omit defeatedEntities.`
        });
    }

    if (defeatCount > 1 && defeatCount > pcAttacks + enemyPairs) {
        warnings.push({
            code: 'mass_defeat_unsupported_by_rolls',
            message:
                `defeatedEntities lists ${defeatCount} monsters but only ${pcAttacks} PC attack roll(s) and ${enemyPairs} enemy attack pair(s) were planned. ` +
                `Do not wipe every monster in one beat — plan fewer defeatedEntities or add rolls across multiple beats.`
        });
    }

    const spellCastCount = beatPlan.spellCasts?.length ?? 0;
    const spellCheckRolls = beatPlan.rolls.filter(
        (r) => r.kind === 'check' && /spell|cast|magic/i.test(r.label)
    );
    if (spellCheckRolls.length > 0 && spellCastCount === 0) {
        warnings.push({
            code: 'spell_casts_missing',
            message:
                `This beat plans ${spellCheckRolls.length} spell-related check roll(s) but spellCasts is missing. ` +
                `Emit spellCasts: [{ "sheetId": "...", "spellLevel": N }] for each leveled spell slot spent (omit cantrips).`
        });
    }

    return warnings;
}

function validateDoorStatesWithMovement(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number
): BeatPlanValidationWarning[] {
    if (isMovementNone(beatPlan.movement)) return [];
    if (normalizeBeatPlanDoorStates(game, beatPlan.doorStates).length > 0) return [];
    if (inferDoorStatesForBeatPlanMovement(game, beatPlan.movement, anchorSlot).length > 0) {
        return [];
    }

    const blocked = blockedClosedDoorExitsForSlot(game, anchorSlot);
    if (blocked.length === 0) return [];

    const hints = formatBlockedExitHints(game, anchorSlot);
    return [
        {
            code: 'door_states_missing_with_movement',
            message:
                `Movement is planned while ROOM EXITS lists ${blocked.length} blocked closed-door passage(s), but doorStates is missing and could not be inferred from movement steps. ` +
                `Emit doorStates using the exact from/to room ids from the "to open" hints, and prefer destinationRoomId over player-spoken compass directions:\n${hints}`
        }
    ];
}

/**
 * Structured checks only — compare beat plan JSON to map exit state (no player/DM text parsing).
 */
export function validateBeatPlan(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    options: BeatPlanValidationOptions = {}
): BeatPlanValidationWarning[] {
    const warnings: BeatPlanValidationWarning[] = [];
    const difficulty = options.difficulty ?? 'easy';

    warnings.push(...validateCombatRolls(game, beatPlan, anchorSlot, difficulty));
    warnings.push(...validateMovementAndParty(game, beatPlan, anchorSlot, options.userBatch));
    warnings.push(...validatePartySplit(game, beatPlan, options.userBatch));
    warnings.push(...validateDoorStatesWithMovement(game, beatPlan, anchorSlot));

    if (normalizeBeatPlanDoorStates(game, beatPlan.doorStates).length > 0) {
        return warnings;
    }

    if (inferDoorStatesForBeatPlanMovement(game, beatPlan.movement, anchorSlot).length > 0) {
        return warnings;
    }

    const blocked = blockedClosedDoorExitsForSlot(game, anchorSlot);
    if (blocked.length === 0) return warnings;

    const checkRolls = beatPlan.rolls.filter((r) => r.kind === 'check');
    if (checkRolls.length > 0) {
        const hints = formatBlockedExitHints(game, anchorSlot);
        warnings.push({
            code: 'door_states_missing_with_checks_and_blocked_exits',
            message:
                `This beat plans ${checkRolls.length} check roll(s) while ROOM EXITS lists ${blocked.length} blocked closed-door passage(s), but doorStates is missing. ` +
                `If a successful check opens or unlocks one of those passages, emit doorStates using the exact from/to room ids from the "to open" hints:\n${hints}\n` +
                `If no passage state changes this beat, omit doorStates.`
        });
        return warnings;
    }

    const hasNonMovementMechanicalContent =
        beatPlan.rolls.length > 0 ||
        (beatPlan.spellCasts?.length ?? 0) > 0 ||
        (beatPlan.defeatedEntities?.length ?? 0) > 0;
    if (hasNonMovementMechanicalContent) return warnings;

    const hints = formatBlockedExitHints(game, anchorSlot);
    warnings.push({
        code: 'door_states_missing_with_blocked_exits',
        message:
            `ROOM EXITS lists ${blocked.length} blocked closed-door passage(s), but doorStates is missing. ` +
            `If the player opens, unlocks, or forces open one of those passages this beat (even without moving yet), emit doorStates using the exact from/to room ids from the "to open" hints:\n${hints}\n` +
            `If no passage state changes this beat, omit doorStates.`
    });

    return warnings;
}

export function formatBeatPlanCorrectionBlock(warnings: BeatPlanValidationWarning[]): string {
    if (warnings.length === 0) return '';
    return (
        '\n\nCORRECTION REQUIRED (fix your JSON; output only valid JSON):\n' +
        warnings.map((w) => `- ${w.message}`).join('\n')
    );
}

export function formatBeatPlanWarningMessage(w: BeatPlanValidationWarning): string {
    return `Beat plan: ${w.code} — ${w.message}`;
}
