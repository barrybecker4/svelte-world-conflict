import type { ChatMessage, GameRecord } from '../types';
import type { BookkeepingDiff } from './bookkeeping';
import { applySheetDeltasFromBookkeeping } from '../sheet/applySheetDeltasFromBookkeeping';
import { shouldApplyPartyRegroupFromBookkeeping } from './partyRegroupBookkeeping';
import type { PlayerBeatPlan } from '../turn/playerBeatPlan';
import {
    applyPartyRegroup,
    regroupIfAllPartySlotsCoLocated
} from '../party/partyRegroup';
import { mergeVisualEntities } from '../visual/visualRegistry';
import {
    ensureExplorationMap,
    prepareExplorationMapForRender,
    slotsWitnessingThread
} from '../map/explorationMap';
import type { PlayerMovementResolution } from '../level/resolvePlayerMovement';
import { getScenarioById } from '../scenario/scenarios';
import { applyObjectiveUpdate, ensureObjectiveProgress } from '../scenario/objectiveProgress';
import { hydrateCampaignLevels, scenarioUsesBlueprintLevels } from '../level/levelState';
import {
    applyGameMapUpdate,
    applyValidatedPlayerMovement,
    resolveGameMapUpdate
} from '../map/applyGameMapUpdate';

export interface ApplyBookkeepingOptions {
    narrative?: string;
    playerTurns?: string;
    /** True when every player message this beat is OOC Ask */
    oocOnlyBeat?: boolean;
    /** Pre-validated player movement from beat plan / client intent */
    validatedMovement?: PlayerMovementResolution;
    /** Set when applyValidatedPlayerMovement already ran earlier in the DM turn */
    movementAlreadyApplied?: boolean;
    beatPlan?: PlayerBeatPlan;
    userBatch?: ChatMessage[];
}

export { applyValidatedPlayerMovement, pickOocAllowedMapUpdate } from '../map/applyGameMapUpdate';

export function applyBookkeepingDiff(
    game: GameRecord,
    diff: BookkeepingDiff,
    now: number,
    threadId: string,
    options?: ApplyBookkeepingOptions
): void {
    applySheetDeltasFromBookkeeping(game, diff.deltas);

    for (const ev of diff.events) {
        game.dnd.log.recentEvents.push({
            t: now,
            kind: ev.kind,
            text: ev.text,
            actors: ev.actors,
            threadId
        });
    }

    if (diff.visualEntities?.length && !options?.oocOnlyBeat) {
        game.dnd.visualRegistry = mergeVisualEntities(
            game.dnd.visualRegistry,
            diff.visualEntities,
            now
        );
    }

    const scenario = getScenarioById(game.dnd.scenarioId);
    if (!scenario || !scenarioUsesBlueprintLevels(scenario) || !game.dnd.campaignLevels) {
        ensureExplorationMap(game, scenario?.startingLocation);
    }
    if (game.dnd.explorationMap) {
        const witnessingSlots = slotsWitnessingThread(game, threadId);
        if (
            options?.validatedMovement?.status === 'accepted' &&
            !options?.movementAlreadyApplied
        ) {
            applyValidatedPlayerMovement(
                game,
                options.validatedMovement,
                witnessingSlots
            );
        }

        const mapUpdate = resolveGameMapUpdate(game, diff.mapUpdate, {
            oocOnlyBeat: options?.oocOnlyBeat,
            validatedMovement: options?.validatedMovement
        });

        applyGameMapUpdate(game, mapUpdate, witnessingSlots, {
            oocOnlyBeat: options?.oocOnlyBeat,
            validatedMovement: options?.validatedMovement,
            movementAlreadyApplied: options?.movementAlreadyApplied
        });
    }
    if (scenario) {
        hydrateCampaignLevels(game, scenario);
        if (game.dnd.explorationMap) {
            prepareExplorationMapForRender(game.dnd.explorationMap);
        }
    }

    if (shouldApplyPartyRegroupFromBookkeeping(diff, options?.beatPlan, game)) {
        applyPartyRegroup(game, now, 'The party regroups.');
    } else if (
        options?.movementAlreadyApplied ||
        (diff.mapUpdate?.move?.length ?? 0) > 0
    ) {
        regroupIfAllPartySlotsCoLocated(game, now);
    }

    if (diff.objectiveUpdate) {
        const progress = ensureObjectiveProgress(game.dnd, scenario);
        game.dnd.objectiveProgress = applyObjectiveUpdate(
            progress,
            scenario,
            diff.objectiveUpdate
        );
    }
}
