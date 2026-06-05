import type { ExplorationMap, MapLocation } from './types';
import type { GameRecord, Scenario } from '../types';
import { regionAppearanceForDiscover } from './render/mapRegionAppearance';
import {
    backfillLocationLevels,
    backfillExploredBacktrack,
    ensureStartingMapLevel,
    reconcileLocationLevels
} from './core/levels/mapLevels';
import { getScenarioById } from '../scenario/scenarios';
import {
    carveRegionForLocation,
    createEmptyGrid,
    ensureMapHasGrid
} from './explorationMapGrid';

export function createExplorationMap(
    memberSlots: number[],
    starting?: Scenario['startingLocation'],
    seedText?: string
): ExplorationMap | undefined {
    if (!starting) return undefined;
    const loc: MapLocation = {
        id: starting.id,
        label: starting.label,
        x: starting.x ?? 0,
        y: starting.y ?? 0
    };
    const exploredBySlot: Record<string, string[]> = {};
    const positions: Record<string, string> = {};
    for (const slot of memberSlots) {
        const key = String(slot);
        exploredBySlot[key] = [loc.id];
        positions[key] = loc.id;
    }
    const map: ExplorationMap = {
        locations: { [loc.id]: loc },
        connections: [],
        positions,
        exploredBySlot,
        grid: createEmptyGrid(),
        regions: {}
    };
    const appearance =
        starting.appearance ??
        regionAppearanceForDiscover(starting.label, seedText ?? starting.label);
    if (appearance !== 'dungeon') {
        map.regionAppearance = { [loc.id]: appearance };
    }
    carveRegionForLocation(map, loc.id);
    ensureStartingMapLevel(map, loc.id);
    return map;
}

export function ensureExplorationMap(game: GameRecord, starting?: Scenario['startingLocation']): void {
    if (!game.dnd.explorationMap) {
        const slots = Object.keys(game.dnd.sheets)
            .map((k) => parseInt(k, 10))
            .filter((n) => !Number.isNaN(n));
        const scenario = getScenarioById(game.dnd.scenarioId);
        const seedText = scenario?.openingNarration;
        const map = createExplorationMap(
            slots,
            starting ?? scenario?.startingLocation,
            seedText
        );
        if (map) game.dnd.explorationMap = map;
        return;
    }
    backfillLocationLevels(game.dnd.explorationMap);
    reconcileLocationLevels(game.dnd.explorationMap);
    ensureMapHasGrid(game.dnd.explorationMap);
}

/** Normalize map levels and grid once before render or persistence — not during view reads. */
export function prepareExplorationMapForRender(map: ExplorationMap): void {
    if (map.blueprintLevelId) {
        backfillExploredBacktrack(map);
        ensureMapHasGrid(map);
        return;
    }
    backfillLocationLevels(map);
    reconcileLocationLevels(map);
    backfillExploredBacktrack(map);
    ensureMapHasGrid(map);
}

export {
    GRID_STEP,
    MIN_NODE_DISTANCE,
    computeMapBounds,
    separateOverlappingLocations,
    type MapBounds
} from './core/explorationMapLayout';
export {
    applyMapUpdate,
    hasMapUpdateContent,
    shareExplorationAmongSlots,
    exploredLocationIdsForSlot,
    visibleConnectionsForSlot,
    slotsWitnessingThread
} from './core/explorationMapUpdates';
export { buildMapViewForSlot, type MapViewForSlot } from './view/explorationMapView';
