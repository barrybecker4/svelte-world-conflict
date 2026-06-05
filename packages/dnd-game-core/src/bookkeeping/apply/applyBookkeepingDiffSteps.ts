import type { BookkeepingDiff } from '../schema';
import { shouldApplyPartyRegroupFromBookkeeping } from './partyRegroupBookkeeping';
import type { ChatMessage, GameRecord, Scenario } from '../../types';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';
import type { PlayerMovementResolution } from '../../level/resolvePlayerMovement';
import { applySheetDeltasFromBookkeeping } from '../../sheet/apply/applySheetDeltasFromBookkeeping';
import {
    applyPartyRegroup,
    regroupIfAllPartySlotsCoLocated
} from '../../party/partyRegroup';
import { mergeVisualEntities } from '../../visual/visualRegistry';
import {
    ensureExplorationMap,
    prepareExplorationMapForRender,
    slotsWitnessingThread
} from '../../map/explorationMap';
import { hydrateCampaignLevels, scenarioUsesBlueprintLevels } from '../../level/levelState';
import {
    applyGameMapUpdate,
    applyValidatedPlayerMovement,
    resolveGameMapUpdate
} from '../../map/applyGameMapUpdate';
import { applyObjectiveUpdate, ensureObjectiveProgress } from '../../scenario/objectiveProgress';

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

export function applyBookkeepingSheetDeltas(game: GameRecord, diff: BookkeepingDiff): void {
    applySheetDeltasFromBookkeeping(game, diff.deltas);
}

export function appendBookkeepingLogEvents(
    game: GameRecord,
    events: BookkeepingDiff['events'],
    now: number,
    threadId: string
): void {
    for (const ev of events) {
        game.dnd.log.recentEvents.push({
            t: now,
            kind: ev.kind,
            text: ev.text,
            actors: ev.actors,
            threadId
        });
    }
}

export function applyBookkeepingVisualEntities(
    game: GameRecord,
    diff: BookkeepingDiff,
    now: number,
    oocOnlyBeat?: boolean
): void {
    if (!diff.visualEntities?.length || oocOnlyBeat) return;
    game.dnd.visualRegistry = mergeVisualEntities(
        game.dnd.visualRegistry,
        diff.visualEntities,
        now
    );
}

export function ensureBookkeepingExplorationMap(
    game: GameRecord,
    scenario: Scenario | undefined
): void {
    if (!scenario || !scenarioUsesBlueprintLevels(scenario) || !game.dnd.campaignLevels) {
        ensureExplorationMap(game, scenario?.startingLocation);
    }
}

export function applyBookkeepingMapChanges(
    game: GameRecord,
    diff: BookkeepingDiff,
    threadId: string,
    options?: ApplyBookkeepingOptions
): void {
    if (!game.dnd.explorationMap) return;

    const witnessingSlots = slotsWitnessingThread(game, threadId);
    if (
        options?.validatedMovement?.status === 'accepted' &&
        !options?.movementAlreadyApplied
    ) {
        applyValidatedPlayerMovement(game, options.validatedMovement, witnessingSlots);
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

export function finalizeBookkeepingCampaignMap(
    game: GameRecord,
    scenario: Scenario | undefined
): void {
    if (!scenario) return;
    hydrateCampaignLevels(game, scenario);
    if (game.dnd.explorationMap) {
        prepareExplorationMapForRender(game.dnd.explorationMap);
    }
}

export function applyBookkeepingPartyRegroup(
    game: GameRecord,
    diff: BookkeepingDiff,
    now: number,
    options?: ApplyBookkeepingOptions
): void {
    if (shouldApplyPartyRegroupFromBookkeeping(diff, options?.beatPlan, game)) {
        applyPartyRegroup(game, now, 'The party regroups.');
        return;
    }
    if (options?.movementAlreadyApplied || (diff.mapUpdate?.move?.length ?? 0) > 0) {
        regroupIfAllPartySlotsCoLocated(game, now);
    }
}

export function applyBookkeepingObjectiveProgress(
    game: GameRecord,
    diff: BookkeepingDiff,
    scenario: Scenario | undefined
): void {
    if (!diff.objectiveUpdate) return;
    const progress = ensureObjectiveProgress(game.dnd, scenario);
    game.dnd.objectiveProgress = applyObjectiveUpdate(
        progress,
        scenario,
        diff.objectiveUpdate
    );
}
