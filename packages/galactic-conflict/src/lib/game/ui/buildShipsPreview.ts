export type BuildShipsPreview = {
    shipsBefore: number;
    shipsAfter: number;
    resourcesBefore: number;
    resourcesAfter: number;
    totalCost: number;
};

export function projectBuildShips(
    shipsOnPlanet: number,
    playerResources: number,
    shipCount: number,
    shipCost: number
): BuildShipsPreview {
    const totalCost = shipCount * shipCost;
    return {
        shipsBefore: shipsOnPlanet,
        shipsAfter: shipsOnPlanet + shipCount,
        resourcesBefore: Math.floor(playerResources),
        resourcesAfter: Math.floor(playerResources) - totalCost,
        totalCost
    };
}

/**
 * Snapshot of ships/resources for the Build Ships dialog.
 * Freeze after the player confirms so live game-state updates (API/WS refetch)
 * cannot reproject an already-applied build and flash nonsense numbers.
 */
export function createBuildShipsPreviewSource(initial: { ships: number; resources: number }) {
    let ships = initial.ships;
    let resources = initial.resources;
    let frozen = false;

    return {
        sync(next: { ships: number; resources: number }) {
            if (frozen) return;
            ships = next.ships;
            resources = next.resources;
        },
        freeze() {
            frozen = true;
        },
        get ships() {
            return ships;
        },
        get resources() {
            return resources;
        },
        get frozen() {
            return frozen;
        }
    };
}
