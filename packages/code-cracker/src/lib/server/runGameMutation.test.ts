import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '#lib/game/types.js';
import { createInitialCodeCracker } from '#lib/game/logic.js';
import { VersionConflictError } from 'multiplayer-framework/shared';
import {
    isMutationReject,
    runGameMutation,
    type RunGameMutationPorts
} from './runGameMutation.js';

function sampleGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1_000_000;
    return {
        gameId: 'cc-1',
        status: 'ACTIVE',
        players: [
            { slotIndex: 0, name: 'M', color: '#f00', isAI: false, role: 'master' },
            { slotIndex: 1, name: 'G', color: '#0f0', isAI: false, role: 'guesser' }
        ],
        codeCracker: createInitialCodeCracker(
            {
                positions: 4,
                numColors: 4,
                maxGuesses: 8,
                autoScoreSeconds: 10,
                scoringMode: 'traditional',
                aiThinkDelaySeconds: 1
            },
            [1]
        ),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        hostSlotIndex: 0,
        masterSlotIndex: 0,
        ...overrides
    };
}

function mockPorts(game: GameRecord | null): RunGameMutationPorts & {
    loadGame: ReturnType<typeof vi.fn>;
    saveGame: ReturnType<typeof vi.fn>;
    notifyUpdate: ReturnType<typeof vi.fn>;
    notifyStarted: ReturnType<typeof vi.fn>;
    recordCompleted: ReturnType<typeof vi.fn>;
} {
    return {
        loadGame: vi.fn().mockResolvedValue(game),
        saveGame: vi.fn().mockResolvedValue(undefined),
        notifyUpdate: vi.fn().mockResolvedValue(undefined),
        notifyStarted: vi.fn().mockResolvedValue(undefined),
        recordCompleted: vi.fn().mockResolvedValue(undefined)
    };
}

describe('isMutationReject', () => {
    it('detects reject payloads', () => {
        expect(isMutationReject({ error: 'Nope', status: 400 })).toBe(true);
        expect(isMutationReject(sampleGame())).toBe(false);
    });
});

