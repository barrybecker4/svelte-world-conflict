import type { BookkeepingDiff } from '../schema';
import { shouldApplyPartyRegroupFromBookkeeping } from './partyRegroupBookkeeping';
import type { ChatMessage, GameRecord, Scenario } from '../../types';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';
import type { PlayerMovementResolution } from '../../level/resolvePlayerMovement';
import { applySheetDeltasFromBookkeeping } from '../../sheet/apply/applySheetDeltasFromBookkeeping';
import { applyPartyRegroup, regroupIfAllPartySlotsCoLocated } from '../../party/partyRegroup';
import { mergeVisualEntities } from '../../visual/visualRegistry';
import { ensureExplorationMap, prepareExplorationMapForRender, slotsWitnessingThread } from '../../map/explorationMap';
import { hydrateCampaignLevels, scenarioUsesBlueprintLevels } from '../../level/levelState';
import { applyGameMapUpdate, applyValidatedPlayerMovement, resolveGameMapUpdate } from '../../map/applyGameMapUpdate';
import { applyObjectiveUpdate, ensureObjectiveProgress } from '../../scenario/objectiveProgress';
import { applyCompanionUpdate } from '../../companion/applyCompanionUpdate';
import { applyForceUpdate } from '../../force/applyForceUpdate';
import {
    autoFollowAfterPcMove,
    followGroupIdForSlots,
    autoFollowTravelersForGroup
} from '../../party/followTravelers';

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
    game.dnd.visualRegistry = mergeVisualEntities(game.dnd.visualRegistry, diff.visualEntities, now);
}

export function ensureBookkeepingExplorationMap(game: GameRecord, scenario: Scenario | undefined): void {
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
    if (options?.validatedMovement?.status === 'accepted' && !options?.movementAlreadyApplied) {
        applyValidatedPlayerMovement(game, options.validatedMovement, witnessingSlots);
        const dest = options.validatedMovement.mapUpdate.move?.[0]?.locationId;
        if (dest) {
            autoFollowAfterPcMove(game, witnessingSlots, dest);
        }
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

    // Freeform / bookkeeping moves: follow to any destination in mapUpdate.move
    const moveDest = mapUpdate?.move?.find(m => m.locationId.trim())?.locationId?.trim();
    if (moveDest && options?.validatedMovement?.status !== 'accepted') {
        const moveSlots = (mapUpdate?.move ?? [])
            .map(m => parseInt(m.slot, 10))
            .filter(n => !Number.isNaN(n));
        if (moveSlots.length) {
            autoFollowAfterPcMove(game, moveSlots, moveDest);
        } else {
            autoFollowTravelersForGroup(game, followGroupIdForSlots(game, witnessingSlots), moveDest);
        }
    }
}

export function finalizeBookkeepingCampaignMap(game: GameRecord, scenario: Scenario | undefined): void {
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

export function applyBookkeepingCompanionsAndForces(
    game: GameRecord,
    diff: BookkeepingDiff,
    threadId: string
): void {
    applyCompanionUpdate(game, diff.companionUpdate, threadId);
    applyForceUpdate(game, diff.forceUpdate, threadId);

    // Place newly recruited travelers with their follow group if PCs have a map position.
    const map = game.dnd.explorationMap;
    if (!map) return;
    const groupId = followGroupIdForSlots(
        game,
        slotsWitnessingThread(game, threadId)
    );
    const anchorSlot = slotsWitnessingThread(game, threadId)[0];
    const loc =
        anchorSlot != null ? map.positions[String(anchorSlot)]?.trim() : undefined;
    if (loc) {
        autoFollowTravelersForGroup(game, groupId, loc);
    }
}

export function applyBookkeepingObjectiveProgress(
    game: GameRecord,
    diff: BookkeepingDiff,
    scenario: Scenario | undefined
): void {
    if (!diff.objectiveUpdate) return;
    const progress = ensureObjectiveProgress(game.dnd, scenario);
    game.dnd.objectiveProgress = applyObjectiveUpdate(progress, scenario, diff.objectiveUpdate);
}
