import { describe, it, expect } from 'vitest';
import {
    pcLeveledCastBlockedReason,
    playerMessageDescribesPcLeveledCast
} from './spellSlotBookkeeping';
import { createStarterSheet } from '../lifecycle/phases';
import type { ChatMessage } from '../types';

describe('spellSlotBookkeeping', () => {
    function wizardSheet() {
        return createStarterSheet(0, 'Elara', 'Wizard', 'Elf');
    }

    it('player turn with cast and spell name qualifies', () => {
        const sheet = wizardSheet();
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'chat',
                text: 'I cast Magic Missile at the goblin.',
                threadId: 'main'
            }
        ];
        expect(playerMessageDescribesPcLeveledCast(sheet, messages)).toBe(true);
    });

    it('blocks leveled cast when named spell has no slots', () => {
        const sheet = wizardSheet();
        sheet.spellSlots.byLevel['1']!.used = 2;
        expect(pcLeveledCastBlockedReason(sheet, 'I cast Magic Missile at the goblin.')).toMatch(
            /no level-1 spell slots/i
        );
    });

    it('allows cantrip-style chat without slot check', () => {
        const sheet = wizardSheet();
        sheet.spellSlots.byLevel['1']!.used = 2;
        const cantrip = sheet.spells.find((s) => s.level === 0)!;
        expect(pcLeveledCastBlockedReason(sheet, `I cast ${cantrip.name}.`)).toBeNull();
    });

    it('allows leveled cast when slots remain', () => {
        const sheet = wizardSheet();
        expect(pcLeveledCastBlockedReason(sheet, 'I cast Shield!')).toBeNull();
    });
});
