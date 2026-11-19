import { describe, expect, it } from 'vitest';
import { GalacticGameStateFactory } from '#lib/game/state/GalacticGameStateFactory.js';
import { GalacticGameState } from '#lib/game/state/GalacticGameState.js';
import { processGameState } from './GameLoop';
import type { Armada, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';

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

    it('keeps planet.ships === winnerShipsRemaining across three sequential waves (friend repro)', () => {
        // Nebula(0) 4 vs neutral 2 → Bill(1) 4 vs Nebula → Nebula 4 vs Bill
        const gameState = createTestGameState('three-wave-friend-repro', 2);
        const nebulaId = 0;
        const billId = 1;
        const target = gameState.planets.find(p => p.ownerId === null)!;
        gameState.setPlanetShips(target.id, 2);

        const nebulaSource = gameState.planets.find(p => p.ownerId === nebulaId)!;
        const billSource = gameState.planets.find(p => p.ownerId === billId)!;
        gameState.setPlanetShips(nebulaSource.id, 50);
        gameState.setPlanetShips(billSource.id, 50);
        const t0 = gameState.state.lastUpdateTime;

        addArmada(gameState, nebulaId, 4, target.id, nebulaSource.id, 'wave-nebula-1', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });
        processGameState(gameState, t0 + 1000);
        expect(gameState.recentBattleReplays).toHaveLength(1);
        const wave1 = gameState.recentBattleReplays[0];
        expect(gameState.getPlanet(target.id)?.ownerId).toBe(wave1.winnerId);
        expect(gameState.getPlanet(target.id)?.ships).toBe(wave1.winnerShipsRemaining);
        const shipsAfterWave1 = wave1.winnerShipsRemaining;

        gameState.clearBattleReplays();
        addArmada(gameState, billId, 4, target.id, billSource.id, 'wave-bill', {
            departureTime: t0 + 1000,
            arrivalTime: t0 + 3000
        });
        processGameState(gameState, t0 + 3000);
        expect(gameState.recentBattleReplays).toHaveLength(1);
        const wave2 = gameState.recentBattleReplays[0];
        expect(wave2.defenderInitialShips).toBe(shipsAfterWave1);
        expect(gameState.getPlanet(target.id)?.ownerId).toBe(wave2.winnerId);
        expect(gameState.getPlanet(target.id)?.ships).toBe(wave2.winnerShipsRemaining);
        const shipsAfterWave2 = wave2.winnerShipsRemaining;

        gameState.clearBattleReplays();
        addArmada(gameState, nebulaId, 4, target.id, nebulaSource.id, 'wave-nebula-2', {
            departureTime: t0 + 3000,
            arrivalTime: t0 + 5000
        });
        processGameState(gameState, t0 + 5000);
        expect(gameState.recentBattleReplays).toHaveLength(1);
        const wave3 = gameState.recentBattleReplays[0];
        expect(wave3.defenderInitialShips).toBe(shipsAfterWave2);
        expect(wave3.attackerInitialShips).toBe(4);
        expect(gameState.getPlanet(target.id)?.ownerId).toBe(wave3.winnerId);
        expect(gameState.getPlanet(target.id)?.ships).toBe(wave3.winnerShipsRemaining);
    });

    it('same-tick AI build can raise planet.ships above battle survivors (3 vs 8 class)', () => {
        const playerSlots: PlayerSlot[] = [
            { slotIndex: 0, type: 'AI', name: 'Nebula', difficulty: 'easy' },
            { slotIndex: 1, type: 'Set', name: 'Bill' }
        ];
        const gameState = GalacticGameStateFactory.createInitialState(
            'gc-ai-same-tick-build',
            playerSlots,
            {
                neutralPlanetCount: 2,
                armadaSpeed: 100,
                gameDuration: 30,
                stateBroadcastInterval: 1000,
                neutralShipsMin: 1,
                neutralShipsMultiplierMax: 1,
                productionRate: GALACTIC_CONSTANTS.DEFAULT_PRODUCTION_RATE
            },
            'ai-same-tick-build'
        );

        const nebulaId = 0;
        const billId = 1;
        const target = gameState.planets.find(p => p.ownerId === null)!;
        gameState.setPlanetShips(target.id, 1);
        // Keep Bill alive so the game does not end before AI acts; fortify so easy AI will not attack
        const billHome = gameState.planets.find(p => p.ownerId === billId)!;
        gameState.setPlanetShips(billHome.id, 100);
        const nebulaSource = gameState.planets.find(p => p.ownerId === nebulaId)!;
        // Leave source below easy minSourceShips (10) so AI prioritizes building
        gameState.setPlanetShips(nebulaSource.id, 8);
        gameState.addPlayerResources(nebulaId, 50);

        const t0 = gameState.state.lastUpdateTime;
        // Easy cooldown is 30s
        gameState.setAILastDecisionTime(nebulaId, t0 - 60_000);

        addArmada(gameState, nebulaId, 4, target.id, nebulaSource.id, 'ai-conquer', {
            departureTime: t0,
            arrivalTime: t0 + 1000
        });

        processGameState(gameState, t0 + 1000);

        expect(gameState.recentBattleReplays).toHaveLength(1);
        const replay = gameState.recentBattleReplays[0];
        expect(replay.winnerId).toBe(nebulaId);
        const survivors = replay.winnerShipsRemaining;
        const liveShips = gameState.getPlanet(target.id)!.ships;

        expect(survivors).toBeGreaterThan(0);
        // Authoritative planet can exceed replay survivors when AI builds in the same tick
        expect(liveShips).toBeGreaterThan(survivors);
        expect(replay.winnerShipsRemaining).toBe(survivors);
    });
});
