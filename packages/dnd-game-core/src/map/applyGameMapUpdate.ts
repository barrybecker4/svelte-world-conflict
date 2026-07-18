import type { MapUpdate } from '../bookkeeping/schema';
import type { GameRecord } from '../types';
import type { PlayerMovementResolution, PlayerMovementResolutionAccepted } from '../level/resolvePlayerMovement';
import { hydrateCampaignLevels, isBlueprintMode } from '../level/levelState';
import { getScenarioById } from '../scenario/scenarios';
import { prepareExplorationMapForRender } from './explorationMap';
import {
    applyBlueprintMapUpdate,
    hasBlueprintMapUpdateContent,
    hasBlueprintNonMovementMapContent,
    rejectUnknownDiscoverInBlueprintMode
} from '../level/runtime/applyBlueprintMapUpdate';
import { applyMapUpdate, hasMapUpdateContent } from './core/explorationMapUpdates';
import { stripMovementFromMapUpdate } from './core/stripMovementFromMapUpdate';
import { autoFollowAfterPcMove } from '../party/followTravelers';

/** Map fields allowed on OOC-only beats (corrections, not travel/discovery). */
export function pickOocAllowedMapUpdate(mapUpdate: MapUpdate | undefined): MapUpdate | undefined {
    if (!mapUpdate) return undefined;
    const entityStates = mapUpdate.entityStates;
    const doorStates = mapUpdate.doorStates;
    if (!entityStates?.length && !doorStates?.length) return undefined;
    return {
        ...(entityStates?.length ? { entityStates } : {}),
        ...(doorStates?.length ? { doorStates } : {})
    };
}

export type GameMapUpdatePhase = 'movement' | 'bookkeeping';

export interface ResolveGameMapUpdateOptions {
    oocOnlyBeat?: boolean;
    validatedMovement?: PlayerMovementResolution;
}

export interface ApplyGameMapUpdateOptions extends ResolveGameMapUpdateOptions {
    /** Set when validated movement already ran earlier in the DM turn */
    movementAlreadyApplied?: boolean;
}

function mergeValidatedMovementMapUpdate(
    validated: PlayerMovementResolutionAccepted,
    bookkeeping?: MapUpdate
): MapUpdate {
    return {
        reveal: validated.mapUpdate.reveal,
        move: validated.mapUpdate.move,
        levelTransition: validated.mapUpdate.levelTransition,
        doorStates: bookkeeping?.doorStates,
        present: bookkeeping?.present,
        clearPresent: bookkeeping?.clearPresent,
        landmarks: bookkeeping?.landmarks,
        entityStates: bookkeeping?.entityStates,
        discover: undefined
    };
}

/** Normalize a mapUpdate from Bookkeeping diff before apply (OOC, Blueprint, validated movement). */
export function resolveGameMapUpdate(
    game: GameRecord,
    mapUpdate: MapUpdate | undefined,
    options?: ResolveGameMapUpdateOptions
): MapUpdate | undefined {
    if (options?.oocOnlyBeat) {
        return pickOocAllowedMapUpdate(mapUpdate);
    }
    if (!game.dnd.explorationMap) return mapUpdate;

    const validated = options?.validatedMovement;

    if (isBlueprintMode(game)) {
        const stripped = stripMovementFromMapUpdate(mapUpdate);
        return rejectUnknownDiscoverInBlueprintMode(game, stripped);
    }

    if (validated?.status === 'accepted') {
        return mergeValidatedMovementMapUpdate(validated, mapUpdate);
    }
    if (validated?.status === 'rejected') {
        return stripMovementFromMapUpdate(mapUpdate);
    }
    return mapUpdate;
}

/** Whether mapUpdate has applyable content for the current Scenario map mode. */
export function hasGameMapUpdateContent(
    game: GameRecord,
    mapUpdate: MapUpdate | undefined,
    phase: GameMapUpdatePhase
): boolean {
    if (!mapUpdate) return false;
    if (isBlueprintMode(game)) {
        return phase === 'movement'
            ? hasBlueprintMapUpdateContent(mapUpdate)
            : hasBlueprintNonMovementMapContent(mapUpdate);
    }
    return hasMapUpdateContent(mapUpdate);
}

/** Apply Bookkeeping diff map fields after resolveGameMapUpdate. */
export function applyGameMapUpdate(
    game: GameRecord,
    mapUpdate: MapUpdate | undefined,
    witnessingSlots: number[],
    options?: ApplyGameMapUpdateOptions
): void {
    if (!game.dnd.explorationMap || !mapUpdate) return;

    const slotKeys = witnessingSlots.map(String);

    if (isBlueprintMode(game)) {
        if (hasBlueprintNonMovementMapContent(mapUpdate)) {
            applyBlueprintMapUpdate(game, mapUpdate, slotKeys);
        }
        return;
    }

    let toApply = mapUpdate;
    if (options?.validatedMovement?.status === 'accepted' && options.movementAlreadyApplied) {
        toApply = stripMovementFromMapUpdate(mapUpdate) ?? {};
    }
    if (hasMapUpdateContent(toApply)) {
        applyMapUpdate(game.dnd.explorationMap, toApply, witnessingSlots);
    }
}

/** Apply validated Player beat plan movement (movement phase). */
export function applyValidatedPlayerMovement(
    game: GameRecord,
    validated: PlayerMovementResolutionAccepted,
    witnessingSlots: number[]
): void {
    const scenario = getScenarioById(game.dnd.scenarioId);
    if (!game.dnd.explorationMap) return;
    if (!hasGameMapUpdateContent(game, validated.mapUpdate, 'movement')) return;

    const slotKeys = witnessingSlots.map(String);
    if (isBlueprintMode(game)) {
        applyBlueprintMapUpdate(game, validated.mapUpdate, slotKeys);
    } else {
        applyMapUpdate(game.dnd.explorationMap, validated.mapUpdate, witnessingSlots);
    }
    if (scenario) {
        hydrateCampaignLevels(game, scenario);
        if (game.dnd.explorationMap) {
            prepareExplorationMapForRender(game.dnd.explorationMap);
        }
    }
    const dest = validated.mapUpdate.move?.[0]?.locationId?.trim();
    if (dest) {
        autoFollowAfterPcMove(game, witnessingSlots, dest);
    }
}
