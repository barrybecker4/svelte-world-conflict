/**
 * Unit tests for MoveReplayer
 * Tests move construction and state application logic
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MoveReplayer } from './MoveReplayer';
import type { GameStateData } from '$lib/game/entities/gameTypes';

// Mock requestAnimationFrame for Node environment
global.requestAnimationFrame = vi.fn(cb => {
    setTimeout(cb, 0);
    return 0;
});

// Mock dependencies to isolate unit tests
vi.mock('./MoveDetector', () => ({
    MoveDetector: class {
        detectMoves = vi.fn().mockReturnValue([]);
    }
}));

vi.mock('./FeedbackPlayer', () => ({
    FeedbackPlayer: class {
        playMovement = vi.fn();
        playRecruitment = vi.fn();
        playUpgrade = vi.fn();
        highlightRegion = vi.fn();
    }
}));

vi.mock('./BattleReplayCoordinator', () => ({
    BattleReplayCoordinator: class {
        setBattleAnimationSystem = vi.fn();
        playConquest = vi.fn();
    }
}));

vi.mock('./TaskQueue', () => ({
    animationQueue: {
        enqueue: vi.fn().mockImplementation(async (_priority, fn) => {
            await fn();
        })
    }
}));

describe('MoveReplayer', () => {
    let replayer: MoveReplayer;

    beforeEach(() => {
        vi.clearAllMocks();
        replayer = new MoveReplayer();
    });

    describe('constructMoveFromMetadata', () => {
        const baseState = {
            ownersByRegion: { 0: 0, 1: 1, 2: undefined },
            soldiersByRegion: {}
        } as unknown as GameStateData;

        describe('army_move type', () => {
            it('should construct a movement when ownership does not change', () => {
                const moveData = {
                    type: 'army_move' as const,
                    sourceRegion: 0,
                    targetRegion: 0, // Same owner
                    soldierCount: 3
                };

                const result = replayer.constructMoveFromMetadata(moveData, baseState, baseState);

                expect(result).toEqual({
                    type: 'movement',
                    regionIndex: 0,
                    sourceRegion: 0,
                    soldierCount: 3
                });
            });

            it('should construct a conquest when ownership changes', () => {
                const previousState = {
                    ownersByRegion: { 5: 1 },
                    soldiersByRegion: {}
                } as unknown as GameStateData;
                const newState = {
                    ownersByRegion: { 5: 0 },
                    soldiersByRegion: {}
                } as unknown as GameStateData;
                const moveData = {
                    type: 'army_move' as const,
                    sourceRegion: 4,
                    targetRegion: 5,
                    soldierCount: 5
                };

                const result = replayer.constructMoveFromMetadata(moveData, newState, previousState);

                expect(result).toEqual({
                    type: 'conquest',
                    regionIndex: 5,
                    sourceRegion: 4,
                    soldierCount: 5,
                    oldOwner: 1,
                    newOwner: 0,
                    oldCount: 0,
                    newCount: 0
                });
            });

            it('should construct a conquest when taking neutral territory', () => {
                const previousState = {
                    ownersByRegion: {},
                    soldiersByRegion: {}
                } as unknown as GameStateData;
                const newState = {
                    ownersByRegion: { 3: 0 },
                    soldiersByRegion: {}
                } as unknown as GameStateData;
                const moveData = {
                    type: 'army_move' as const,
                    sourceRegion: 2,
                    targetRegion: 3,
                    soldierCount: 2
                };

                const result = replayer.constructMoveFromMetadata(moveData, newState, previousState);

                expect(result).toEqual({
                    type: 'conquest',
                    regionIndex: 3,
                    sourceRegion: 2,
                    soldierCount: 2,
                    oldOwner: undefined,
                    newOwner: 0,
                    oldCount: 0,
                    newCount: 0
                });
            });

            it('should infer sourceRegion when metadata omits it (avoids soldiers-move-back glitch)', () => {
                const previousState = {
                    ownersByRegion: { 4: 0, 5: undefined },
                    soldiersByRegion: { 4: [{ i: 1 }, { i: 2 }, { i: 3 }, { i: 4 }, { i: 5 }, { i: 6 }], 5: [] },
                    regions: [
                        { index: 4, neighbors: [3, 5] },
                        { index: 5, neighbors: [4] }
                    ]
                } as unknown as GameStateData;
                const newState = {
                    ownersByRegion: { 4: 0, 5: 0 },
                    soldiersByRegion: { 4: [{ i: 1 }, { i: 2 }, { i: 3 }], 5: [{ i: 4 }, { i: 5 }, { i: 6 }] },
                    regions: previousState.regions
                } as unknown as GameStateData;
                const moveData = {
                    type: 'army_move' as const,
                    targetRegion: 5,
                    soldierCount: 3
                    // sourceRegion omitted - should be inferred as 4
                };

                const result = replayer.constructMoveFromMetadata(moveData, newState, previousState);

                expect(result.type).toBe('conquest');
                expect(result.regionIndex).toBe(5);
                expect(result.sourceRegion).toBe(4);
                expect(result.soldierCount).toBe(3);
            });

            it('should default soldierCount to 0 when not provided', () => {
                const moveData = {
                    type: 'army_move' as const,
                    sourceRegion: 0,
                    targetRegion: 0
                    // soldierCount not provided
                };

                const result = replayer.constructMoveFromMetadata(moveData, baseState, baseState);

                expect(result.soldierCount).toBe(0);
            });
        });

        describe('recruit type', () => {
            it('should construct a recruitment move', () => {
                const moveData = {
                    type: 'recruit' as const,
                    targetRegion: 7
                };

                const result = replayer.constructMoveFromMetadata(moveData, baseState, baseState);

                expect(result).toEqual({
                    type: 'recruitment',
                    regionIndex: 7
                });
            });
        });

        describe('upgrade type', () => {
            it('should construct an upgrade move', () => {
                const moveData = {
                    type: 'upgrade' as const,
                    targetRegion: 4
                };

                const result = replayer.constructMoveFromMetadata(moveData, baseState, baseState);

                expect(result).toEqual({
                    type: 'upgrade',
                    regionIndex: 4
                });
            });
        });

        describe('unknown type', () => {
            it('should throw error for unknown move type', () => {
                const moveData = {
                    type: 'unknown' as any,
                    targetRegion: 0
                };

                expect(() => replayer.constructMoveFromMetadata(moveData, baseState, baseState)).toThrow(
                    'Unknown move type: unknown'
                );
            });
        });
    });

    describe('applyMoveToState', () => {
        it('should transfer soldiers from source to target for movement', () => {
            const state = {
                soldiersByRegion: {
                    0: [{ i: 1 }, { i: 2 }, { i: 3 }],
                    1: [{ i: 4 }]
                },
                ownersByRegion: { 0: 0, 1: 0 }
            } as unknown as GameStateData;

            const move = {
                type: 'movement' as const,
                regionIndex: 1,
                sourceRegion: 0,
                soldierCount: 2
            };

            const result = replayer.applyMoveToState(state, move);

            expect(result.soldiersByRegion![0]).toHaveLength(1);
            expect(result.soldiersByRegion![1]).toHaveLength(3);
            // Should take from end (soldiers 2 and 3)
            expect(result.soldiersByRegion![0]).toEqual([{ i: 1 }]);
        });

        it('should update ownership for conquest moves', () => {
            const state = {
                soldiersByRegion: {
                    0: [{ i: 1 }, { i: 2 }],
                    1: []
                },
                ownersByRegion: { 0: 0, 1: 1 }
            } as unknown as GameStateData;

            const move = {
                type: 'conquest' as const,
                regionIndex: 1,
                sourceRegion: 0,
                soldierCount: 2,
                oldOwner: 1,
                newOwner: 0
            };

            const result = replayer.applyMoveToState(state, move);

            expect(result.ownersByRegion![1]).toBe(0);
        });

        it('should clear movement flags on transferred soldiers', () => {
            const state = {
                soldiersByRegion: {
                    0: [{ i: 1, movingToRegion: 5, attackedRegion: 3 }],
                    1: []
                },
                ownersByRegion: {}
            } as unknown as GameStateData;

            const move = {
                type: 'movement' as const,
                regionIndex: 1,
                sourceRegion: 0,
                soldierCount: 1
            };

            const result = replayer.applyMoveToState(state, move);

            expect(result.soldiersByRegion![1][0]).toEqual({
                i: 1,
                movingToRegion: undefined,
                attackedRegion: undefined
            });
        });

        it('should add one soldier to region for recruitment (so soldiers appear during playback)', () => {
            const state = {
                soldiersByRegion: { 0: [{ i: 1 }] },
                ownersByRegion: { 0: 0 }
            } as unknown as GameStateData;

            const move = {
                type: 'recruitment' as const,
                regionIndex: 0
            };

            const result = replayer.applyMoveToState(state, move);

            expect(result.soldiersByRegion![0]).toHaveLength(2);
            expect(result.soldiersByRegion![0][0]).toEqual({ i: 1 });
            expect(result.soldiersByRegion![0][1]).toMatchObject({ i: expect.any(Number) });
        });

        it('should not modify soldiers for upgrade', () => {
            const state = {
                soldiersByRegion: { 0: [{ i: 1 }] },
                ownersByRegion: { 0: 0 }
            } as unknown as GameStateData;

            const move = {
                type: 'upgrade' as const,
                regionIndex: 0
            };

            const result = replayer.applyMoveToState(state, move);

            expect(result.soldiersByRegion).toEqual(state.soldiersByRegion);
        });

        it('should handle missing source region gracefully', () => {
            const state = {
                soldiersByRegion: { 0: [{ i: 1 }] },
                ownersByRegion: {}
            } as unknown as GameStateData;

            const move = {
                type: 'movement' as const,
                regionIndex: 1,
                sourceRegion: undefined,
                soldierCount: 1
            };

            // Should not throw
            const result = replayer.applyMoveToState(state, move);
            expect(result).toBeDefined();
        });

        it('should not mutate the original state', () => {
            const state = {
                soldiersByRegion: {
                    0: [{ i: 1 }, { i: 2 }],
                    1: []
                },
                ownersByRegion: { 0: 0 }
            } as unknown as GameStateData;

            const move = {
                type: 'movement' as const,
                regionIndex: 1,
                sourceRegion: 0,
                soldierCount: 1
            };

            replayer.applyMoveToState(state, move);

            // Original state should be unchanged
            expect(state.soldiersByRegion[0]).toHaveLength(2);
            expect(state.soldiersByRegion[1]).toHaveLength(0);
        });
    });

    describe('replayMoves', () => {
        it('should not replay when previousState is null', async () => {
            const newState = { regions: [] } as unknown as GameStateData;
            await replayer.replayMoves(newState, null);
            // Should complete without error
        });

        it('should not replay when no moves detected', async () => {
            const previousState = {
                ownersByRegion: {},
                soldiersByRegion: {}
            } as unknown as GameStateData;
            const newState = {
                ownersByRegion: {},
                soldiersByRegion: {},
                regions: []
            } as unknown as GameStateData;

            await replayer.replayMoves(newState, previousState);
            // Should complete without error
        });

        it('should replay explicit move metadata from end-turn response', async () => {
            const previousState = {
                ownersByRegion: { 0: 0 },
                soldiersByRegion: { 0: [{ i: 1 }] },
                currentPlayerSlot: 0,
                turnNumber: 1
            } as unknown as GameStateData;

            const newState = {
                ownersByRegion: { 0: 0, 1: 0 },
                soldiersByRegion: { 0: [], 1: [{ i: 1 }] },
                regions: [],
                currentPlayerSlot: 1,
                turnNumber: 1
            } as unknown as GameStateData;

            await replayer.replayMovesGroupedByPlayer(
                newState,
                previousState,
                [1],
                async () => {},
                undefined,
                [
                    {
                        type: 'army_move' as const,
                        sourceRegion: 0,
                        targetRegion: 1,
                        soldierCount: 1
                    }
                ]
            );
        });

        it('should attach attack sequences from explicit replay metadata', async () => {
            const previousState = {
                ownersByRegion: { 0: 0 },
                soldiersByRegion: { 0: [{ i: 1 }] },
                currentPlayerSlot: 0,
                turnNumber: 1
            } as unknown as GameStateData;

            const attackSequence = [{ type: 'attack', damage: 1 }];
            const newState = {
                ownersByRegion: { 1: 0 },
                soldiersByRegion: { 0: [], 1: [{ i: 1 }] },
                regions: [{ index: 1 }],
                currentPlayerSlot: 1,
                turnNumber: 1
            } as unknown as GameStateData;

            await replayer.replayMovesGroupedByPlayer(
                newState,
                previousState,
                [1],
                async () => {},
                undefined,
                [
                    {
                        type: 'army_move' as const,
                        sourceRegion: 0,
                        targetRegion: 1,
                        soldierCount: 1,
                        attackSequence
                    }
                ]
            );
        });
    });

    describe('reconcileArmyMoveForReplay', () => {
        it('classifies defended attack as failed_attack when ownership unchanged', () => {
            const previousState = {
                ownersByRegion: { 0: 0, 1: 1 },
                soldiersByRegion: { 0: [{ i: 1 }, { i: 2 }, { i: 3 }], 1: [{ i: 4 }] },
                regions: [{ index: 0, neighbors: [1] }, { index: 1, neighbors: [0] }]
            } as unknown as GameStateData;

            const newState = {
                ownersByRegion: { 0: 0, 1: 1 },
                soldiersByRegion: { 0: [{ i: 1 }], 1: [{ i: 4 }] },
                regions: previousState.regions
            } as unknown as GameStateData;

            const attackSequence = [
                { floatingText: [{ text: 'Defended!', regionIdx: 1, color: '#fff', width: 7 }] }
            ];

            const move = replayer.reconcileArmyMoveForReplay(
                { type: 'army_move', sourceRegion: 0, targetRegion: 1, soldierCount: 2 },
                previousState,
                newState,
                {
                    type: 'armyMove',
                    slotIndex: 0,
                    source: 0,
                    destination: 1,
                    count: 2,
                    presentation: { attackSequence: attackSequence as any }
                }
            );

            expect(move.type).toBe('failed_attack');
            expect(move.targetRegion).toBe(1);
        });

        it('classifies ownership change as conquest', () => {
            const previousState = {
                ownersByRegion: { 0: 0, 1: 1 },
                soldiersByRegion: { 0: [{ i: 1 }, { i: 2 }], 1: [] },
                regions: [{ index: 0, neighbors: [1] }, { index: 1, neighbors: [0] }]
            } as unknown as GameStateData;

            const newState = {
                ownersByRegion: { 0: 0, 1: 0 },
                soldiersByRegion: { 0: [], 1: [{ i: 1 }, { i: 2 }] },
                regions: previousState.regions
            } as unknown as GameStateData;

            const move = replayer.reconcileArmyMoveForReplay(
                { type: 'army_move', sourceRegion: 0, targetRegion: 1, soldierCount: 2 },
                previousState,
                newState,
                { type: 'armyMove', slotIndex: 0, source: 0, destination: 1, count: 2 }
            );

            expect(move.type).toBe('conquest');
            expect(move.newOwner).toBe(0);
        });
        it('classifies each AI metadata move against its own before/after state', () => {
            const players = [
                { slotIndex: 0, name: 'Human', color: '#0f0', isAI: false },
                { slotIndex: 1, name: 'AI', color: '#f0f', isAI: true }
            ];
            const baseline = {
                players,
                currentPlayerSlot: 1,
                turnNumber: 1,
                movesRemaining: 3,
                ownersByRegion: { 0: 0, 1: 0, 2: 1 },
                soldiersByRegion: {
                    0: [{ i: 1 }, { i: 2 }, { i: 3 }],
                    1: [{ i: 4 }],
                    2: [{ i: 5 }, { i: 6 }]
                },
                regions: [
                    { index: 0, neighbors: [1] },
                    { index: 1, neighbors: [0, 2] },
                    { index: 2, neighbors: [1] }
                ],
                rngSeed: 'test-seed',
                rngState: 0
            } as unknown as GameStateData;

            const defendedSequence = [
                { floatingText: [{ text: 'Defended!', regionIdx: 1, color: '#0f0', width: 7 }] }
            ];

            const steps = replayer.buildMovesWithStatesFromMetadata(baseline, [
                {
                    type: 'army_move',
                    sourceRegion: 2,
                    targetRegion: 1,
                    soldierCount: 2,
                    attackSequence: defendedSequence
                }
            ]);

            expect(steps).toHaveLength(1);
            expect(steps[0].move.type).toBe('failed_attack');
            expect(steps[0].after.ownersByRegion?.[1]).toBe(0);
        });
    });
});
