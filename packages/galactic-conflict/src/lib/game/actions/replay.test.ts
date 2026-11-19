import { describe, expect, it } from 'vitest';
import { GalacticGameStateFactory } from '#lib/game/state/GalacticGameStateFactory.js';
import { reduceGalacticConflict, toWireAction } from '#lib/game/actions/reduce.js';
import type { GalacticConflictAction } from '#lib/game/actions/types.js';
import type { Armada, GalacticGameStateData, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { v4 as uuidv4 } from 'uuid';

function createTestState(seed: string): GalacticGameStateData {
    const playerSlots: PlayerSlot[] = [
        { slotIndex: 0, type: 'Set', name: 'Player 1' },
        { slotIndex: 1, type: 'Set', name: 'Player 2' }
    ];
    const gs = GalacticGameStateFactory.createInitialState(
        'gc-replay-test',
        playerSlots,
        {
            neutralPlanetCount: 0,
            armadaSpeed: 100,
            gameDuration: 30,
            stateBroadcastInterval: 1000,
            neutralShipsMin: 1,
            neutralShipsMultiplierMax: 1,
            productionRate: GALACTIC_CONSTANTS.DEFAULT_PRODUCTION_RATE
        },
        seed
    );
    return gs.toJSON();
}

function cloneState(state: GalacticGameStateData): GalacticGameStateData {
    return JSON.parse(JSON.stringify(state)) as GalacticGameStateData;
}

function runSequence(state: GalacticGameStateData, actions: GalacticConflictAction[]) {
    for (const action of actions) {
        reduceGalacticConflict(state, action);
    }
}

function addArmada(
    state: GalacticGameStateData,
    armada: Omit<Armada, 'departureTime' | 'arrivalTime'> & {
        departureTime?: number;
        arrivalTime?: number;
    }
): Armada {
    const t0 = state.lastUpdateTime;
    const full: Armada = {
        departureTime: t0,
        arrivalTime: t0 + 1000,
        ...armada
    };
    state.armadas.push(full);
    return full;
}

describe('reduceGalacticConflict replay', () => {
    it('produces identical state when replaying the same action sequence twice', () => {
        const base = createTestState('gc-replay-deterministic');
        const ownedPlanet = base.planets.find(p => p.ownerId === 0);
        expect(ownedPlanet).toBeDefined();

        base.resourcesByPlayer[0] = 1000;

        const departureTime = base.lastUpdateTime;
        const actions: GalacticConflictAction[] = [
            {
                type: 'buildShips',
                slotIndex: 0,
                planetId: ownedPlanet!.id,
                shipCount: 2
            },
            {
                type: 'sendArmada',
                slotIndex: 0,
                sourcePlanetId: ownedPlanet!.id,
                destinationPlanetId: base.planets.find(p => p.ownerId === 1)!.id,
                shipCount: 1,
                armadaId: uuidv4(),
                departureTime
            }
        ];

        const a = cloneState(base);
        const b = cloneState(base);

        runSequence(a, actions);
        runSequence(b, actions);

        expect(a.actionSeq).toBe(b.actionSeq);
        expect(a.actionSeq).toBe(2);
        expect(a.armadas).toEqual(b.armadas);
        expect(a.resourcesByPlayer).toEqual(b.resourcesByPlayer);
        expect(a.planets.map(p => ({ id: p.id, ships: p.ships, ownerId: p.ownerId }))).toEqual(
            b.planets.map(p => ({ id: p.id, ships: p.ships, ownerId: p.ownerId }))
        );
    });

    it('increments actionSeq once per applied action', () => {
        const state = createTestState('gc-replay-seq');
        const ownedPlanet = state.planets.find(p => p.ownerId === 0)!;
        state.resourcesByPlayer[0] = 500;

        reduceGalacticConflict(state, {
            type: 'buildShips',
            slotIndex: 0,
            planetId: ownedPlanet.id,
            shipCount: 1
        });
        expect(state.actionSeq).toBe(1);

        reduceGalacticConflict(state, {
            type: 'advanceSimulation',
            atTime: state.lastUpdateTime + GALACTIC_CONSTANTS.RESOURCE_TICK_INTERVAL_MS + 1000
        });
        expect(state.actionSeq).toBe(2);
    });

    it('clears ephemeral events from persisted state after advanceSimulation', () => {
        const state = createTestState('gc-replay-ephemeral');
        const atTime = state.lastUpdateTime + GALACTIC_CONSTANTS.RESOURCE_TICK_INTERVAL_MS + 1000;

        reduceGalacticConflict(state, { type: 'advanceSimulation', atTime });

        expect(state.recentBattleReplays).toEqual([]);
        expect(state.recentReinforcementEvents).toEqual([]);
        expect(state.recentConquestEvents).toEqual([]);
        expect(state.recentPlayerEliminationEvents).toEqual([]);
    });

    it('returns battle presentation for a hostile arrival and strips armada from state', () => {
        const state = createTestState('gc-replay-battle-presentation');
        const defender = state.planets.find(p => p.ownerId === 1)!;
        defender.ships = 1;
        const attackerSource = state.planets.find(p => p.ownerId === 0)!;
        const armada = addArmada(state, {
            id: 'attack-1',
            ownerId: 0,
            ships: 20,
            sourcePlanetId: attackerSource.id,
            destinationPlanetId: defender.id
        });

        const result = reduceGalacticConflict(state, {
            type: 'advanceSimulation',
            atTime: armada.arrivalTime
        });

        expect(result.presentation?.battleReplays?.length ?? 0).toBeGreaterThan(0);
        expect(state.armadas.find(a => a.id === 'attack-1')).toBeUndefined();
        expect(state.recentBattleReplays).toEqual([]);
        expect(state.planets.find(p => p.id === defender.id)?.ownerId).toBe(0);
    });

    it('returns reinforcement presentation on a later tick after conquest', () => {
        const state = createTestState('gc-replay-reinforce-presentation');
        const defender = state.planets.find(p => p.ownerId === 1)!;
        defender.ships = 1;
        const attackerSource = state.planets.find(p => p.ownerId === 0)!;
        const wave1 = addArmada(state, {
            id: 'wave-1',
            ownerId: 0,
            ships: 30,
            sourcePlanetId: attackerSource.id,
            destinationPlanetId: defender.id
        });

        reduceGalacticConflict(state, { type: 'advanceSimulation', atTime: wave1.arrivalTime });
        expect(state.planets.find(p => p.id === defender.id)?.ownerId).toBe(0);
        const shipsAfter = state.planets.find(p => p.id === defender.id)!.ships;

        const wave2 = addArmada(state, {
            id: 'wave-2',
            ownerId: 0,
            ships: 8,
            sourcePlanetId: attackerSource.id,
            destinationPlanetId: defender.id,
            departureTime: wave1.arrivalTime,
            arrivalTime: wave1.arrivalTime + 2000
        });

        const result = reduceGalacticConflict(state, {
            type: 'advanceSimulation',
            atTime: wave2.arrivalTime
        });

        expect(result.presentation?.battleReplays ?? []).toHaveLength(0);
        expect(result.presentation?.reinforcementEvents).toHaveLength(1);
        expect(result.presentation?.reinforcementEvents?.[0].ships).toBe(8);
        expect(state.planets.find(p => p.id === defender.id)?.ships).toBe(shipsAfter + 8);
    });

    it('toWireAction attaches presentation only for advanceSimulation with content', () => {
        const withPresentation = toWireAction(
            { type: 'advanceSimulation', atTime: 1 },
            {
                presentation: {
                    battleReplays: [
                        {
                            id: 'r1',
                            planetId: 1,
                            planetName: 'P',
                            attackerPlayerId: 0,
                            attackerName: 'A',
                            attackerColor: '#f00',
                            attackerInitialShips: 1,
                            defenderPlayerId: 1,
                            defenderName: 'D',
                            defenderColor: '#00f',
                            defenderInitialShips: 1,
                            rounds: [],
                            winnerId: 0,
                            winnerShipsRemaining: 1,
                            timestamp: 1
                        }
                    ]
                }
            }
        );
        expect(withPresentation.type).toBe('advanceSimulation');
        if (withPresentation.type === 'advanceSimulation') {
            expect(withPresentation.presentation?.battleReplays).toHaveLength(1);
        }

        const without = toWireAction({ type: 'advanceSimulation', atTime: 1 }, {});
        expect(without).toEqual({ type: 'advanceSimulation', atTime: 1 });

        const other = toWireAction(
            {
                type: 'buildShips',
                slotIndex: 0,
                planetId: 1,
                shipCount: 1
            },
            {
                presentation: { battleReplays: [] }
            }
        );
        expect(other.type).toBe('buildShips');
        expect('presentation' in other).toBe(false);
    });
});
