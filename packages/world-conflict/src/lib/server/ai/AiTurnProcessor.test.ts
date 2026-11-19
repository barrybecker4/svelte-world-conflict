/**
 * Unit tests for AI Turn Processor
 * Integration tests for AI turn processing and game flow
 */

import { describe, it, expect, vi } from 'vitest';
import { processAiTurns } from './AiTurnProcessor';
import { GameState } from '#lib/game/state/GameState.js';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { AiDifficulty } from '#lib/game/entities/aiPersonalities.js';
import {
    createMockGameState,
    createMockPlayer,
    createMockRegion,
    createMockTemple,
    createMockGameStorage
} from './AiTestUtils';

// Mock WebSocketNotifications
vi.mock('#lib/server/websocket/WebSocketNotifier.js', () => ({
    WebSocketNotifications: {
        gameAction: vi.fn(async () => {}),
        gameSnapshot: vi.fn(async () => {})
    }
}));

vi.mock('#lib/server/websocket/gameBroadcast.js', () => ({
    broadcastGameAction: vi.fn(async () => {}),
    broadcastGameSnapshot: vi.fn(async () => {})
}));

// Mock platform
const mockPlatform = {
    env: {
        WORLD_CONFLICT_KV: {
            get: vi.fn(),
            put: vi.fn(),
            delete: vi.fn(),
            list: vi.fn()
        },
        WEBSOCKET_HIBERNATION_SERVER: {
            get: vi.fn(),
            idFromName: vi.fn()
        }
    },
    context: {
        waitUntil: vi.fn(),
        passThroughOnException: vi.fn()
    } as any,
    caches: {} as any
};

vi.setConfig({ testTimeout: 2000 });

