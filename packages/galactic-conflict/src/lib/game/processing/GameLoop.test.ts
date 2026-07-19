import { describe, expect, it } from 'vitest';
import { GalacticGameStateFactory } from '$lib/game/state/GalacticGameStateFactory';
import { GalacticGameState } from '$lib/game/state/GalacticGameState';
import { processGameState } from './GameLoop';
import type { Armada, PlayerSlot } from '$lib/game/entities/gameTypes';
import { GALACTIC_CONSTANTS } from '$lib/game/constants/gameConstants';

function createTestGameState(seed: string, neutralPlanetCount = 2): GalacticGameState {
    const playerSlots: PlayerSlot[] = [
        { slotIndex: 0, type: 'Set', name: 'Attacker' },
        { slotIndex: 1, type: 'Set', name: 'Defender' },
        { slotIndex: 2, type: 'Set', name: 'Third Party' }
    ];

    return GalacticGameStateFactory.createInitialState(
        'gc-gameloop-test',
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
    armadaId: string,
    times: { departureTime: number; arrivalTime: number }
): Armada {
    const armada: Armada = {
        id: armadaId,
        ownerId,
        ships,
        sourcePlanetId,
        destinationPlanetId,
        departureTime: times.departureTime,
        arrivalTime: times.arrivalTime
    };
    gameState.addArmada(armada);
    return armada;
}

describe('processGameState armada arrivals', () => {
    it('leaves armadas that have not arrived yet', () => {
        const gameState = createTestGameState('not-arrived', 0);
        const defenderPlanet = gameState.planets.find(p => p.ownerId === 1)!;
        const attackerSource = gameState.planets.find(p => p.ownerId === 0)!;
        const t0 = gameState.state.lastUpdateTime;

        addArmada(gameState, 0, 5, defenderPlanet.id, attackerSource.id, 'armada-late', {
            departureTime: t0,
            arrivalTime: t0 + 5000
        });

        processGameState(gameState, t0 + 1000);

        expect(gameState.getArmada('armada-late')).toBeDefined();
        expect(gameState.recentBattleReplays).toHaveLength(0);
        expect(defenderPlanet.ownerId).toBe(1);
    });

    it('processes armadas once currentTime reaches arrivalTime', () => {
        const gameState = createTestGameState('arrived', 0);
        const defenderPlanet = gameState.planets.find(p => p.ownerId === 1)!;
        gameState.setPlanetShips(defenderPlanet.id, 1);
        const attackerSource = gameState.planets.find(p => p.ownerId === 0)!;
        const t0 = gameState.state.lastUpdateTime;

        addArmada(gameState, 0, 20, defenderPlanet.id, attackerSource.id, 'armada-arrive', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });

        processGameState(gameState, t0 + 1000);

        expect(gameState.getArmada('armada-arrive')).toBeUndefined();
        expect(gameState.recentBattleReplays.length + gameState.recentConquestEvents.length).toBeGreaterThan(0);
        expect(gameState.getPlanet(defenderPlanet.id)?.ownerId).toBe(0);
    });

    it('skips armadas with insufficient time in transit even if arrivalTime is past', () => {
        const gameState = createTestGameState('min-travel', 0);
        const defenderPlanet = gameState.planets.find(p => p.ownerId === 1)!;
        const attackerSource = gameState.planets.find(p => p.ownerId === 0)!;
        const now = gameState.state.lastUpdateTime + 10_000;

        addArmada(gameState, 0, 5, defenderPlanet.id, attackerSource.id, 'armada-skew', {
            departureTime: now - 200,
            arrivalTime: now - 100
        });

        processGameState(gameState, now);

        expect(gameState.getArmada('armada-skew')).toBeDefined();
        expect(gameState.recentBattleReplays).toHaveLength(0);
    });

    it('merges same-attacker hostile armadas arriving in one tick into one battle', () => {
        const gameState = createTestGameState('same-tick-merge', 0);
        const defenderPlanet = gameState.planets.find(p => p.ownerId === 1)!;
        gameState.setPlanetShips(defenderPlanet.id, 3);
        const attackerSource = gameState.planets.find(p => p.ownerId === 0)!;
        const t0 = gameState.state.lastUpdateTime;

        addArmada(gameState, 0, 2, defenderPlanet.id, attackerSource.id, 'armada-a', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });
        addArmada(gameState, 0, 3, defenderPlanet.id, attackerSource.id, 'armada-b', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });

        processGameState(gameState, t0 + 1000);

        expect(gameState.armadas).toHaveLength(0);
        expect(gameState.recentBattleReplays).toHaveLength(1);
        expect(gameState.recentBattleReplays[0].attackerInitialShips).toBe(5);
        expect(gameState.recentBattleReplays[0].defenderInitialShips).toBe(3);
    });

    it('applies same-tick reinforcements before hostile battle', () => {
        const gameState = createTestGameState('reinforce-before-battle');
        const defenderPlanet = gameState.planets.find(p => p.ownerId === 1)!;
        gameState.setPlanetShips(defenderPlanet.id, 2);
        const defenderSourceId = assignExtraPlanetToPlayer(gameState, 1);
        const attackerSource = gameState.planets.find(p => p.ownerId === 0)!;
        const t0 = gameState.state.lastUpdateTime;

        addArmada(gameState, 1, 3, defenderPlanet.id, defenderSourceId, 'armada-reinforce', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });
        addArmada(gameState, 0, 2, defenderPlanet.id, attackerSource.id, 'armada-attack', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });

        processGameState(gameState, t0 + 1000);

        expect(gameState.recentReinforcementEvents).toHaveLength(1);
        expect(gameState.recentReinforcementEvents[0].ships).toBe(3);
        expect(gameState.recentBattleReplays).toHaveLength(1);
        expect(gameState.recentBattleReplays[0].defenderInitialShips).toBe(5);
    });

    it('reinforces on a later tick after conquest instead of re-battling', () => {
        const gameState = createTestGameState('cross-tick-reinforce');
        const defenderPlanet = gameState.planets.find(p => p.ownerId === 1)!;
        gameState.setPlanetShips(defenderPlanet.id, 1);
        const attackerSource = gameState.planets.find(p => p.ownerId === 0)!;
        const attackerExtraId = assignExtraPlanetToPlayer(gameState, 0);
        gameState.setPlanetShips(attackerExtraId, 50);
        const t0 = gameState.state.lastUpdateTime;

        addArmada(gameState, 0, 30, defenderPlanet.id, attackerSource.id, 'wave-1', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });

        processGameState(gameState, t0 + 1000);

        expect(gameState.getPlanet(defenderPlanet.id)?.ownerId).toBe(0);
        const shipsAfterConquest = gameState.getPlanet(defenderPlanet.id)!.ships;
        expect(gameState.recentBattleReplays.length + gameState.recentConquestEvents.length).toBeGreaterThan(0);

        gameState.clearBattleReplays();
        gameState.clearConquestEvents();
        gameState.clearReinforcementEvents();

        addArmada(gameState, 0, 10, defenderPlanet.id, attackerExtraId, 'wave-2', {
            departureTime: t0 + 1000,
            arrivalTime: t0 + 3000
        });

        processGameState(gameState, t0 + 3000);

        expect(gameState.recentBattleReplays).toHaveLength(0);
        expect(gameState.recentReinforcementEvents).toHaveLength(1);
        expect(gameState.recentReinforcementEvents[0].ships).toBe(10);
        expect(gameState.getPlanet(defenderPlanet.id)?.ships).toBe(shipsAfterConquest + 10);
        expect(gameState.getPlanet(defenderPlanet.id)?.ownerId).toBe(0);
    });

    it('battles again on a later tick when the first attack failed', () => {
        const gameState = createTestGameState('cross-tick-retry');
        const defenderPlanet = gameState.planets.find(p => p.ownerId === 1)!;
        gameState.setPlanetShips(defenderPlanet.id, 50);
        const attackerSource = gameState.planets.find(p => p.ownerId === 0)!;
        const attackerExtraId = assignExtraPlanetToPlayer(gameState, 0);
        gameState.setPlanetShips(attackerExtraId, 50);
        const t0 = gameState.state.lastUpdateTime;

        addArmada(gameState, 0, 1, defenderPlanet.id, attackerSource.id, 'wave-fail', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });

        processGameState(gameState, t0 + 1000);

        expect(gameState.getPlanet(defenderPlanet.id)?.ownerId).toBe(1);
        expect(gameState.recentBattleReplays).toHaveLength(1);
        const defenderShipsAfter = gameState.getPlanet(defenderPlanet.id)!.ships;

        gameState.clearBattleReplays();

        addArmada(gameState, 0, 5, defenderPlanet.id, attackerExtraId, 'wave-retry', {
            departureTime: t0 + 1000,
            arrivalTime: t0 + 3000
        });

        processGameState(gameState, t0 + 3000);

        expect(gameState.recentReinforcementEvents).toHaveLength(0);
        expect(gameState.recentBattleReplays).toHaveLength(1);
        expect(gameState.recentBattleReplays[0].defenderInitialShips).toBe(defenderShipsAfter);
        expect(gameState.recentBattleReplays[0].attackerInitialShips).toBe(5);
    });

    it('conquers undefended planets without a battle replay', () => {
        const gameState = createTestGameState('undefended', 0);
        const defenderPlanet = gameState.planets.find(p => p.ownerId === 1)!;
        gameState.setPlanetShips(defenderPlanet.id, 0);
        const attackerSource = gameState.planets.find(p => p.ownerId === 0)!;
        const t0 = gameState.state.lastUpdateTime;

        addArmada(gameState, 0, 7, defenderPlanet.id, attackerSource.id, 'armada-empty', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });

        processGameState(gameState, t0 + 1000);

        expect(gameState.recentBattleReplays).toHaveLength(0);
        expect(gameState.recentConquestEvents).toHaveLength(1);
        expect(gameState.getPlanet(defenderPlanet.id)?.ownerId).toBe(0);
        expect(gameState.getPlanet(defenderPlanet.id)?.ships).toBe(7);
    });

    it('resolves arrivals at different planets independently in one tick', () => {
        const gameState = createTestGameState('multi-planet', 0);
        const planetA = gameState.planets.find(p => p.ownerId === 1)!;
        const planetB = gameState.planets.find(p => p.ownerId === 2)!;
        gameState.setPlanetShips(planetA.id, 1);
        gameState.setPlanetShips(planetB.id, 1);
        const attackerSource = gameState.planets.find(p => p.ownerId === 0)!;
        const t0 = gameState.state.lastUpdateTime;

        addArmada(gameState, 0, 20, planetA.id, attackerSource.id, 'to-a', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });
        addArmada(gameState, 0, 20, planetB.id, attackerSource.id, 'to-b', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });

        processGameState(gameState, t0 + 1000);

        expect(gameState.armadas).toHaveLength(0);
        expect(gameState.getPlanet(planetA.id)?.ownerId).toBe(0);
        expect(gameState.getPlanet(planetB.id)?.ownerId).toBe(0);
        expect(gameState.recentBattleReplays.length + gameState.recentConquestEvents.length).toBeGreaterThanOrEqual(2);
    });
});
