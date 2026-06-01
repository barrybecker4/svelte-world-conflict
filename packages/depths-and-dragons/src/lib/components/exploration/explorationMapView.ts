import type { MapViewForSlot } from '@dnd/game-core/map/explorationMap';

/**
 * Returns a map of locationId → display label for fast lookup during hover hit-tests.
 */
export function buildLocationLabels(
    locations: MapViewForSlot['locations']
): Map<string, string> {
    const labels = new Map<string, string>();
    for (const loc of locations) {
        labels.set(loc.id, loc.label);
    }
    return labels;
}

/**
 * Groups player names by the location they currently occupy.
 */
export function buildOccupantsByLocation(
    positions: MapViewForSlot['positions']
): Map<string, string[]> {
    const byLoc = new Map<string, string[]>();
    for (const p of positions) {
        const list = byLoc.get(p.locationId) ?? [];
        list.push(p.name);
        byLoc.set(p.locationId, list);
    }
    return byLoc;
}

/**
 * Spread overlapping player markers horizontally so multiple players in one location
 * are visible side-by-side. Markers in different locations are unchanged.
 */
export function spreadPlayerMarkersByLocation(
    playerTilePositions: MapViewForSlot['playerTilePositions'],
    positions: MapViewForSlot['positions'],
    spreadStepTiles = 0.4
): MapViewForSlot['playerTilePositions'] {
    const locationBySlot = new Map<number, string>();
    for (const p of positions) {
        locationBySlot.set(p.slot, p.locationId);
    }

    const groups = new Map<string, MapViewForSlot['playerTilePositions']>();
    for (const p of playerTilePositions) {
        const locId = locationBySlot.get(p.slot);
        if (!locId) continue;
        const list = groups.get(locId) ?? [];
        list.push(p);
        groups.set(locId, list);
    }

    const out: MapViewForSlot['playerTilePositions'] = [];
    for (const group of groups.values()) {
        group.forEach((p, i) => {
            const spread = (i - (group.length - 1) / 2) * spreadStepTiles;
            out.push({ ...p, x: p.x + spread, y: p.y });
        });
    }
    return out;
}
