import type { ChatMessage, GameRecord } from '../types';
import type { BookkeepingDiff, MapUpdate } from '../bookkeeping/bookkeeping';
import { stripMovementFromMapUpdate } from '../map/stripMovementFromMapUpdate';
import { applySheetDelta } from './applySheetDelta';
import { normalizeCharacterSheet } from './sheetDefaults';
import { resolveSheetKey } from './sheetKeys';
import { shouldApplyPartyRegroupFromBookkeeping } from '../bookkeeping/partyRegroupBookkeeping';
import type { PlayerBeatPlan } from '../turn/playerBeatPlan';
import {
    applyPartyRegroup,
    regroupIfAllPartySlotsCoLocated,
    shareExplorationOnPartyRegroup
} from '../party/partyRegroup';
import { mergeVisualEntities } from '../visual/visualRegistry';
import {
    applyMapUpdate,
    ensureExplorationMap,
    hasMapUpdateContent,
    prepareExplorationMapForRender,
    slotsWitnessingThread
} from '../map/explorationMap';
import type { PlayerMovementResolutionAccepted } from '../level/resolvePlayerMovement';
import { getScenarioById } from '../scenario/scenarios';
import { applyObjectiveUpdate, ensureObjectiveProgress } from '../scenario/objectiveProgress';
import {
    applyBlueprintMapUpdate,
    hasBlueprintMapUpdateContent,
    hasBlueprintNonMovementMapContent,
    rejectUnknownDiscoverInBlueprintMode
} from '../level/applyBlueprintMapUpdate';
import { hydrateCampaignLevels, isBlueprintMode, scenarioUsesBlueprintLevels } from '../level/levelState';

export interface ApplyBookkeepingOptions {
    narrative?: string;
    playerTurns?: string;
    /** True when every player message this beat is OOC Ask */
    oocOnlyBeat?: boolean;
    /** Pre-validated player movement from beat plan / client intent */
    validatedMovement?: import('../level/resolvePlayerMovement').PlayerMovementResolution;
    /** Set when applyValidatedPlayerMovement already ran earlier in the DM turn */
    movementAlreadyApplied?: boolean;
    beatPlan?: PlayerBeatPlan;
    userBatch?: ChatMessage[];
}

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

function mergeValidatedMovementMapUpdate(
    validated: import('../level/resolvePlayerMovement').PlayerMovementResolutionAccepted,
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

function resolveMapUpdateForBookkeeping(
    game: GameRecord,
    diff: BookkeepingDiff,
    narrative: string | undefined,
    threadId: string,
    options?: ApplyBookkeepingOptions
): MapUpdate | undefined {
    if (options?.oocOnlyBeat) {
        return pickOocAllowedMapUpdate(diff.mapUpdate);
    }
    if (!game.dnd.explorationMap) return diff.mapUpdate;

    const validated = options?.validatedMovement;

    if (isBlueprintMode(game)) {
        let mapUpdate = stripMovementFromMapUpdate(diff.mapUpdate);
        return rejectUnknownDiscoverInBlueprintMode(game, mapUpdate);
    }

    if (validated?.status === 'accepted') {
        return mergeValidatedMovementMapUpdate(validated, diff.mapUpdate);
    }
    if (validated?.status === 'rejected') {
        return stripMovementFromMapUpdate(diff.mapUpdate);
    }
    return diff.mapUpdate;
}

export function applyValidatedPlayerMovement(
    game: GameRecord,
    validated: PlayerMovementResolutionAccepted,
    witnessingSlots: number[]
): void {
    const scenario = getScenarioById(game.dnd.scenarioId);
    if (!game.dnd.explorationMap) return;

    const slotKeys = witnessingSlots.map(String);
    if (isBlueprintMode(game) && hasBlueprintMapUpdateContent(validated.mapUpdate)) {
        applyBlueprintMapUpdate(game, validated.mapUpdate, slotKeys);
    } else if (hasMapUpdateContent(validated.mapUpdate)) {
        applyMapUpdate(game.dnd.explorationMap, validated.mapUpdate, witnessingSlots);
    }
    if (scenario) {
        hydrateCampaignLevels(game, scenario);
        if (game.dnd.explorationMap) {
            prepareExplorationMapForRender(game.dnd.explorationMap);
        }
    }
}

export function applyBookkeepingDiff(
    game: GameRecord,
    diff: BookkeepingDiff,
    now: number,
    threadId: string,
    options?: ApplyBookkeepingOptions
): void {
    const sheets = { ...game.dnd.sheets };
    for (const delta of diff.deltas) {
        const key = resolveSheetKey(sheets, delta.sheetId);
        if (key) {
            sheets[key] = applySheetDelta(normalizeCharacterSheet(sheets[key]!), delta);
        }
    }
    game.dnd.sheets = sheets;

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

        const mapUpdate = resolveMapUpdateForBookkeeping(
            game,
            diff,
            options?.narrative,
            threadId,
            options
        );

        if (isBlueprintMode(game)) {
            if (mapUpdate && hasBlueprintNonMovementMapContent(mapUpdate)) {
                applyBlueprintMapUpdate(game, mapUpdate, witnessingSlots.map(String));
            }
        } else if (hasMapUpdateContent(mapUpdate)) {
            const toApply =
                options?.validatedMovement?.status === 'accepted'
                    ? stripMovementFromMapUpdate(mapUpdate)
                    : mapUpdate;
            if (hasMapUpdateContent(toApply)) {
                applyMapUpdate(game.dnd.explorationMap, toApply!, witnessingSlots);
            }
        }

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

export { shareExplorationOnPartyRegroup };
