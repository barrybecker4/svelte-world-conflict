import { bumpLastUpdateAt } from '../../src/lib/game/gameVersion';
import { scenarioUsesBlueprintLevels } from '../../src/lib/game/level/levelState';
import { applyDoorStatesFromBeatPlan } from '../../src/lib/game/turn/applyDoorStatesFromBeatPlan';
import { shouldDeferDoorApplyToMovementPhase } from '../../src/lib/game/turn/doorStateSync';
import { enrichBeatPlanWithInferredDoorStates } from '../../src/lib/game/turn/inferDoorStatesForBeatPlanMovement';
import { applyPartyLayoutFromPlan } from '../../src/lib/game/turn/applyPlayerBeatPlan';
import { mergeClientMovementIntoBeatPlan } from '../../src/lib/game/turn/clientMovementIntent';
import {
    emptyBeatPlan,
    parsePlayerBeatPlan,
    type PlayerBeatPlan
} from '../../src/lib/game/turn/playerBeatPlan';
import { saveGameWithRetry } from '../gameStateClient';
import { notifyMultiplayerGameUpdate } from '../notifyMultiplayer';
import {
    buildPlayerBeatPlanSystem,
    buildPlayerBeatPlanUser,
    PLAYER_BEAT_PLAN_SCHEMA_HINT
} from '../playerBeatPlanPrompts';
import {
    formatBeatPlanCorrectionBlock,
    formatBeatPlanWarningMessage,
    validateBeatPlan,
    type BeatPlanValidationWarning
} from '../../src/lib/game/turn/beatPlanValidation';
import { ensureCombatMechanicsInBeatPlan } from '../../src/lib/game/turn/ensureCombatMechanicsInBeatPlan';
import { dndLog, dndWarn } from '../dndLog';
import { resolveDifficulty } from '../../src/lib/game/difficulty';
import type { DmTurnState } from './types';

export type BeatPlanPhaseResult =
    | { done: true }
    | { done: false; threadId: string };

const BEAT_PLAN_CORRECTION_ATTEMPTS = 2;

