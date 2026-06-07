import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { ensureGameParty } from '@dnd/game-core/party/partyMigration';
import { scenarioUsesBlueprintLevels } from '@dnd/game-core/level/levelState';
import {
    emptyBeatPlan,
    parsePlayerBeatPlan
} from '@dnd/game-core/turn/plan/playerBeatPlan';
import {
    applyStructuredBeatPlanPhase,
    prepareBeatPlanForServer
} from '@dnd/game-core/turn/server/applyStructuredServerBeat';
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
} from '@dnd/game-core/turn/validation/beatPlanValidation';
import { dndLog, dndWarn } from '../dndLog';
import { resolveDifficulty } from '@dnd/game-core/game/difficulty';
import { blockedClosedDoorExitsForSlot } from '@dnd/game-core/turn/doors/beatPlanDoors';
import { buildWwikBeatPlan, wwikRequestingSlot } from '@dnd/game-core/dice/wwikRoll';
import { isAnthropicRateLimitError } from '../llm/anthropicFetch';
import type { BeatPlanPhaseResult, DmTurnCtx } from './types';

const BEAT_PLAN_CORRECTION_ATTEMPTS = 2;

export async function runBeatPlanPhase(ctx: DmTurnCtx): Promise<BeatPlanPhaseResult> {
    const { gameId, host, game, userBatch, provider, presentSlots, oocOnlyBeat, oocKnowledgeBeat, blueprintMode } =
        ctx;
    let { threadId } = ctx;

    if (ctx.scenario && scenarioUsesBlueprintLevels(ctx.scenario)) {
        const { ensureCampaignLevelsState } = await import('@dnd/game-core/level/levelState');
        const memberSlots = Object.keys(game.dnd.sheets)
            .map((k) => parseInt(k, 10))
            .filter((n) => !Number.isNaN(n));
        ensureCampaignLevelsState(game, ctx.scenario, memberSlots);
    }

    let beatPlan = emptyBeatPlan();
    const beatStarted = Date.now();
    const anchorSlot = presentSlots[0];
    ensureGameParty(game);
    const partySplit = (game.dnd.party?.groups.length ?? 1) > 1;
    const hasBlockedDoorExits =
        anchorSlot != null && blockedClosedDoorExitsForSlot(game, anchorSlot).length > 0;
    const skipBeatPlanLlm =
        host.env.DND_SKIP_BEAT_PLAN === 'true' ||
        (oocOnlyBeat && !partySplit && !hasBlockedDoorExits);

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

    if (!skipBeatPlanLlm) {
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
            beatPlan = oocOnlyBeat
                ? rawPlan
                : prepareBeatPlanForServer(game, rawPlan, {
                      userBatch,
                      anchorSlot,
                      presentSlots,
                      difficulty
                  });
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
            if (isAnthropicRateLimitError(message)) {
                host.broadcastToThread(
                    gameId,
                    threadId,
                    {
                        type: 'sessionWorkerWarning',
                        message:
                            'Beat plan hit Claude rate limits — continuing with a minimal plan. Narrative may be generic this turn.'
                    },
                    game
                );
            }
            beatPlan = oocOnlyBeat
                ? beatPlan
                : prepareBeatPlanForServer(game, beatPlan, {
                      userBatch,
                      anchorSlot,
                      presentSlots
                  });
        }
    } else if (oocKnowledgeBeat) {
        const difficulty = resolveDifficulty(game.dnd);
        const slot = wwikRequestingSlot(userBatch);
        const sheet =
            slot != null ? game.dnd.sheets[String(slot)] : game.dnd.sheets[String(presentSlots[0])];
        beatPlan = sheet
            ? buildWwikBeatPlan({ userBatch, sheet, difficulty })
            : emptyBeatPlan();
    } else if (!oocOnlyBeat) {
        beatPlan = prepareBeatPlanForServer(game, beatPlan, {
            userBatch,
            anchorSlot,
            presentSlots
        });
    }

    dndLog(gameId, 'beat_plan_done', {
        ms: Date.now() - beatStarted,
        rolls: beatPlan.rolls.length,
        skipped: skipBeatPlanLlm,
        oocOnlyBeat,
        oocKnowledgeBeat,
        partySplit,
        hasBlockedDoorExits,
        threadId
    });

    const beatApply = applyStructuredBeatPlanPhase({
        game,
        beatPlan,
        userBatch,
        presentSlots,
        oocOnlyBeat,
        scenario: ctx.scenario,
        skipPrepare: true
    });
    beatPlan = beatApply.beatPlan;
    const { partyResult, doorsAppliedAtBeat } = beatApply;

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
    }

    if (doorsAppliedAtBeat) {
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

    return { done: false, threadId, beatPlan, partyResult };
}
