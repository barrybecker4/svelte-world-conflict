import { describe, expect, it } from 'vitest';
import { stripLeakedPlayerTurnBlock } from './stripLeakedPlayerTurnBlock';
import type { ChatMessage, CharacterSheet } from '@dnd/game-core/types';

const sheets: Record<string, CharacterSheet> = {
    '1': {
        id: 'foo',
        savingThrows: [],
        skills: [],
        spellSlots: { byLevel: {} },
        languages: [],
        notes: '',
        ownerSlot: 1,
        name: 'Druidica',
        race: 'Elf',
        class: 'Druid',
        gender: 'Female',
        level: 1,
        xp: 0,
        hp: { current: 10, max: 10 },
        ac: 12,
        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
        conditions: [],
        inventory: [],
        spells: [],
        features: [],
        gold: 0,
        silver: 0
    }
};

describe('stripLeakedPlayerTurnBlock', () => {
    it('removes a leaked PLAYER TURN(S) block when narration precedes it', () => {
        const narrative = 'The kobold falls.\n\nPLAYER TURN(S):\n[Withers / action] What do you do next?';
        expect(stripLeakedPlayerTurnBlock(narrative)).toBe('The kobold falls.');
    });

    it('strips PLAYER TURN(S) header when the leaked block is at the start', () => {
        const narrative =
            'PLAYER TURN(S):\n[Druidica (Elf Druid, slot 1) / action] Cast call lightning';
        expect(stripLeakedPlayerTurnBlock(narrative)).toBe(
            '[Druidica (Elf Druid, slot 1) / action] Cast call lightning'
        );
    });

    it('removes echoed formatted player lines from the batch', () => {
        const userBatch: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 1,
                kind: 'action',
                text: 'Cast call lightning and zap the machine',
                threadId: 'main'
            }
        ];
        const narrative = `Lightning arcs across the room.\n[Druidica (Elf Druid, slot 1) / action] Cast call lightning and zap the machine`;
        expect(stripLeakedPlayerTurnBlock(narrative, userBatch, sheets)).toBe(
            'Lightning arcs across the room.'
        );
    });

    it('removes trailing turn prompt lines', () => {
        const narrative =
            'The party advances.\n[Samantha (Halfling Rogue, slot 1) / action] What do you do next?';
        expect(stripLeakedPlayerTurnBlock(narrative)).toBe('The party advances.');
    });

    it('removes course of action blocks with suggested turns', () => {
        const narrative =
            "Zha'thik studies the Heartstone.\n\ncourse of action:\n" +
            '[Bar (Human Fighter, slot 0) / action] ask Zha\'thik how to access the knowledge\n' +
            '[Bar (Human Fighter, slot 0) / action] propose a plan to retrieve the sapling\n' +
            '[Bar (Human Fighter, slot 0) / speech] how do i unlock the heartstones secret knowledge';
        expect(stripLeakedPlayerTurnBlock(narrative)).toBe("Zha'thik studies the Heartstone.");
    });

    it('removes trailing suggested turn lines without a header', () => {
        const narrative =
            'The druid speaks of the curse.\n' +
            '[Bar (Human Fighter, slot 0) / action] propose a plan to retrieve the sapling\n' +
            '[Bar (Human Fighter, slot 0) / action] request more information about the curse';
        expect(stripLeakedPlayerTurnBlock(narrative)).toBe('The druid speaks of the curse.');
    });

    it('keeps narration after RELEVANT RULES block instead of truncating to rules text', () => {
        const userBatch: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 1,
                kind: 'action',
                text: 'look for an entrance',
                threadId: 'main'
            }
        ];
        const echo = `[Druidica (Elf Druid, slot 1) / action] look for an entrance`;
        const narration =
            'Druidica runs her hands along the damp stone until a narrow crack opens into a drafty passage.';
        const rules = '[SRD §1]\nPerception and investigation can reveal hidden doors.';
        const raw = `RELEVANT RULES:\n${rules}\n\nRECENT CHAT:\n[DM / system] The citadel looms.\n\nPLAYER TURN(S):\n${echo}\n\n${narration}`;
        expect(stripLeakedPlayerTurnBlock(raw, userBatch, sheets)).toBe(narration);
    });

    it('keeps narration after a full prompt echo when only whitespace precedes PLAYER TURN(S)', () => {
        const userBatch: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 1,
                kind: 'action',
                text: 'pour oil on the machine',
                threadId: 'main'
            }
        ];
        const echo = `[Druidica (Elf Druid, slot 1) / action] pour oil on the machine`;
        const narration =
            'Sparks crawl across the machine as oil meets live wiring. The construct shudders and vents bitter smoke.';
        const raw = `\nPLAYER TURN(S):\n${echo}\n\n${narration}`;
        expect(stripLeakedPlayerTurnBlock(raw, userBatch, sheets)).toBe(narration);
    });
});
