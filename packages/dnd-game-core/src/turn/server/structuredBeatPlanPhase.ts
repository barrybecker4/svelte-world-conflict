import { ensureCampaignLevelsState, scenarioUsesBlueprintLevels } from '../../level/levelState';
import { getScenarioById } from '../../scenario/scenarios';
import { memberSlotsFromSheets } from '../../sheet/memberSlots';
import type { ChatMessage, GameRecord, Scenario } from '../../types';
import { applyPartyLayoutFromPlan, type BeatPlanPartyResult } from '../apply/applyPlayerBeatPlan';
import { resolveDoorLifecycle } from '../finalize/doorLifecycle';
import { finalizePlayerBeatPlan } from '../finalize/finalizePlayerBeatPlan';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

export interface StructuredBeatPlanApplyInput {
    game: GameRecord;
    beatPlan: PlayerBeatPlan;
    userBatch?: ChatMessage[];
    presentSlots: number[];
    oocOnlyBeat?: boolean;
    scenario?: Scenario;
    /** When true, beatPlan is already finalized (post-LLM); skip prepareBeatPlanForServer. */
    skipPrepare?: boolean;
}

export interface StructuredBeatPlanApplyResult {
    beatPlan: PlayerBeatPlan;
    partyResult: BeatPlanPartyResult;
    doorsAppliedAtBeat: boolean;
}

export function applyStructuredBeatPlanPhase(input: StructuredBeatPlanApplyInput): StructuredBeatPlanApplyResult {
    const { game, userBatch = [], presentSlots, oocOnlyBeat } = input;
    const anchorSlot = presentSlots[0];
    const scenario = input.scenario ?? getScenarioById(game.dnd.scenarioId);

    if (scenario && scenarioUsesBlueprintLevels(scenario)) {
        ensureCampaignLevelsState(game, scenario, memberSlotsFromSheets(game));
    }

    let beatPlan = input.skipPrepare
        ? input.beatPlan
        : finalizePlayerBeatPlan(game, input.beatPlan, {
              oocOnlyBeat,
              userBatch,
              anchorSlot,
              presentSlots
          }).plan;

    const partyResult = applyPartyLayoutFromPlan(game, beatPlan, userBatch);

    let doorsAppliedAtBeat = false;
    if (!oocOnlyBeat && anchorSlot != null) {
        const doors = resolveDoorLifecycle(game, beatPlan, {
            phase: 'beat',
            presentSlots,
            anchorSlot
        });
        doorsAppliedAtBeat = doors.doorsApplied;
    }

    return { beatPlan, partyResult, doorsAppliedAtBeat };
}
