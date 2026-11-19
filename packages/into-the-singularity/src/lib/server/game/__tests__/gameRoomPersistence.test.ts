import { describe, it, expect, vi } from 'vitest';
import { saveGameWithVersionRetry } from '../room/gameRoomPersistence';
import { VersionConflictError } from '../../storage/GameStorage';
import type { GameStorage } from '../../storage/GameStorage';
import type { GameRecord, GameState } from '#lib/game/types.js';

describe('saveGameWithVersionRetry', () => {
    it('succeeds on first save and does not call setFromReloaded', async () => {
        const reloaded: GameRecord[] = [];
        const getRecord = vi.fn(() => ({ gameId: 'g1', lastUpdateAt: 100 }) as GameRecord);
        const getState = vi.fn(() => ({}) as GameState);
        const setFromReloaded = vi.fn((r: GameRecord) => reloaded.push(r));
        const saveGame = vi.fn().mockResolvedValue(undefined);
        const getGame = vi.fn();
        const storage = { saveGame, getGame } as unknown as GameStorage;

        await saveGameWithVersionRetry(storage, getRecord, getState, setFromReloaded);

        expect(saveGame).toHaveBeenCalledTimes(1);
        expect(setFromReloaded).not.toHaveBeenCalled();
        expect(reloaded).toHaveLength(0);
    });

    it('on VersionConflictError reloads, calls setFromReloaded, retries and succeeds', async () => {
        const reloaded: GameRecord[] = [];
        const record = { gameId: 'g1', lastUpdateAt: 100, gameState: null } as GameRecord;
        const getRecord = vi.fn(() => record);
        const state = { currentDate: new Date() } as GameState;
        const getState = vi.fn(() => state);
        const setFromReloaded = vi.fn((r: GameRecord) => {
            reloaded.push(r);
            record.gameState = r.gameState;
            record.lastUpdateAt = r.lastUpdateAt ?? record.lastUpdateAt;
        });
        const freshFromStorage = {
            gameId: 'g1',
            lastUpdateAt: 200,
            gameState: state,
            status: 'ACTIVE',
            players: [],
            createdAt: 0
        } as GameRecord;
        const saveGame = vi
            .fn()
            .mockRejectedValueOnce(new VersionConflictError('g1', 100, 200, 'conflict'))
            .mockResolvedValueOnce(undefined);
        const getGame = vi.fn().mockResolvedValue(freshFromStorage);
        const storage = { saveGame, getGame } as unknown as GameStorage;

        await saveGameWithVersionRetry(storage, getRecord, getState, setFromReloaded);

        expect(saveGame).toHaveBeenCalledTimes(2);
        expect(getGame).toHaveBeenCalledWith('g1');
        expect(setFromReloaded).toHaveBeenCalledTimes(1);
        expect(setFromReloaded).toHaveBeenCalledWith(freshFromStorage);
        expect(reloaded).toHaveLength(1);
        expect(reloaded[0].lastUpdateAt).toBe(200);
    });

    it('throws VersionConflictError when reloaded is null', async () => {
        const getRecord = vi.fn(() => ({ gameId: 'g1', lastUpdateAt: 100 }) as GameRecord);
        const getState = vi.fn(() => ({}) as GameState);
        const setFromReloaded = vi.fn();
        const saveGame = vi.fn().mockRejectedValue(new VersionConflictError('g1', 100, 200, 'conflict'));
        const getGame = vi.fn().mockResolvedValue(null);
        const storage = { saveGame, getGame } as unknown as GameStorage;

        await expect(saveGameWithVersionRetry(storage, getRecord, getState, setFromReloaded)).rejects.toThrow(
            VersionConflictError
        );
        expect(setFromReloaded).not.toHaveBeenCalled();
    });
});
