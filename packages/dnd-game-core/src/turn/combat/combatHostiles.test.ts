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
});
