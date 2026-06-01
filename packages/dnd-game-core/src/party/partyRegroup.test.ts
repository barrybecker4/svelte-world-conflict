import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '../types';
import { createStarterSheet } from '../lifecycle/phases';
import { createUnifiedPartyLayout, splitGroup } from './partyLayout';
import {
    applyPartyRegroup,
    occupiedSlots,
    regroupIfAllPartySlotsCoLocated,
    shareExplorationOnPartyRegroup
} from './partyRegroup';
import { createExplorationMap } from '../map/explorationMap';

function splitPartyGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'regroup',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [
            { slotIndex: 0, name: 'A', color: '#f00' },
            { slotIndex: 1, name: 'B', color: '#0f0' }
        ],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': createStarterSheet(0, 'A', 'Fighter'),
                '1': createStarterSheet(1, 'B', 'Wizard')
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            party: createUnifiedPartyLayout([0, 1])
        }
    };
    game.dnd.party = splitGroup(game.dnd.party!, 0, [0]);
    return game;
}

describe('occupiedSlots', () => {
    it('returns numeric sheet keys', () => {
        const game = splitPartyGame();
        expect(occupiedSlots(game).sort()).toEqual([0, 1]);
    });
});

describe('shareExplorationOnPartyRegroup', () => {
    it('unions explored locations across slots', () => {
        const game = splitPartyGame();
        game.dnd.explorationMap = createExplorationMap([0, 1], {
            id: 'start',
            label: 'Start',
            x: 0,
            y: 0
        })!;
        game.dnd.explorationMap.exploredBySlot['0'] = ['start', 'east'];
        game.dnd.explorationMap.exploredBySlot['1'] = ['start', 'west'];
        shareExplorationOnPartyRegroup(game);
        expect(game.dnd.explorationMap.exploredBySlot['0']).toContain('west');
        expect(game.dnd.explorationMap.exploredBySlot['1']).toContain('east');
    });
});

describe('applyPartyRegroup', () => {
    it('returns false when party is already unified', () => {
        const game = splitPartyGame();
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        expect(applyPartyRegroup(game, 1000, 'Regrouped')).toBe(false);
    });

    it('merges groups, posts system chat, and shares exploration', () => {
        vi.stubGlobal(
            'crypto',
            { randomUUID: () => 'uuid-regroup' } as unknown as Crypto
        );
        const game = splitPartyGame();
        game.dnd.explorationMap = createExplorationMap([0, 1], {
            id: 'start',
            label: 'Start',
            x: 0,
            y: 0
        })!;
        game.dnd.explorationMap.exploredBySlot['0'] = ['start', 'secret-a'];
        game.dnd.explorationMap.exploredBySlot['1'] = ['start'];

        const applied = applyPartyRegroup(game, 5000, 'The party reunites.');
        expect(applied).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(1);
        expect(game.dnd.party!.groups[0]!.memberSlots).toEqual([0, 1]);
        const system = game.dnd.chatTail.find((m) => m.kind === 'system');
        expect(system?.text).toBe('The party reunites.');
        expect(game.dnd.explorationMap.exploredBySlot['1']).toContain('secret-a');
        vi.unstubAllGlobals();
    });
});

describe('regroupIfAllPartySlotsCoLocated', () => {
    it('merges split groups when all PCs share one room', () => {
        const game = splitPartyGame();
        game.dnd.explorationMap = createExplorationMap([0, 1], {
            id: 'entry',
            label: 'Entry',
            x: 0,
            y: 0
        })!;
        game.dnd.explorationMap.positions['0'] = 'entry';
        game.dnd.explorationMap.positions['1'] = 'entry';

        expect(regroupIfAllPartySlotsCoLocated(game, 9000)).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });
});
