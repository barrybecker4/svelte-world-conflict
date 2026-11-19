import { describe, expect, it, vi, beforeEach } from 'vitest';
import { GalacticGameStateFactory } from '#lib/game/state/GalacticGameStateFactory.js';
import type { Armada, GalacticGameStateData, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import { VersionConflictError, type GameStorage } from '#lib/server/storage/index.js';
import { processGameEvents } from './EventProcessor';

vi.mock('#lib/server/websocket/gameBroadcast.js', () => ({
    broadcastGameAction: vi.fn(async () => undefined),
    broadcastGameSnapshot: vi.fn(async () => undefined)
}));

function createActiveGameState(seed: string): GalacticGameStateData {
    const playerSlots: PlayerSlot[] = [
        { slotIndex: 0, type: 'Set', name: 'Attacker' },
        { slotIndex: 1, type: 'Set', name: 'Defender' }
    ];
    return GalacticGameStateFactory.createInitialState(
        'gc-event-processor-test',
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
    ).toJSON();
}

function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

function createInMemoryStorage(initial: GameRecord): GameStorage {
    let record = clone(initial);

    return {
        loadGame: vi.fn(async (gameId: string) => {
            if (record.gameId !== gameId) return null;
            return clone(record);
        }),
        saveGame: vi.fn(async (game: GameRecord, expectedLastUpdateAt?: number) => {
            if (expectedLastUpdateAt !== undefined && record.lastUpdateAt !== expectedLastUpdateAt) {
                throw new VersionConflictError(
                    game.gameId,
                    expectedLastUpdateAt,
                    record.lastUpdateAt,
                    'Version conflict'
                );
            }
            record = clone(game);
            record.lastUpdateAt = record.lastUpdateAt + 1;
        })
    } as unknown as GameStorage;
}

function addArrivedHostileArmada(state: GalacticGameStateData, armadaId = 'armada-1'): {
    armada: Armada;
    defenderPlanetId: number;
    actionSeqBefore: number;
} {
    const defenderPlanet = state.planets.find(p => p.ownerId === 1)!;
    defenderPlanet.ships = 1;
    const attackerSource = state.planets.find(p => p.ownerId === 0)!;
    const t0 = state.lastUpdateTime;
    const armada: Armada = {
        id: armadaId,
        ownerId: 0,
        ships: 20,
        sourcePlanetId: attackerSource.id,
        destinationPlanetId: defenderPlanet.id,
        departureTime: t0,
        arrivalTime: t0 + 1000
    };
    state.armadas.push(armada);
    return {
        armada,
        defenderPlanetId: defenderPlanet.id,
        actionSeqBefore: state.actionSeq ?? 0
    };
}

describe('processGameEvents', () => {
    const platform = {} as App.Platform;

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns post-reduce gameState matching conquest and incremented actionSeq', async () => {
        const state = createActiveGameState('ep-post-reduce');
        const { armada, defenderPlanetId, actionSeqBefore } = addArrivedHostileArmada(state);
        const atTime = armada.arrivalTime;

        const record: GameRecord = {
            gameId: state.gameId,
            status: 'ACTIVE',
            players: state.players,
            gameState: state,
            createdAt: atTime,
            lastUpdateAt: 100,
            gameType: 'AI'
        };
        const storage = createInMemoryStorage(record);

        const result = await processGameEvents(state.gameId, storage, platform, atTime);

        expect(result.processed).toBe(true);
        expect(result.gameState).toBeDefined();
        expect(result.gameState!.armadas.find(a => a.id === armada.id)).toBeUndefined();
        expect(result.gameState!.planets.find(p => p.id === defenderPlanetId)?.ownerId).toBe(0);
        expect(result.actionSeq).toBe(actionSeqBefore + 1);
        expect(result.gameState!.actionSeq).toBe(actionSeqBefore + 1);
        expect(result.presentation?.battleReplays?.length ?? 0).toBeGreaterThan(0);

        const replayIds = (result.presentation?.battleReplays ?? []).map(r => r.id);
        expect(new Set(replayIds).size).toBe(replayIds.length);
    });

    it('returns gameState that matches what was persisted (ephemerals stripped)', async () => {
        const state = createActiveGameState('ep-matches-persisted');
        const { armada } = addArrivedHostileArmada(state);
        const atTime = armada.arrivalTime;

        const record: GameRecord = {
            gameId: state.gameId,
            status: 'ACTIVE',
            players: state.players,
            gameState: state,
            createdAt: atTime,
            lastUpdateAt: 100,
            gameType: 'AI'
        };
        const storage = createInMemoryStorage(record);

        const result = await processGameEvents(state.gameId, storage, platform, atTime);
        expect(result.processed).toBe(true);

        const persisted = await storage.loadGame(state.gameId);
        expect(persisted?.gameState?.armadas).toEqual(result.gameState?.armadas);
        expect(persisted?.gameState?.actionSeq).toBe(result.gameState?.actionSeq);
        expect(persisted?.gameState?.planets.map(p => ({ id: p.id, ownerId: p.ownerId, ships: p.ships }))).toEqual(
            result.gameState?.planets.map(p => ({ id: p.id, ownerId: p.ownerId, ships: p.ships }))
        );
        expect(persisted?.gameState?.recentBattleReplays).toEqual([]);
        expect(result.presentation?.battleReplays?.length ?? 0).toBeGreaterThan(0);
    });

    it('returns processed false when nothing is due', async () => {
        const state = createActiveGameState('ep-noop');
        // Freeze time at lastUpdateTime and clear scheduled events so simulation is a no-op
        const atTime = state.lastUpdateTime;
        state.eventQueue = [];

        const record: GameRecord = {
            gameId: state.gameId,
            status: 'ACTIVE',
            players: state.players,
            gameState: state,
            createdAt: atTime,
            lastUpdateAt: 100,
            gameType: 'AI'
        };
        const storage = createInMemoryStorage(record);
        const before = clone(state);

        // Stress the former Date.now() flake in toJSON (1ms clock tick looked like a change).
        for (let i = 0; i < 20; i++) {
            const result = await processGameEvents(state.gameId, storage, platform, atTime);
            expect(result.processed, `iteration ${i}`).toBe(false);
        }

        const after = await storage.loadGame(state.gameId);
        expect(after?.gameState?.actionSeq).toBe(before.actionSeq);
        expect(after?.gameState?.armadas).toEqual(before.armadas);
    });

    it('does not double-battle the same armada after a version conflict retry', async () => {
        const raceState = createActiveGameState('ep-version-conflict');
        const raceArmada = addArrivedHostileArmada(raceState);
        const atTime = raceArmada.armada.arrivalTime;

        const raceRecord: GameRecord = {
            gameId: raceState.gameId,
            status: 'ACTIVE',
            players: raceState.players,
            gameState: raceState,
            createdAt: atTime,
            lastUpdateAt: 100,
            gameType: 'AI'
        };
        const raceStorage = createInMemoryStorage(raceRecord);

        let raceSaveCalls = 0;
        const raceOriginalSave = raceStorage.saveGame.bind(raceStorage);
        raceStorage.saveGame = vi.fn(async (game: GameRecord, expected?: number) => {
            raceSaveCalls += 1;
            if (raceSaveCalls === 1) {
                const competing = createInMemoryStorage(raceRecord);
                const first = await processGameEvents(raceState.gameId, competing, platform, atTime);
                expect(first.processed).toBe(true);
                const won = await competing.loadGame(raceState.gameId);
                await raceOriginalSave(won!, undefined);
                throw new VersionConflictError(game.gameId, expected ?? 0, won!.lastUpdateAt, 'Version conflict');
            }
            return raceOriginalSave(game, expected);
        }) as GameStorage['saveGame'];

        await processGameEvents(raceState.gameId, raceStorage, platform, atTime);

        const persisted = await raceStorage.loadGame(raceState.gameId);
        expect(persisted?.gameState?.armadas.find(a => a.id === raceArmada.armada.id)).toBeUndefined();
        expect(persisted?.gameState?.planets.find(p => p.id === raceArmada.defenderPlanetId)?.ownerId).toBe(0);
        expect(persisted?.gameState?.recentBattleReplays).toEqual([]);
    });

    it('processes concurrent callers so the same armada is only battled once', async () => {
        const state = createActiveGameState('ep-concurrent');
        const { armada, defenderPlanetId } = addArrivedHostileArmada(state);
        const atTime = armada.arrivalTime;

        const record: GameRecord = {
            gameId: state.gameId,
            status: 'ACTIVE',
            players: state.players,
            gameState: state,
            createdAt: atTime,
            lastUpdateAt: 100,
            gameType: 'AI'
        };
        const storage = createInMemoryStorage(record);

        const [a, b] = await Promise.all([
            processGameEvents(state.gameId, storage, platform, atTime),
            processGameEvents(state.gameId, storage, platform, atTime)
        ]);

        const processed = [a, b].filter(r => r.processed);
        expect(processed.length).toBeGreaterThanOrEqual(1);

        const totalBattles = [a, b].reduce((sum, r) => sum + (r.presentation?.battleReplays?.length ?? 0), 0);
        expect(totalBattles).toBeLessThanOrEqual(1);

        const persisted = await storage.loadGame(state.gameId);
        expect(persisted?.gameState?.armadas.find(x => x.id === armada.id)).toBeUndefined();
        expect(persisted?.gameState?.planets.find(p => p.id === defenderPlanetId)?.ownerId).toBe(0);
    });
});