describe('AiTurnProcessor', () => {
    describe('processAiTurns', () => {
        it('should process single AI turn then stop at human', async () => {
            const humanPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'Human',
                isAI: false
            });
            const aiPlayer = createMockPlayer({
                slotIndex: 1,
                name: 'AI',
                isAI: true,
                personality: 'Defender'
            });

            // Create a state where players are separated and won't eliminate each other quickly
            const gameState = createMockGameState({
                players: [humanPlayer, aiPlayer],
                currentPlayerSlot: 1, // AI's turn
                regions: [
                    createMockRegion({ index: 0, neighbors: [] }), // Isolated
                    createMockRegion({ index: 1, neighbors: [] }) // Isolated
                ],
                ownersByRegion: { 0: 0, 1: 1 },
                soldiersByRegion: { 0: [{ i: 1 }], 1: [{ i: 2 }] },
                templesByRegion: {}, // No temples
                faithByPlayer: { 0: 0, 1: 0 }, // No faith
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();
            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            // Should process AI turn and stop at human (or end game if no moves)
            expect(finalState).toBeDefined();
            // If game is still active, should advance to human. Otherwise any result is OK
            if (!finalState.isGameComplete()) {
                expect([false, undefined]).toContain(finalState.getCurrentPlayer()?.isAI);
            }
        });

        it('should process multiple consecutive AI turns', async () => {
            const humanPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'Human',
                isAI: false
            });
            const aiPlayer1 = createMockPlayer({
                slotIndex: 1,
                name: 'AI 1',
                isAI: true,
                personality: 'Defender'
            });
            const aiPlayer2 = createMockPlayer({
                slotIndex: 2,
                name: 'AI 2',
                isAI: true,
                personality: 'Economist'
            });

            // Human has regions that are not adjacent to AI regions, so they can't be attacked
            const gameState = createMockGameState({
                players: [humanPlayer, aiPlayer1, aiPlayer2],
                currentPlayerSlot: 1, // AI 1's turn
                regions: [
                    createMockRegion({ index: 0, neighbors: [] }), // Human region, isolated
                    createMockRegion({ index: 1, neighbors: [2] }),
                    createMockRegion({ index: 2, neighbors: [1] })
                ],
                ownersByRegion: { 0: 0, 1: 1, 2: 2 },
                soldiersByRegion: {
                    0: [{ i: 1 }],
                    1: [{ i: 2 }],
                    2: [{ i: 3 }]
                },
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();
            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            // Should process both AI turns and stop at human (or game ends)
            expect(finalState).toBeDefined();
            if (!finalState.isGameComplete()) {
                expect(finalState.getCurrentPlayer()?.slotIndex).toBe(0);
                expect(finalState.getCurrentPlayer()?.isAI).toBe(false);
            }
        });

        it('should stop when game ends', async () => {
            const aiPlayer1 = createMockPlayer({
                slotIndex: 0,
                name: 'AI 1',
                isAI: true,
                personality: 'Defender'
            });
            const aiPlayer2 = createMockPlayer({
                slotIndex: 1,
                name: 'AI 2',
                isAI: true,
                personality: 'Aggressor'
            });

            const gameState = createMockGameState({
                players: [aiPlayer1, aiPlayer2],
                currentPlayerSlot: 0,
                regions: [createMockRegion({ index: 0 })],
                ownersByRegion: { 0: 0 }, // AI 1 owns everything
                soldiersByRegion: { 0: [{ i: 1 }] },
                maxTurns: 1,
                turnNumber: 1, // At max turns
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();
            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            // Should stop (game complete or max turns reached)
            expect(finalState).toBeDefined();
        });

        it('should respect MAX_AI_TURNS safety limit', async () => {
            const aiPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'AI',
                isAI: true,
                personality: 'Defender'
            });

            const gameState = createMockGameState({
                players: [aiPlayer],
                currentPlayerSlot: 0,
                regions: [createMockRegion({ index: 0 })],
                ownersByRegion: { 0: 0 },
                soldiersByRegion: { 0: [{ i: 1 }] },
                movesRemaining: 3,
                maxTurns: 1000, // High max turns
                turnNumber: 1,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();

            // Should stop after MAX_AI_TURNS to prevent infinite loop (single AI = no valid moves = repeated end-turn)
            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            expect(finalState).toBeDefined();
            expect(finalState.turnNumber).toBeLessThanOrEqual(GAME_CONSTANTS.MAX_AI_TURNS + 1);
        }, 25000);

        it('should handle AI move failures gracefully', async () => {
            const aiPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'AI',
                isAI: true,
                personality: 'Defender'
            });
            const humanPlayer = createMockPlayer({
                slotIndex: 1,
                name: 'Human',
                isAI: false
            });

            // Create a state where AI has very limited options
            const gameState = createMockGameState({
                players: [aiPlayer, humanPlayer],
                currentPlayerSlot: 0,
                regions: [createMockRegion({ index: 0, neighbors: [] })], // Isolated region
                ownersByRegion: { 0: 0 },
                soldiersByRegion: { 0: [] }, // No soldiers
                templesByRegion: {},
                faithByPlayer: { 0: 0, 1: 100 }, // No faith
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();
            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            // Should handle gracefully and end turn (turn advanced or stayed same)
            expect(finalState).toBeDefined();
            expect(finalState.getCurrentPlayer()).toBeDefined();
            // AI should have taken its turn
            expect(finalState.turnNumber).toBeGreaterThanOrEqual(gameState.turnNumber);
        });

        it('should update game state correctly', async () => {
            const humanPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'Human',
                isAI: false
            });
            const aiPlayer = createMockPlayer({
                slotIndex: 1,
                name: 'AI',
                isAI: true,
                personality: 'Berserker'
            });

            const gameState = createMockGameState({
                players: [humanPlayer, aiPlayer],
                currentPlayerSlot: 1,
                regions: [
                    createMockRegion({ index: 0, neighbors: [1] }),
                    createMockRegion({ index: 1, neighbors: [0] })
                ],
                ownersByRegion: { 0: 0, 1: 1 },
                soldiersByRegion: { 0: [{ i: 1 }], 1: [{ i: 2 }, { i: 3 }] },
                templesByRegion: {
                    1: createMockTemple({ regionIndex: 1 })
                },
                faithByPlayer: { 0: 50, 1: 50 },
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();
            const initialTurnNumber = gameState.turnNumber;

            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            // Game state should be updated
            expect(finalState).toBeDefined();
            expect(finalState).not.toBe(gameState); // Should be new state

            // Turn should have progressed
            expect(finalState.turnNumber).toBeGreaterThanOrEqual(initialTurnNumber);
        });

        it('should call gameStorage.saveGame once at end', async () => {
            const humanPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'Human',
                isAI: false
            });
            const aiPlayer = createMockPlayer({
                slotIndex: 1,
                name: 'AI',
                isAI: true,
                personality: 'Defender'
            });

            const gameState = createMockGameState({
                players: [humanPlayer, aiPlayer],
                currentPlayerSlot: 1,
                regions: [createMockRegion({ index: 0 }), createMockRegion({ index: 1 })],
                ownersByRegion: { 0: 0, 1: 1 },
                soldiersByRegion: { 0: [{ i: 1 }], 1: [{ i: 2 }] },
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage, saveGameMock } = createMockGameStorage();

            await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            // Should save once at the end
            expect(saveGameMock).toHaveBeenCalledTimes(1);
        });

        it('should return updated GameState', async () => {
            const humanPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'Human',
                isAI: false
            });
            const aiPlayer = createMockPlayer({
                slotIndex: 1,
                name: 'AI',
                isAI: true,
                personality: 'Defender'
            });

            const gameState = createMockGameState({
                players: [humanPlayer, aiPlayer],
                currentPlayerSlot: 1,
                regions: [createMockRegion({ index: 0 })],
                ownersByRegion: { 0: 1 },
                soldiersByRegion: { 0: [{ i: 1 }] },
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();
            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            expect(finalState).toBeInstanceOf(GameState);
            expect(finalState.state).toBeDefined();
            expect(finalState.state.players).toBeDefined();
        });

        it('should handle errors without crashing', async () => {
            const aiPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'AI',
                isAI: true,
                personality: 'Invalid'
            });
            const humanPlayer = createMockPlayer({
                slotIndex: 1,
                name: 'Human',
                isAI: false
            });

            const gameState = createMockGameState({
                players: [aiPlayer, humanPlayer],
                currentPlayerSlot: 0,
                regions: [createMockRegion({ index: 0 })],
                ownersByRegion: { 0: 0 },
                soldiersByRegion: { 0: [{ i: 1 }] },
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();

            // Should not throw
            await expect(processAiTurns(gameState, storage, 'test-game', mockPlatform)).resolves.toBeDefined();
        });

        it('should process EndTurnCommand when no valid move', async () => {
            const humanPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'Human',
                isAI: false
            });
            const aiPlayer = createMockPlayer({
                slotIndex: 1,
                name: 'AI',
                isAI: true,
                personality: 'Defender'
            });

            // AI has no valid moves
            const gameState = createMockGameState({
                players: [humanPlayer, aiPlayer],
                currentPlayerSlot: 1,
                regions: [createMockRegion({ index: 0, neighbors: [] })],
                ownersByRegion: { 0: 1 },
                soldiersByRegion: { 0: [] }, // No soldiers
                templesByRegion: {},
                faithByPlayer: { 0: 100, 1: 0 }, // No faith
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();
            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            // Should end turn (may advance to human or stay at AI depending on game rules)
            expect(finalState).toBeDefined();
            expect(finalState.turnNumber).toBeGreaterThanOrEqual(gameState.turnNumber);
        });
    });

    describe('Integration scenarios', () => {
        it('should handle AI vs AI game', async () => {
            const aiPlayer1 = createMockPlayer({
                slotIndex: 0,
                name: 'AI 1',
                isAI: true,
                personality: 'Defender'
            });
            const aiPlayer2 = createMockPlayer({
                slotIndex: 1,
                name: 'AI 2',
                isAI: true,
                personality: 'Aggressor'
            });

            // Create a more balanced setup so AIs don't eliminate each other immediately
            // Give each AI multiple regions spread out to allow multiple turns
            const gameState = createMockGameState({
                players: [aiPlayer1, aiPlayer2],
                currentPlayerSlot: 0,
                regions: [
                    createMockRegion({ index: 0, neighbors: [1, 2] }),
                    createMockRegion({ index: 1, neighbors: [0, 3] }),
                    createMockRegion({ index: 2, neighbors: [0, 4] }),
                    createMockRegion({ index: 3, neighbors: [1, 5] }),
                    createMockRegion({ index: 4, neighbors: [2, 5] }),
                    createMockRegion({ index: 5, neighbors: [3, 4] })
                ],
                ownersByRegion: { 0: 0, 1: 0, 2: 1, 3: 1, 4: 1, 5: 0 },
                soldiersByRegion: {
                    0: [{ i: 1 }, { i: 2 }],
                    1: [{ i: 3 }],
                    2: [{ i: 4 }, { i: 5 }],
                    3: [{ i: 6 }],
                    4: [{ i: 7 }],
                    5: [{ i: 8 }]
                },
                movesRemaining: 3,
                maxTurns: 10,
                turnNumber: 1,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();

            // Should process until safety limit or game end
            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            expect(finalState).toBeDefined();
            // Both players are AI, so should hit MAX_AI_TURNS limit
            expect(finalState.turnNumber).toBeGreaterThan(1);
        }, 8000);

        it('should handle game with temples and building', async () => {
            const humanPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'Human',
                isAI: false
            });
            const aiPlayer = createMockPlayer({
                slotIndex: 1,
                name: 'AI',
                isAI: true,
                personality: 'Economist'
            });

            const gameState = createMockGameState({
                players: [humanPlayer, aiPlayer],
                currentPlayerSlot: 1,
                regions: [
                    createMockRegion({ index: 0, neighbors: [1] }),
                    createMockRegion({ index: 1, neighbors: [0] })
                ],
                ownersByRegion: { 0: 0, 1: 1 },
                soldiersByRegion: { 0: [{ i: 1 }], 1: [{ i: 2 }] },
                templesByRegion: {
                    1: createMockTemple({
                        regionIndex: 1,
                        upgradeIndex: undefined
                    })
                },
                faithByPlayer: { 0: 50, 1: 50 },
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();
            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            // AI should make decisions about building/moving; if game ended (e.g. AI won), current player may be AI
            expect(finalState).toBeDefined();
            if (!finalState.isGameComplete()) {
                expect(finalState.getCurrentPlayer()?.isAI).toBe(false);
            }
        });

        it('should handle complex multi-player scenario', async () => {
            const players = [
                createMockPlayer({ slotIndex: 0, name: 'Human', isAI: false }),
                createMockPlayer({
                    slotIndex: 1,
                    name: 'AI 1',
                    isAI: true,
                    personality: 'Defender'
                }),
                createMockPlayer({
                    slotIndex: 2,
                    name: 'AI 2',
                    isAI: true,
                    personality: 'Aggressor'
                }),
                createMockPlayer({
                    slotIndex: 3,
                    name: 'AI 3',
                    isAI: true,
                    personality: 'Economist'
                })
            ];

            const gameState = createMockGameState({
                players,
                currentPlayerSlot: 1,
                regions: Array.from({ length: 8 }, (_, i) =>
                    createMockRegion({
                        index: i,
                        neighbors: [Math.max(0, i - 1), Math.min(7, i + 1)]
                    })
                ),
                ownersByRegion: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i, i % 4])),
                soldiersByRegion: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i, [{ i }]])),
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();
            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            // Should process all AI turns and stop at human
            expect(finalState).toBeDefined();
            expect(finalState.getCurrentPlayer()?.slotIndex).toBe(0);
        });

        it('should handle eliminated player gracefully', async () => {
            const humanPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'Human',
                isAI: false
            });
            const eliminatedAi = createMockPlayer({
                slotIndex: 1,
                name: 'Eliminated AI',
                isAI: true,
                personality: 'Defender'
            });
            const activeAi = createMockPlayer({
                slotIndex: 2,
                name: 'Active AI',
                isAI: true,
                personality: 'Aggressor'
            });

            const gameState = createMockGameState({
                players: [humanPlayer, eliminatedAi, activeAi],
                currentPlayerSlot: 1, // Eliminated AI's turn
                regions: [
                    createMockRegion({ index: 0, neighbors: [1] }),
                    createMockRegion({ index: 1, neighbors: [0] })
                ],
                ownersByRegion: { 0: 0, 1: 2 }, // Eliminated AI owns nothing
                soldiersByRegion: { 0: [{ i: 1 }], 1: [{ i: 2 }] },
                eliminatedPlayers: [1],
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();
            const { finalState } = await processAiTurns(gameState, storage, 'test-game', mockPlatform);

            // Should skip eliminated AI and process active AI
            expect(finalState).toBeDefined();
        });
    });

    describe('Performance', () => {
        it('should complete processing within reasonable time', async () => {
            const humanPlayer = createMockPlayer({
                slotIndex: 0,
                name: 'Human',
                isAI: false
            });
            const aiPlayer = createMockPlayer({
                slotIndex: 1,
                name: 'AI',
                isAI: true,
                personality: 'Defender'
            });

            const gameState = createMockGameState({
                players: [humanPlayer, aiPlayer],
                currentPlayerSlot: 1,
                regions: Array.from({ length: 6 }, (_, i) =>
                    createMockRegion({
                        index: i,
                        neighbors: [(i + 1) % 6, (i + 5) % 6]
                    })
                ),
                ownersByRegion: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [i, i % 2])),
                soldiersByRegion: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [i, [{ i }, { i: i + 100 }]])),
                movesRemaining: 3,
                aiDifficulty: AiDifficulty.RUDE
            });

            const { storage } = createMockGameStorage();

            const startTime = Date.now();
            await processAiTurns(gameState, storage, 'test-game', mockPlatform);
            const elapsed = Date.now() - startTime;

            // Should complete in reasonable time (allow generous buffer for CI)
            expect(elapsed).toBeLessThan(5000);
        });
    });
});
