import { describe, it, expect } from 'vitest';
import { validateStoredCreator, validatePlayerName } from './waitingRoomValidation.js';
import type { PendingGameData } from '#lib/game/entities/gameTypes.js';
import type { GameCreatorInfo } from './clientStorage.js';

describe('waitingRoomValidation', () => {
    describe('validateStoredCreator', () => {
        it('does not resume a seat that has been reassigned to another player', () => {
            const game = {
                status: 'PENDING',
                players: [{ slotIndex: 1, name: 'New guest' }]
            } as PendingGameData;

            expect(
                validateStoredCreator(game, {
                    playerId: '1',
                    playerName: 'Former guest',
                    isCreator: false,
                    playerSlotIndex: 1
                }).shouldClearCreatorInfo
            ).toBe(true);
        });

        it('clears creator info when player not in game', () => {
            const game = {
                gameId: 'test-game',
                players: [{ slotIndex: 0, name: 'Host' }]
            } as unknown as PendingGameData;

            const creatorInfo: GameCreatorInfo = {
                playerId: '1',
                playerName: 'Player',
                isCreator: false,
                playerSlotIndex: 1
            };

            const result = validateStoredCreator(game, creatorInfo);

            expect(result.isValid).toBe(false);
            expect(result.shouldClearCreatorInfo).toBe(true);
            expect(result.errorMessage).toBe('Stored player data is outdated');
        });

        it('clears creator info when claiming to be creator but not in host slot', () => {
            const game = {
                gameId: 'test-game',
                players: [
                    { slotIndex: 0, name: 'Host' },
                    { slotIndex: 1, name: 'Joiner' }
                ],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set' as const, name: 'Host' },
                        { slotIndex: 1, type: 'Open' as const, name: 'Player 2' }
                    ]
                }
            } as unknown as PendingGameData;

            const creatorInfo: GameCreatorInfo = {
                playerId: '1',
                playerName: 'Joiner',
                isCreator: true,
                playerSlotIndex: 1 // Claiming creator but in Open slot
            };

            const result = validateStoredCreator(game, creatorInfo);

            expect(result.isValid).toBe(false);
            expect(result.shouldClearCreatorInfo).toBe(true);
            expect(result.errorMessage).toBe('You are not the creator of this game');
        });

        it('accepts valid creator info in host slot', () => {
            const game = {
                gameId: 'test-game',
                players: [{ slotIndex: 0, name: 'Host' }],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set' as const, name: 'Host' },
                        { slotIndex: 1, type: 'Open' as const, name: 'Player 2' }
                    ]
                }
            } as unknown as PendingGameData;

            const creatorInfo: GameCreatorInfo = {
                playerId: '0',
                playerName: 'Host',
                isCreator: true,
                playerSlotIndex: 0
            };

            const result = validateStoredCreator(game, creatorInfo);

            expect(result.isValid).toBe(true);
            expect(result.shouldClearCreatorInfo).toBe(false);
        });

        it('accepts non-creator in game', () => {
            const game = {
                gameId: 'test-game',
                players: [
                    { slotIndex: 0, name: 'Host' },
                    { slotIndex: 1, name: 'Joiner' }
                ],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set' as const, name: 'Host' },
                        { slotIndex: 1, type: 'Open' as const, name: 'Player 2' }
                    ]
                }
            } as unknown as PendingGameData;

            const creatorInfo: GameCreatorInfo = {
                playerId: '1',
                playerName: 'Joiner',
                isCreator: false,
                playerSlotIndex: 1
            };

            const result = validateStoredCreator(game, creatorInfo);

            expect(result.isValid).toBe(true);
            expect(result.shouldClearCreatorInfo).toBe(false);
        });
    });

    describe('validatePlayerName', () => {
        it('rejects name matching existing player', () => {
            const game = {
                gameId: 'test-game',
                players: [
                    { slotIndex: 0, name: 'Alice' },
                    { slotIndex: 1, name: 'Bob' }
                ],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set' as const, name: 'Alice' },
                        { slotIndex: 1, type: 'Open' as const, name: 'Player 2' }
                    ]
                }
            } as unknown as PendingGameData;

            const result = validatePlayerName(game, 'bob', null);

            expect(result.isValid).toBe(false);
            expect(result.shouldClearPlayerName).toBe(true);
            expect(result.errorMessage).toContain('bob');
            expect(result.errorMessage).toContain('taken');
        });

        it('rejects name matching host slot', () => {
            const game = {
                gameId: 'test-game',
                players: [{ slotIndex: 0, name: 'Alice' }],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set' as const, name: 'Alice' },
                        { slotIndex: 1, type: 'Open' as const, name: 'Player 2' }
                    ]
                }
            } as unknown as PendingGameData;

            const result = validatePlayerName(game, 'Alice', null);

            expect(result.isValid).toBe(false);
            expect(result.shouldClearPlayerName).toBe(true);
        });

        it('accepts unique name', () => {
            const game = {
                gameId: 'test-game',
                players: [{ slotIndex: 0, name: 'Alice' }],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set' as const, name: 'Alice' },
                        { slotIndex: 1, type: 'Open' as const, name: 'Player 2' }
                    ]
                }
            } as unknown as PendingGameData;

            const result = validatePlayerName(game, 'Charlie', null);

            expect(result.isValid).toBe(true);
            expect(result.shouldClearPlayerName).toBe(false);
        });

        it('skips validation when already in game', () => {
            const game = {
                gameId: 'test-game',
                players: [{ slotIndex: 0, name: 'Alice' }]
            } as unknown as PendingGameData;

            const result = validatePlayerName(game, 'Alice', 0);

            expect(result.isValid).toBe(true);
            expect(result.shouldClearPlayerName).toBe(false);
        });
    });
});
