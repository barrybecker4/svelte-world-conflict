import type { GameRecord } from '../../../types';

export const opening =
    'A narrow ravine opens into a grove where twisted trees lean over cracked stone. A worn stair descends into darkness.';

export function minimalGame(map: NonNullable<GameRecord['dnd']['explorationMap']>): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'A', color: '#f00' }],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 's0',
                    ownerSlot: 0,
                    name: 'A',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 14,
                    abilities: { STR: 14, DEX: 10, CON: 12, INT: 10, WIS: 10, CHA: 10 },
                    savingThrows: [],
                    skills: [],
                    inventory: [],
                    spells: [],
                    spellSlots: { byLevel: {} },
                    languages: ['Common'],
                    features: [],
                    conditions: [],
                    xp: 0,
                    gold: 0,
                    notes: ''
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            explorationMap: map,
            chatTail: []
        },
        createdAt: Date.now()
    };
}
