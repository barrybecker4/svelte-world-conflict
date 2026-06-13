import { describe, expect, it } from 'vitest';
import type { CharacterSheet, GameRecord, PendingLevelUp } from '@dnd/game-core/types';
import { mergeGameWhenIdle } from './mergeIncomingGameState';

function sheet(overrides: Partial<CharacterSheet> = {}): CharacterSheet {
    return {
        id: '0',
        ownerSlot: 0,
        name: 'A',
        class: 'Fighter',
        race: 'Human',
        gender: 'Female',
        level: 1,
        hp: { current: 10, max: 10 },
        ac: 16,
        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
        savingThrows: [],
        skills: [],
        inventory: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp: 250,
        gold: 0,
        notes: '',
        ...overrides
    };
}

function game(lastUpdateAt: number): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        lastUpdateAt,
        players: [{ slotIndex: 0, name: 'A', color: '#f00' }],
        dnd: {
            scenarioId: 'test',
            chatTail: [],
            sheets: { '0': sheet() },
            log: { compressedSummary: '', recentEvents: [] }
        },
        createdAt: 1
    };
}

const pending: PendingLevelUp = {
    targetLevel: 2,
    fromLevel: 1,
    steps: ['hp'],
    completedSteps: [],
    createdAt: 1
};

describe('mergeGameWhenIdle', () => {
    it('keeps pendingLevelUps from prev when incoming poll omits them', () => {
        const prev = game(2000);
        prev.dnd.pendingLevelUps = { '0': pending };
        prev.dnd.sheets['0']!.xp = 300;

        const incoming = game(1500);
        incoming.dnd.sheets['0']!.xp = 250;

        const result = mergeGameWhenIdle(prev, incoming, 0);
        expect(result.game.dnd.pendingLevelUps?.['0']?.targetLevel).toBe(2);
    });

    it('prefers incoming sheets when pending level-ups exist on prev', () => {
        const prev = game(1000);
        prev.dnd.pendingLevelUps = { '0': pending };

        const incoming = game(2000);
        incoming.dnd.sheets['0']!.xp = 300;

        const result = mergeGameWhenIdle(prev, incoming, 0);
        expect(result.game.dnd.sheets['0']?.xp).toBe(300);
        expect(result.game.dnd.pendingLevelUps?.['0']?.targetLevel).toBe(2);
    });
});
