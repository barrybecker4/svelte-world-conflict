import { ensureCampaignLevelsState, scenarioUsesBlueprintLevels } from '../../level/levelState';
import { getScenarioById } from '../../scenario/scenarios';
import { memberSlotsFromSheets } from '../../sheet/memberSlots';
import type { ChatMessage, GameRecord, Scenario } from '../../types';
import {
    applyPartyLayoutFromPlan,
    type BeatPlanPartyResult
} from '../apply/applyPlayerBeatPlan';
import { applyBeatPlanDoorsAtBeat } from '../doors/beatPlanDoors';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import { prepareBeatPlanForServer } from './prepareBeatPlan';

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

export function applyStructuredBeatPlanPhase(
    input: StructuredBeatPlanApplyInput
): StructuredBeatPlanApplyResult {
    const { game, userBatch = [], presentSlots, oocOnlyBeat } = input;
    const anchorSlot = presentSlots[0];
    const scenario = input.scenario ?? getScenarioById(game.dnd.scenarioId);

    if (scenario && scenarioUsesBlueprintLevels(scenario)) {
        ensureCampaignLevelsState(game, scenario, memberSlotsFromSheets(game));
    }

    let beatPlan = input.skipPrepare
        ? input.beatPlan
        : prepareBeatPlanForServer(game, input.beatPlan, {
              oocOnlyBeat,
              userBatch,
              anchorSlot,
              presentSlots
          });

    const partyResult = applyPartyLayoutFromPlan(game, beatPlan, userBatch);

    const doorsAppliedAtBeat =
        !oocOnlyBeat &&
        anchorSlot != null &&
        applyBeatPlanDoorsAtBeat(game, beatPlan, presentSlots, anchorSlot);

    return { beatPlan, partyResult, doorsAppliedAtBeat };
}