describe('runGameMutation', () => {
    it('returns 404 when the game is missing', async () => {
        const ports = mockPorts(null);
        const result = await runGameMutation({
            ports,
            gameId: 'missing',
            viewerSlot: 0,
            mutate: g => g
        });
        expect(result).toEqual({ ok: false, error: 'Game not found', status: 404 });
        expect(ports.saveGame).not.toHaveBeenCalled();
    });

    it('returns mutate reject without saving', async () => {
        const ports = mockPorts(sampleGame());
        const result = await runGameMutation({
            ports,
            gameId: 'cc-1',
            viewerSlot: 0,
            mutate: () => ({ error: 'Only the host can start', status: 403 })
        });
        expect(result).toEqual({
            ok: false,
            error: 'Only the host can start',
            status: 403
        });
        expect(ports.saveGame).not.toHaveBeenCalled();
        expect(ports.notifyUpdate).not.toHaveBeenCalled();
    });

    it('saves, notifies update, and returns success envelope', async () => {
        const game = sampleGame();
        const ports = mockPorts(game);
        const result = await runGameMutation({
            ports,
            gameId: 'cc-1',
            viewerSlot: 1,
            mutate: g => ({ ...g, lastUpdateAt: g.lastUpdateAt + 1 }),
            notify: 'update'
        });
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(ports.saveGame).toHaveBeenCalledOnce();
        expect(ports.notifyUpdate).toHaveBeenCalledOnce();
        expect(ports.notifyStarted).not.toHaveBeenCalled();
        expect(result.body).toMatchObject({ success: true });
        if (!('game' in result.body)) throw new Error('expected success envelope');
        expect(result.body.game.gameId).toBe('cc-1');
    });

    it('records completion when status flips to COMPLETED', async () => {
        const game = sampleGame({ status: 'ACTIVE' });
        const ports = mockPorts(game);
        await runGameMutation({
            ports,
            gameId: 'cc-1',
            viewerSlot: 0,
            mutate: g => ({ ...g, status: 'COMPLETED', lastUpdateAt: g.lastUpdateAt + 1 }),
            notify: 'update',
            recordCompletion: true
        });
        expect(ports.recordCompleted).toHaveBeenCalledOnce();
    });

    it('skips save and notify when saveIfChanged and nothing changed', async () => {
        const game = sampleGame();
        const ports = mockPorts(game);
        const result = await runGameMutation({
            ports,
            gameId: 'cc-1',
            viewerSlot: null,
            mutate: g => g,
            notify: 'update',
            saveIfChanged: true,
            successEnvelope: false
        });
        expect(result.ok).toBe(true);
        expect(ports.saveGame).not.toHaveBeenCalled();
        expect(ports.notifyUpdate).not.toHaveBeenCalled();
        if (!result.ok) return;
        expect(result.body).not.toHaveProperty('success');
    });

    it('propagates notify failures', async () => {
        const ports = mockPorts(sampleGame());
        ports.notifyUpdate.mockRejectedValue(new Error('ws down'));
        await expect(
            runGameMutation({
                ports,
                gameId: 'cc-1',
                viewerSlot: 0,
                mutate: g => ({ ...g, lastUpdateAt: g.lastUpdateAt + 1 }),
                notify: 'update'
            })
        ).rejects.toThrow(/ws down/);
    });

    it('notifies started then update for started+update', async () => {
        const ports = mockPorts(sampleGame({ status: 'PENDING' }));
        const order: string[] = [];
        ports.notifyStarted.mockImplementation(async () => {
            order.push('started');
        });
        ports.notifyUpdate.mockImplementation(async () => {
            order.push('update');
        });
        await runGameMutation({
            ports,
            gameId: 'cc-1',
            viewerSlot: 0,
            mutate: g => ({ ...g, status: 'ACTIVE', lastUpdateAt: g.lastUpdateAt + 1 }),
            notify: 'started+update'
        });
        expect(order).toEqual(['started', 'update']);
    });

    it('saves active games with the loaded version for optimistic locking', async () => {
        const game = sampleGame({ status: 'ACTIVE' });
        const ports = mockPorts(game);
        await runGameMutation({
            ports,
            gameId: 'cc-1',
            viewerSlot: 0,
            mutate: g => ({ ...g, lastUpdateAt: g.lastUpdateAt + 5 })
        });
        expect(ports.saveGame).toHaveBeenCalledWith(
            expect.objectContaining({ lastUpdateAt: game.lastUpdateAt + 5 }),
            game.lastUpdateAt
        );
    });

    it('re-runs the mutation on fresh state after a version conflict', async () => {
        const stale = sampleGame({ lastUpdateAt: 100 });
        const fresh = sampleGame({ lastUpdateAt: 200 });
        const ports = mockPorts(stale);
        ports.loadGame.mockResolvedValueOnce(stale).mockResolvedValueOnce(fresh);
        ports.saveGame.mockRejectedValueOnce(new VersionConflictError(100, 200));
        const seen: number[] = [];
        const result = await runGameMutation({
            ports,
            gameId: 'cc-1',
            viewerSlot: 0,
            mutate: g => {
                seen.push(g.lastUpdateAt);
                return { ...g, lastUpdateAt: g.lastUpdateAt + 1 };
            }
        });
        expect(result.ok).toBe(true);
        expect(seen).toEqual([100, 200]);
        expect(ports.saveGame).toHaveBeenLastCalledWith(
            expect.objectContaining({ lastUpdateAt: 201 }),
            200
        );
        expect(ports.notifyUpdate).toHaveBeenCalledOnce();
    });

    it('gives up after repeated version conflicts', async () => {
        const ports = mockPorts(sampleGame());
        ports.saveGame.mockRejectedValue(new VersionConflictError(1, 2));
        await expect(
            runGameMutation({
                ports,
                gameId: 'cc-1',
                viewerSlot: 0,
                mutate: g => ({ ...g, lastUpdateAt: g.lastUpdateAt + 1 })
            })
        ).rejects.toBeInstanceOf(VersionConflictError);
        expect(ports.saveGame).toHaveBeenCalledTimes(3);
        expect(ports.notifyUpdate).not.toHaveBeenCalled();
    });
});
