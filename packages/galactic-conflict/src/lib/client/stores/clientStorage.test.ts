/**
 * Unit tests for clientStorage
 * Game creator uses a single key (gc_creator); player name/config/instructions use the framework.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const { mockLoadPlayerName, mockSavePlayerName } = vi.hoisted(() => ({
    mockLoadPlayerName: vi.fn(),
    mockSavePlayerName: vi.fn()
}));

vi.mock('multiplayer-framework/shared', () => ({
    createClientStorage: vi.fn((options: { prefix: string }) => {
        expect(options.prefix).toBe('gc_');
        return {
            loadPlayerName: mockLoadPlayerName,
            savePlayerName: mockSavePlayerName,
            saveGameConfiguration: vi.fn(),
            loadGameConfiguration: vi.fn(),
            hasInstructionBeenShown: vi.fn(),
            markInstructionAsShown: vi.fn()
        };
    }),
    logger: { error: vi.fn() }
}));

// Import after mock is set up
import {
    loadPlayerName,
    savePlayerName,
    saveGameCreator,
    loadGameCreator,
    clearGameCreator,
    type GameCreatorInfo
} from './clientStorage';

const CREATOR_KEY = 'gc_creator';

function makeFakeLocalStorage(): Storage {
    const store: Record<string, string> = {};
    return {
        getItem: (key: string) => store[key] ?? null,
        setItem: (key: string, value: string) => {
            store[key] = value;
        },
        removeItem: (key: string) => {
            delete store[key];
        },
        key: (i: number) => Object.keys(store)[i] ?? null,
        get length() {
            return Object.keys(store).length;
        },
        clear: () => {
            for (const k of Object.keys(store)) delete store[k];
        }
    };
}

describe('clientStorage', () => {
    let fakeStorage: Storage;

    beforeEach(() => {
        mockLoadPlayerName.mockClear();
        mockSavePlayerName.mockClear();
        fakeStorage = makeFakeLocalStorage();
        vi.stubGlobal('localStorage', fakeStorage);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe('loadPlayerName', () => {
        it('should call storage.loadPlayerName and return the result', () => {
            const expectedName = 'Test Player';
            mockLoadPlayerName.mockReturnValue(expectedName);

            const result = loadPlayerName();

            expect(mockLoadPlayerName).toHaveBeenCalledOnce();
            expect(result).toBe(expectedName);
        });

        it('should return null when storage returns null', () => {
            mockLoadPlayerName.mockReturnValue(null);

            const result = loadPlayerName();

            expect(mockLoadPlayerName).toHaveBeenCalledOnce();
            expect(result).toBeNull();
        });
    });

    describe('savePlayerName', () => {
        it('should call storage.savePlayerName with the provided name', () => {
            const playerName = 'New Player';

            savePlayerName(playerName);

            expect(mockSavePlayerName).toHaveBeenCalledOnce();
            expect(mockSavePlayerName).toHaveBeenCalledWith(playerName);
        });

        it('should handle empty string', () => {
            savePlayerName('');

            expect(mockSavePlayerName).toHaveBeenCalledOnce();
            expect(mockSavePlayerName).toHaveBeenCalledWith('');
        });

        it('should handle names with whitespace', () => {
            const playerName = '  Player With Spaces  ';

            savePlayerName(playerName);

            expect(mockSavePlayerName).toHaveBeenCalledOnce();
            expect(mockSavePlayerName).toHaveBeenCalledWith(playerName);
        });
    });

    describe('saveGameCreator', () => {
        it('should persist creator info under single key and load returns it for matching gameId', () => {
            const gameId = 'test-game-123';
            const creatorInfo: GameCreatorInfo = {
                playerId: 'player-1',
                playerSlotIndex: 0,
                playerName: 'Creator',
                isCreator: true
            };

            saveGameCreator(gameId, creatorInfo);

            expect(loadGameCreator(gameId)).toEqual(creatorInfo);
        });

        it('should handle GameCreatorInfo with isCreator false', () => {
            const gameId = 'test-game-456';
            const creatorInfo: GameCreatorInfo = {
                playerId: 'player-2',
                playerSlotIndex: 1,
                playerName: 'Not Creator',
                isCreator: false
            };

            saveGameCreator(gameId, creatorInfo);

            const loaded = loadGameCreator(gameId);
            expect(loaded).toEqual(creatorInfo);
            expect(loaded?.isCreator).toBe(false);
        });

        it('should overwrite previous game when saving another (single key)', () => {
            const gameId1 = 'game-1';
            const gameId2 = 'game-2';
            const info1: GameCreatorInfo = {
                playerId: 'player-1',
                playerSlotIndex: 0,
                playerName: 'Creator 1',
                isCreator: true
            };
            const info2: GameCreatorInfo = {
                playerId: 'player-2',
                playerSlotIndex: 1,
                playerName: 'Creator 2',
                isCreator: true
            };

            saveGameCreator(gameId1, info1);
            saveGameCreator(gameId2, info2);

            expect(loadGameCreator(gameId1)).toBeNull();
            expect(loadGameCreator(gameId2)).toEqual(info2);
        });
    });

    describe('loadGameCreator', () => {
        it('should return persisted info when gameId matches', () => {
            const gameId = 'test-game-123';
            const expectedInfo: GameCreatorInfo = {
                playerId: 'player-1',
                playerSlotIndex: 0,
                playerName: 'Creator',
                isCreator: true
            };
            saveGameCreator(gameId, expectedInfo);

            const result = loadGameCreator(gameId);

            expect(result).toEqual(expectedInfo);
        });

        it('should return null when storage is empty', () => {
            const result = loadGameCreator('non-existent-game');
            expect(result).toBeNull();
        });

        it('should return null when gameId does not match stored game', () => {
            saveGameCreator('stored-game', {
                playerId: 'p1',
                playerSlotIndex: 0,
                playerName: 'Creator',
                isCreator: true
            });

            expect(loadGameCreator('other-game')).toBeNull();
            expect(loadGameCreator('stored-game')).not.toBeNull();
        });

        it('should default isCreator to false when missing in stored data', () => {
            const gameId = 'test-game';
            saveGameCreator(gameId, {
                playerId: 'p1',
                playerSlotIndex: 0,
                playerName: 'Creator',
                isCreator: false
            });
            const raw = localStorage.getItem(CREATOR_KEY);
            const parsed = JSON.parse(raw!);
            delete parsed.isCreator;
            localStorage.setItem(CREATOR_KEY, JSON.stringify(parsed));

            const result = loadGameCreator(gameId);
            expect(result?.isCreator).toBe(false);
        });
    });

    describe('clearGameCreator', () => {
        it('should remove creator key so load returns null', () => {
            saveGameCreator('test-game', {
                playerId: 'p1',
                playerSlotIndex: 0,
                playerName: 'Creator',
                isCreator: true
            });

            clearGameCreator('test-game');

            expect(loadGameCreator('test-game')).toBeNull();
        });

        it('should accept any gameId (single key cleared)', () => {
            saveGameCreator('game-a', {
                playerId: 'p1',
                playerSlotIndex: 0,
                playerName: 'Creator',
                isCreator: true
            });

            clearGameCreator('game-b');

            expect(loadGameCreator('game-a')).toBeNull();
        });
    });

    describe('integration scenarios', () => {
        it('should handle save and load workflow', () => {
            const gameId = 'test-game-123';
            const creatorInfo: GameCreatorInfo = {
                playerId: 'player-1',
                playerSlotIndex: 0,
                playerName: 'Creator',
                isCreator: true
            };

            saveGameCreator(gameId, creatorInfo);
            const loaded = loadGameCreator(gameId);
            expect(loaded).toEqual(creatorInfo);
            expect(loaded?.isCreator).toBe(true);
        });

        it('should handle save, load, and clear workflow', () => {
            const gameId = 'test-game-456';
            const creatorInfo: GameCreatorInfo = {
                playerId: 'player-2',
                playerSlotIndex: 1,
                playerName: 'Creator',
                isCreator: false
            };

            saveGameCreator(gameId, creatorInfo);
            expect(loadGameCreator(gameId)).toEqual(creatorInfo);

            clearGameCreator(gameId);
            expect(loadGameCreator(gameId)).toBeNull();
        });

        it('should keep only latest game (single key)', () => {
            const gameId1 = 'game-1';
            const gameId2 = 'game-2';
            const creator1: GameCreatorInfo = {
                playerId: 'player-1',
                playerSlotIndex: 0,
                playerName: 'Creator 1',
                isCreator: true
            };
            const creator2: GameCreatorInfo = {
                playerId: 'player-2',
                playerSlotIndex: 1,
                playerName: 'Creator 2',
                isCreator: true
            };

            saveGameCreator(gameId1, creator1);
            saveGameCreator(gameId2, creator2);

            expect(loadGameCreator(gameId1)).toBeNull();
            expect(loadGameCreator(gameId2)).toEqual(creator2);
        });
    });

    describe('GameCreatorInfo type extension', () => {
        it('should accept GameCreatorInfo with isCreator property', () => {
            const gameId = 'test-game';
            const creatorInfo: GameCreatorInfo = {
                playerId: 'player-1',
                playerSlotIndex: 0,
                playerName: 'Creator',
                isCreator: true
            };

            saveGameCreator(gameId, creatorInfo);
            const loaded = loadGameCreator(gameId);
            expect(loaded?.isCreator).toBe(true);
        });

        it('should handle isCreator as false', () => {
            const gameId = 'test-game';
            const creatorInfo: GameCreatorInfo = {
                playerId: 'player-1',
                playerSlotIndex: 0,
                playerName: 'Not Creator',
                isCreator: false
            };

            saveGameCreator(gameId, creatorInfo);
            const loaded = loadGameCreator(gameId);
            expect(loaded?.isCreator).toBe(false);
        });
    });
});