export async function runBeatPlanPhase(state: DmTurnState): Promise<BeatPlanPhaseResult> {
    const { gameId, host, game, userBatch, provider, presentSlots, oocOnlyBeat, blueprintMode } =
        state;
    let { threadId } = state;

    if (state.scenario && scenarioUsesBlueprintLevels(state.scenario)) {
        const { ensureCampaignLevelsState } = await import('../../src/lib/game/level/levelState');
        const memberSlots = Object.keys(game.dnd.sheets)
            .map((k) => parseInt(k, 10))
            .filter((n) => !Number.isNaN(n));
        ensureCampaignLevelsState(game, state.scenario, memberSlots);
    }

    let beatPlan = emptyBeatPlan();
    const beatStarted = Date.now();
    const anchorSlot = presentSlots[0];

    function finalizeBeatPlan(plan: PlayerBeatPlan): PlayerBeatPlan {
        if (oocOnlyBeat) return plan;
        let next = mergeClientMovementIntoBeatPlan(plan, userBatch);
        if (anchorSlot != null) {
            next = enrichBeatPlanWithInferredDoorStates(game, next, anchorSlot);
        }
        return next;
    }

    function applyCombatMechanics(plan: PlayerBeatPlan): PlayerBeatPlan {
        if (oocOnlyBeat || anchorSlot == null) return plan;
        const difficulty = resolveDifficulty(game.dnd);
        const result = ensureCombatMechanicsInBeatPlan(
            game,
            plan,
            anchorSlot,
            difficulty,
            presentSlots
        );
        if (result.injectedEnemyAttacks > 0) {
            dndLog(gameId, 'combat_mechanics_ensured', {
                injectedEnemyAttacks: result.injectedEnemyAttacks,
                threadId
            });
        }
        return result.plan;
    }

    function broadcastBeatPlanWarnings(warnings: BeatPlanValidationWarning[]): void {
        for (const w of warnings) {
            dndWarn(gameId, 'beat_plan_validation', { code: w.code, threadId });
            host.broadcastToThread(
                gameId,
                threadId,
                { type: 'sessionWorkerWarning', message: formatBeatPlanWarningMessage(w) },
                game
            );
        }
    }

    if (!oocOnlyBeat && host.env.DND_SKIP_BEAT_PLAN !== 'true') {
        const difficulty = resolveDifficulty(game.dnd);
        const beatPlanSystem = buildPlayerBeatPlanSystem({ blueprintMode, oocOnlyBeat, difficulty });
        const beatPlanUser = buildPlayerBeatPlanUser(game, userBatch, presentSlots, threadId);
        try {
            const parsed = await provider.generateStructured({
                system: beatPlanSystem,
                user: beatPlanUser,
                schemaHint: PLAYER_BEAT_PLAN_SCHEMA_HINT,
                parse: parsePlayerBeatPlan
            });
            let rawPlan = parsed ?? emptyBeatPlan();
            if (anchorSlot != null) {
                for (let attempt = 0; attempt < BEAT_PLAN_CORRECTION_ATTEMPTS; attempt++) {
                    const warnings = validateBeatPlan(game, rawPlan, anchorSlot, {
                        difficulty,
                        userBatch
                    });
                    if (warnings.length === 0) break;
                    dndWarn(gameId, 'beat_plan_validation', {
                        codes: warnings.map((w) => w.code),
                        threadId,
                        attempt
                    });
                    if (attempt + 1 >= BEAT_PLAN_CORRECTION_ATTEMPTS) {
                        broadcastBeatPlanWarnings(warnings);
                        break;
                    }
                    const corrected = await provider.generateStructured({
                        system: beatPlanSystem,
                        user: beatPlanUser + formatBeatPlanCorrectionBlock(warnings),
                        schemaHint: PLAYER_BEAT_PLAN_SCHEMA_HINT,
                        parse: parsePlayerBeatPlan
                    });
                    if (corrected) rawPlan = corrected;
                }
            }
            beatPlan = finalizeBeatPlan(rawPlan);
            if (anchorSlot != null) {
                const finalWarnings = validateBeatPlan(game, beatPlan, anchorSlot, {
                    difficulty,
                    userBatch
                });
                if (finalWarnings.length > 0) {
                    dndWarn(gameId, 'beat_plan_validation_final', {
                        codes: finalWarnings.map((w) => w.code),
                        threadId
                    });
                    broadcastBeatPlanWarnings(finalWarnings);
                }
            }
        } catch (e) {
            const message = e instanceof Error ? e.message : 'Player beat plan failed';
            dndWarn(gameId, 'beat_plan_failed', {
                error: message,
                threadId,
                provider: provider.name
            });
            beatPlan = finalizeBeatPlan(beatPlan);
        }
    } else if (!oocOnlyBeat) {
        beatPlan = finalizeBeatPlan(beatPlan);
    }

    if (!oocOnlyBeat) {
        beatPlan = applyCombatMechanics(beatPlan);
    }

    dndLog(gameId, 'beat_plan_done', {
        ms: Date.now() - beatStarted,
        rolls: beatPlan.rolls.length,
        skipped: oocOnlyBeat || host.env.DND_SKIP_BEAT_PLAN === 'true',
        threadId
    });
    state.beatPlan = beatPlan;

    const partyResult = applyPartyLayoutFromPlan(game, beatPlan, userBatch);
    state.partyResult = partyResult;
    if (partyResult.changed) {
        dndLog(gameId, 'beat_plan_party_change', {
            regrouped: partyResult.regrouped,
            splitGroups: partyResult.split?.groups.length ?? 0,
            threadId
        });
        try {
            await saveGameWithRetry(host.env, game);
            host.rememberGame(game);
            host.broadcastGameUpdate(gameId, game, {
                type: 'gameUpdate',
                gameState: game,
                timestamp: Date.now()
            });
            void notifyMultiplayerGameUpdate(host.env, game);
        } catch (e) {
            dndWarn(gameId, 'beat_plan_party_save_failed', {
                error: e instanceof Error ? e.message : String(e),
                threadId
            });
        }
    }

    if (partyResult.followUpTurns.length > 0) {
        for (const turn of partyResult.followUpTurns) {
            await host.runDmTurn(gameId, turn.threadId, turn.messages, game);
        }
        return { done: true };
    }

    if (partyResult.regrouped && game.dnd.party) {
        threadId = game.dnd.party.groups[0]!.threadId;
        state.threadId = threadId;
    }

    const deferDoors =
        anchorSlot != null &&
        shouldDeferDoorApplyToMovementPhase(game, beatPlan, anchorSlot);
    if (!oocOnlyBeat && !deferDoors && applyDoorStatesFromBeatPlan(game, beatPlan, presentSlots)) {
        dndLog(gameId, 'door_states_applied_from_beat_plan', {
            threadId,
            count: beatPlan.doorStates?.length ?? 0
        });
        bumpLastUpdateAt(game);
        try {
            await saveGameWithRetry(host.env, game);
            host.rememberGame(game);
            host.broadcastGameUpdate(gameId, game, {
                type: 'gameUpdate',
                gameState: game,
                timestamp: Date.now()
            });
        } catch (e) {
            dndWarn(gameId, 'door_states_beat_plan_save_failed', {
                error: e instanceof Error ? e.message : String(e),
                threadId
            });
        }
    }

    return { done: false, threadId };
}
