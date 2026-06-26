import { describe, expect, it } from 'vitest';
import { GalacticGameStateFactory } from '$lib/game/state/GalacticGameStateFactory';
import { reduceGalacticConflict } from '$lib/game/actions/reduce';
import type { GalacticConflictAction } from '$lib/game/actions/types';
import type { GalacticGameStateData, PlayerSlot } from '$lib/game/entities/gameTypes';
import { GALACTIC_CONSTANTS } from '$lib/game/constants/gameConstants';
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
});
