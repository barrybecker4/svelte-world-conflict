import { describe, expect, it, vi } from 'vitest';
import { GalacticGameStateFactory } from '#lib/game/state/GalacticGameStateFactory.js';
import type { GalacticGameStateData, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { GalacticConflictSyncClient } from './GalacticConflictSyncClient';

function minimalState(): GalacticGameStateData {
    const playerSlots: PlayerSlot[] = [
        { slotIndex: 0, type: 'Set', name: 'P0' },
        { slotIndex: 1, type: 'Set', name: 'P1' }
    ];
    return GalacticGameStateFactory.createInitialState(
        'gc-sync',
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
        'gc-sync-test'
    ).toJSON();
}

describe('GalacticConflictSyncClient', () => {
    it('notifies listeners registered before reset', () => {
        const client = new GalacticConflictSyncClient();
        const initial = minimalState();
        const onChange = vi.fn();
        client.onStateChange(onChange);

        client.reset(initial);

        expect(onChange).toHaveBeenCalledOnce();
        expect(onChange.mock.calls[0]![0]).not.toBe(initial);
        expect(onChange.mock.calls[0]![0].actionSeq).toBe(0);
    });

    it('applyAction emits a new state reference', () => {
        const client = new GalacticConflictSyncClient();
        const initial = minimalState();
        initial.resourcesByPlayer[0] = 500;
        client.reset(initial);

        const ownedPlanet = initial.planets.find(p => p.ownerId === 0)!;

        const refs: GalacticGameStateData[] = [];
        client.onStateChange(state => refs.push(state));

        const before = client.getSnapshot().state;
        const applied = client.applyAction(1, {
            type: 'buildShips',
            slotIndex: 0,
            planetId: ownedPlanet.id,
            shipCount: 1
        });

        expect(applied).toBe('ok');
        const after = client.getSnapshot().state;
        expect(after).not.toBe(before);
        expect(after!.actionSeq).toBe(1);
        expect(refs.at(-1)).toBe(after);
    });

    it('resync applies authoritative snapshot from API-shaped payload', async () => {
        const client = new GalacticConflictSyncClient();
        client.reset(minimalState());

        const authoritative = minimalState();
        authoritative.actionSeq = 5;
        authoritative.resourcesByPlayer[0] = 42;

        await client.resyncFromRoom(async () => ({ gameState: authoritative, actionSeq: 5 }), 'gc-sync');

        expect(client.getSnapshot().localSeq).toBe(5);
        expect(client.getSnapshot().state?.resourcesByPlayer[0]).toBe(42);
    });

    it('rejects stale lower-seq resync after WS advanced past battle', async () => {
        const client = new GalacticConflictSyncClient();
        const preBattle = minimalState();
        const defender = preBattle.planets.find(p => p.ownerId === 1)!;
        defender.ships = 1;
        const attackerSource = preBattle.planets.find(p => p.ownerId === 0)!;
        preBattle.armadas = [
            {
                id: 'stale-armada',
                ownerId: 0,
                ships: 20,
                sourcePlanetId: attackerSource.id,
                destinationPlanetId: defender.id,
                departureTime: preBattle.lastUpdateTime,
                arrivalTime: preBattle.lastUpdateTime + 1000
            }
        ];
        preBattle.actionSeq = 3;
        client.reset(preBattle, 3);

        const postBattle = structuredClone(preBattle);
        postBattle.actionSeq = 4;
        postBattle.armadas = [];
        const conquered = postBattle.planets.find(p => p.id === defender.id)!;
        conquered.ownerId = 0;
        conquered.ships = 19;
        client.applySnapshot(postBattle, 4);

        await client.resyncFromRoom(
            async () => ({ gameState: preBattle, actionSeq: 3 }),
            'gc-sync'
        );

        expect(client.getSnapshot().localSeq).toBe(4);
        expect(client.getSnapshot().state?.armadas).toHaveLength(0);
        expect(client.getSnapshot().state?.planets.find(p => p.id === defender.id)?.ownerId).toBe(0);
    });

    it('duplicate advanceSimulation does not regress actionSeq', () => {
        const client = new GalacticConflictSyncClient();
        const state = minimalState();
        state.eventQueue = [];
        client.reset(state, 0);

        const atTime = state.lastUpdateTime;
        const first = client.applyAction(1, {
            type: 'advanceSimulation',
            atTime,
            presentation: {
                battleReplays: [
                    {
                        id: 'dup-replay',
                        planetId: 1,
                        planetName: 'P',
                        attackerPlayerId: 0,
                        attackerName: 'A',
                        attackerColor: '#f00',
                        attackerInitialShips: 5,
                        defenderPlayerId: 1,
                        defenderName: 'D',
                        defenderColor: '#00f',
                        defenderInitialShips: 1,
                        rounds: [],
                        winnerId: 0,
                        winnerShipsRemaining: 4,
                        timestamp: atTime
                    }
                ]
            }
        });
        expect(first).toBe('ok');
        expect(client.getSnapshot().localSeq).toBe(1);

        const duplicate = client.applyAction(1, {
            type: 'advanceSimulation',
            atTime,
            presentation: {
                battleReplays: [
                    {
                        id: 'dup-replay',
                        planetId: 1,
                        planetName: 'P',
                        attackerPlayerId: 0,
                        attackerName: 'A',
                        attackerColor: '#f00',
                        attackerInitialShips: 5,
                        defenderPlayerId: 1,
                        defenderName: 'D',
                        defenderColor: '#00f',
                        defenderInitialShips: 1,
                        rounds: [],
                        winnerId: 0,
                        winnerShipsRemaining: 4,
                        timestamp: atTime
                    }
                ]
            }
        });
        expect(duplicate).toBe('duplicate');
        expect(client.getSnapshot().localSeq).toBe(1);
    });
});
