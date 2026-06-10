import { describe, it, expect } from 'vitest';
import { combatHostilesForAnchorSlot } from './combatHostiles';
import type { GameRecord } from '../../types';
import { createStarterSheet } from '../../lifecycle/phases';

describe('combatHostilesForAnchorSlot', () => {
    it('includes map presences when no blueprint monsters are in the room', () => {
        const game: GameRecord = {
            gameId: 'presence-dragon',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 4,
            players: [],
            createdAt: Date.now(),
            dnd: {
                scenarioId: 'test',
                difficulty: 'medium',
                sheets: { '0': createStarterSheet(0, 'Bar', 'Fighter', 'Human') },
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: [],
                explorationMap: {
                    locations: { waterfall: { id: 'waterfall', label: 'Waterfall', x: 0, y: 0 } },
                    connections: [],
                    positions: { '0': 'waterfall' },
                    exploredBySlot: { '0': ['waterfall'] },
                    presences: {
                        waterfall: [
                            { entityId: 'dragon', label: 'Dragon', count: 1 }
                        ]
                    }
                }
            }
        };

        const hostiles = combatHostilesForAnchorSlot(game, 0);
        expect(hostiles).toEqual([
            { refId: 'dragon', entityId: 'dragon', label: 'Dragon' }
        ]);
    });

    it('includes hidden blueprint monsters when includeUnrevealed is true', () => {
        const game: GameRecord = {
            gameId: 'hidden-hostile',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 4,
            players: [],
            createdAt: Date.now(),
            dnd: {
                scenarioId: 'test',
                difficulty: 'easy',
                sheets: { '0': createStarterSheet(0, 'Bari', 'Fighter', 'Human') },
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: [],
                campaignLevels: {
                    mode: 'blueprint',
                    activeLevelId: 'level-1',
                    levelsById: {
                        'level-1': {
                            blueprint: {
                                id: 'level-1',
                                rooms: [{ id: 'cave', label: 'Cave' }],
                                connections: [],
                                entities: [
                                    {
                                        id: 'scuttler-0',
                                        kind: 'monster',
                                        roomId: 'cave',
                                        label: 'Scuttling Creature',
                                        count: 1,
                                        entityId: 'scuttler'
                                    }
                                ]
                            },
                            revealState: {
                                revealedRoomIds: ['cave'],
                                entityStates: { 'scuttler-0': 'hidden' }
                            }
                        }
                    }
                },
                explorationMap: {
                    locations: { cave: { id: 'cave', label: 'Cave', x: 0, y: 0 } },
                    connections: [],
                    positions: { '0': 'cave' },
                    exploredBySlot: { '0': ['cave'] }
                }
            }
        };

        expect(combatHostilesForAnchorSlot(game, 0)).toEqual([]);
        expect(combatHostilesForAnchorSlot(game, 0, { includeUnrevealed: true })).toEqual([
            {
                refId: 'scuttler-0',
                entityId: 'scuttler',
                label: 'Scuttling Creature'
            }
        ]);
    });
});
