import { createArmada } from '#lib/game/entities/Armada.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { GalacticGameState } from '#lib/game/state/GalacticGameState.js';
import type { GalacticConflictAction } from './types';

export function applySendArmada(
    gameState: GalacticGameState,
    action: Extract<GalacticConflictAction, { type: 'sendArmada' }>
): void {
    const sourcePlanet = gameState.getPlanet(action.sourcePlanetId);
    const destinationPlanet = gameState.getPlanet(action.destinationPlanetId);

    if (!sourcePlanet) {
        throw new Error('Source planet not found');
    }
    if (!destinationPlanet) {
        throw new Error('Destination planet not found');
    }
    if (sourcePlanet.id === destinationPlanet.id) {
        throw new Error('Source and destination must be different');
    }
    if (sourcePlanet.ownerId !== action.slotIndex) {
        throw new Error('You do not own the source planet');
    }
    if (sourcePlanet.ships < action.shipCount) {
        throw new Error(
            `Not enough ships on source planet. Tried to send ${action.shipCount}, but only ${sourcePlanet.ships} available.`
        );
    }

    gameState.setPlanetShips(action.sourcePlanetId, sourcePlanet.ships - action.shipCount);

    const armada = createArmada(
        action.slotIndex,
        action.shipCount,
        sourcePlanet,
        destinationPlanet,
        gameState.armadaSpeed,
        action.departureTime
    );
    armada.id = action.armadaId;
    gameState.addArmada(armada);
}

export function applyBuildShips(
    gameState: GalacticGameState,
    action: Extract<GalacticConflictAction, { type: 'buildShips' }>
): void {
    const planet = gameState.getPlanet(action.planetId);

    if (!planet) {
        throw new Error('Planet not found');
    }
    if (planet.ownerId !== action.slotIndex) {
        throw new Error('You do not own this planet');
    }

    const totalCost = action.shipCount * GALACTIC_CONSTANTS.SHIP_COST;
    const playerResources = gameState.getPlayerResources(action.slotIndex);
    if (playerResources < totalCost) {
        throw new Error(
            `Not enough resources to build ${action.shipCount} ships. Need ${totalCost}, have ${Math.floor(playerResources)}.`
        );
    }

    gameState.spendPlayerResources(action.slotIndex, totalCost);
    gameState.addPlanetShips(action.planetId, action.shipCount);
}

export function applyResign(
    gameState: GalacticGameState,
    action: Extract<GalacticConflictAction, { type: 'resign' }>
): void {
    const player = gameState.getPlayer(action.slotIndex);
    if (!player) {
        throw new Error('Player not found');
    }
    if (gameState.isPlayerEliminated(action.slotIndex)) {
        throw new Error('Player is already eliminated');
    }

    gameState.eliminatePlayer(action.slotIndex);

    const playerPlanets = gameState.getPlanetsOwnedBy(action.slotIndex);
    for (const planet of playerPlanets) {
        gameState.setPlanetOwner(planet.id, null);
    }

    const playerArmadas = gameState.getArmadasForPlayer(action.slotIndex);
    for (const armada of playerArmadas) {
        gameState.removeArmada(armada.id);
    }

    const activePlayers = gameState.players.filter(p => !gameState.isPlayerEliminated(p.slotIndex));

    if (activePlayers.length <= 1 && !gameState.isGameComplete()) {
        gameState.state.status = 'COMPLETED';
        gameState.endResult = activePlayers.length === 1 ? activePlayers[0] : 'DRAWN_GAME';
    }
}
