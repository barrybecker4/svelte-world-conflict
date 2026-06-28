import { describe, expect, it } from 'vitest';
import { GalacticGameStateFactory } from '$lib/game/state/GalacticGameStateFactory';
import { GalacticGameState } from '$lib/game/state/GalacticGameState';
import { BattleManager } from './BattleManager';
import type { Armada, PlayerSlot } from '$lib/game/entities/gameTypes';
import { GALACTIC_CONSTANTS } from '$lib/game/constants/gameConstants';

function createTestGameState(seed: string, neutralPlanetCount = 2): GalacticGameState {
    const playerSlots: PlayerSlot[] = [
        { slotIndex: 0, type: 'Set', name: 'Attacker' },
        { slotIndex: 1, type: 'Set', name: 'Defender' },
        { slotIndex: 2, type: 'Set', name: 'Third Party' }
    ];

    const gameState = GalacticGameStateFactory.createInitialState(
        'gc-battle-manager-test',
        playerSlots,
        {
            neutralPlanetCount,
            armadaSpeed: 100,
            gameDuration: 30,
            stateBroadcastInterval: 1000,
            neutralShipsMin: 1,
            neutralShipsMultiplierMax: 1,
            productionRate: GALACTIC_CONSTANTS.DEFAULT_PRODUCTION_RATE
        },
        seed
    );

    return gameState;
}

function assignExtraPlanetToPlayer(gameState: GalacticGameState, playerId: number): number {
    const extraPlanet = gameState.planets.find(planet => planet.ownerId === null);
    expect(extraPlanet).toBeDefined();
    gameState.setPlanetOwner(extraPlanet!.id, playerId);
    gameState.setPlanetShips(extraPlanet!.id, 1);
    return extraPlanet!.id;
}

function addArmada(
    gameState: GalacticGameState,
    ownerId: number,
    ships: number,
    destinationPlanetId: number,
    sourcePlanetId: number,
    armadaId: string
): Armada {
    const armada: Armada = {
        id: armadaId,
        ownerId,
        ships,
        sourcePlanetId,
        destinationPlanetId,
        departureTime: gameState.state.lastUpdateTime,
        arrivalTime: gameState.state.lastUpdateTime + 1000
    };
    gameState.addArmada(armada);
    return armada;
}

describe('BattleManager.handleArmadaArrivalsAtPlanet', () => {
    it('merges same-attacker hostile armadas into one battle replay', () => {
        const gameState = createTestGameState('same-attacker-merge', 0);
        const defenderPlanet = gameState.planets.find(planet => planet.ownerId === 1)!;
        gameState.setPlanetShips(defenderPlanet.id, 3);

        const attackerSource = gameState.planets.find(planet => planet.ownerId === 0)!;
        addArmada(gameState, 0, 2, defenderPlanet.id, attackerSource.id, 'armada-a');
        addArmada(gameState, 0, 3, defenderPlanet.id, attackerSource.id, 'armada-b');

        const battleManager = new BattleManager(gameState);
        battleManager.handleArmadaArrivalsAtPlanet(defenderPlanet.id, ['armada-a', 'armada-b']);

        expect(gameState.armadas).toHaveLength(0);
        expect(gameState.recentBattleReplays).toHaveLength(1);
        expect(gameState.recentBattleReplays[0].attackerInitialShips).toBe(5);
        expect(gameState.recentBattleReplays[0].defenderInitialShips).toBe(3);
    });

    it('resolves different attackers sequentially against the current owner', () => {
        const gameState = createTestGameState('different-attacker-sequence', 0);
        const defenderPlanet = gameState.planets.find(planet => planet.ownerId === 1)!;
        gameState.setPlanetShips(defenderPlanet.id, 1);

        const attackerSource = gameState.planets.find(planet => planet.ownerId === 0)!;
        const thirdPartySource = gameState.planets.find(planet => planet.ownerId === 2)!;
        addArmada(gameState, 0, 5, defenderPlanet.id, attackerSource.id, 'armada-a');
        addArmada(gameState, 2, 4, defenderPlanet.id, thirdPartySource.id, 'armada-b');

        const battleManager = new BattleManager(gameState);
        battleManager.handleArmadaArrivalsAtPlanet(defenderPlanet.id, ['armada-a', 'armada-b']);

        expect(gameState.recentBattleReplays).toHaveLength(2);
        expect(gameState.recentBattleReplays[0].attackerPlayerId).toBe(0);
        expect(gameState.recentBattleReplays[0].defenderPlayerId).toBe(1);
        expect(gameState.recentBattleReplays[1].attackerPlayerId).toBe(2);
        expect(gameState.recentBattleReplays[1].defenderPlayerId).toBe(
            gameState.recentBattleReplays[0].winnerId
        );
    });

    it('applies reinforcements before hostile battles at an owned planet', () => {
        const gameState = createTestGameState('reinforcement-before-battle');
        const defenderPlanet = gameState.planets.find(planet => planet.ownerId === 1)!;
        gameState.setPlanetShips(defenderPlanet.id, 2);
        const defenderSourcePlanetId = assignExtraPlanetToPlayer(gameState, 1);

        const attackerSource = gameState.planets.find(planet => planet.ownerId === 0)!;
        addArmada(gameState, 1, 3, defenderPlanet.id, defenderSourcePlanetId, 'armada-reinforce');
        addArmada(gameState, 0, 2, defenderPlanet.id, attackerSource.id, 'armada-attack');

        const battleManager = new BattleManager(gameState);
        battleManager.handleArmadaArrivalsAtPlanet(defenderPlanet.id, [
            'armada-reinforce',
            'armada-attack'
        ]);

        expect(gameState.recentReinforcementEvents).toHaveLength(1);
        expect(gameState.recentReinforcementEvents[0].ships).toBe(3);
        expect(gameState.recentBattleReplays).toHaveLength(1);
        expect(gameState.recentBattleReplays[0].defenderInitialShips).toBe(5);
    });

    it('merges friendly-only arrivals into one reinforcement event', () => {
        const gameState = createTestGameState('friendly-only-merge');
        const ownedPlanet = gameState.planets.find(planet => planet.ownerId === 1)!;
        gameState.setPlanetShips(ownedPlanet.id, 2);
        const sourcePlanetId = assignExtraPlanetToPlayer(gameState, 1);

        addArmada(gameState, 1, 2, ownedPlanet.id, sourcePlanetId, 'armada-a');
        addArmada(gameState, 1, 3, ownedPlanet.id, sourcePlanetId, 'armada-b');

        const battleManager = new BattleManager(gameState);
        battleManager.handleArmadaArrivalsAtPlanet(ownedPlanet.id, ['armada-a', 'armada-b']);

        expect(gameState.recentBattleReplays).toHaveLength(0);
        expect(gameState.recentReinforcementEvents).toHaveLength(1);
        expect(gameState.recentReinforcementEvents[0].ships).toBe(5);
        expect(gameState.getPlanet(ownedPlanet.id)?.ships).toBe(7);
    });
});
