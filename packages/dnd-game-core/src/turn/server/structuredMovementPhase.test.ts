import { describe, expect, it } from 'vitest';
import type { CharacterSheet, GameRecord } from '../../types';
import { createUnifiedPartyLayout } from '../../party/partyLayout';
import { applyStructuredMovementPhase } from './structuredMovementPhase';
import { buildWwikBeatPlan } from '../../dice/wwikRoll';
import type { ChatMessage } from '../../chat/types';

function stubSheet(): CharacterSheet {
    return {
        id: '0',
        ownerSlot: 0,
        name: 'Scholar',
        class: 'Wizard',
        race: 'Human',
        gender: 'Male',
        level: 1,
        hp: { current: 10, max: 10 },
        ac: 12,
        abilities: { STR: 8, DEX: 10, CON: 12, INT: 16, WIS: 14, CHA: 10 },
        savingThrows: [],
        skills: ['History'],
        inventory: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp: 0,
        gold: 0,
        notes: ''
    };
}

function stubGame(): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
        dnd: {
            scenarioId: 'test',
            sheets: { '0': stubSheet() },
            log: { compressedSummary: '', recentEvents: [] },
            party: createUnifiedPartyLayout([0]),
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('applyStructuredMovementPhase WWIK', () => {
    it('resolves rolls when oocOnlyBeat and oocKnowledgeBeat are both true', async () => {
        const userBatch: ChatMessage[] = [
            {
                id: 'm1',
                t: 1,
                authorSlot: 0,
                kind: 'ooc',
                text: 'What would I know?',
                oocIntent: { type: 'wwik', skill: 'History' }
            }
        ];
        const beatPlan = buildWwikBeatPlan({
            userBatch,
            sheet: stubSheet(),
            difficulty: 'easy'
        });
        const game = stubGame();
        const result = await applyStructuredMovementPhase({
            game,
            beatPlan,
            userBatch,
            presentSlots: [0],
            oocOnlyBeat: true,
            oocKnowledgeBeat: true,
            rng: () => 0.5
        });
        expect(result.resolvedRolls).toHaveLength(1);
        expect(result.validatedMovement.status).toBe('none');
    });

    it('skips rolls for plain OOC beats', async () => {
        const game = stubGame();
        const result = await applyStructuredMovementPhase({
            game,
            beatPlan: { movement: { status: 'none' }, rolls: [] },
            presentSlots: [0],
            oocOnlyBeat: true,
            oocKnowledgeBeat: false,
            rng: () => 0.5
        });
        expect(result.resolvedRolls).toHaveLength(0);
    });
});
