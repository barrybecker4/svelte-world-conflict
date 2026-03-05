import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { loadGameCreator, saveGameCreator, removeGameCreator } from '../clientStorage';

const CREATOR_KEY = 'its_creator';

describe('clientStorage', () => {
    let localStorageMock: Record<string, string>;

    beforeEach(() => {
        localStorageMock = {};
        vi.stubGlobal('localStorage', {
            getItem: (key: string) => localStorageMock[key] ?? null,
            setItem: (key: string, value: string) => {
                localStorageMock[key] = value;
            },
            removeItem: (key: string) => {
                delete localStorageMock[key];
            }
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe('saveGameCreator and loadGameCreator', () => {
        it('saves and loads creator info for matching gameId', () => {
            saveGameCreator('game-1', {
                playerId: 'player-1',
                playerSlotIndex: 0,
                playerName: 'Player',
                isCreator: true
            });
            const loaded = loadGameCreator('game-1');
            expect(loaded).toEqual({ playerId: 'player-1', playerSlotIndex: 0, playerName: 'Player', isCreator: true });
        });

        it('returns null when gameId does not match stored', () => {
            saveGameCreator('game-1', { playerId: 'p1', playerSlotIndex: 0, playerName: 'P', isCreator: true });
            expect(loadGameCreator('game-2')).toBeNull();
        });

        it('returns null when no creator stored', () => {
            expect(loadGameCreator('game-1')).toBeNull();
        });

        it('throws when stored data is invalid JSON', () => {
            localStorageMock[CREATOR_KEY] = 'not json';
            expect(() => loadGameCreator('game-1')).toThrow(/Corrupt game creator/);
        });

        it('throws when isCreator is missing', () => {
            localStorageMock[CREATOR_KEY] = JSON.stringify({ gameId: 'game-1', playerId: 'p1' });
            expect(() => loadGameCreator('game-1')).toThrow(/Invalid GameCreatorInfo/);
        });
    });

    describe('removeGameCreator', () => {
        it('clears creator from storage', () => {
            saveGameCreator('game-1', { playerId: 'p1', playerSlotIndex: 0, playerName: 'P', isCreator: true });
            removeGameCreator();
            expect(loadGameCreator('game-1')).toBeNull();
        });
    });
});
