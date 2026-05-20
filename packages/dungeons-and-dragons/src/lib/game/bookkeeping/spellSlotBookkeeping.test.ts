import { describe, it, expect } from 'vitest';
import {
    filterBookkeepingSpellSlotUses,
    narrativeDescribesPcLeveledCast,
    pcLeveledCastBlockedReason,
    playerMessageDescribesPcLeveledCast,
    repairUntrackedSpellSlotUsage,
    shouldApplySpellSlotUse
} from './spellSlotBookkeeping';
import { createStarterSheet } from '../lifecycle/phases';
import type { BookkeepingDiff } from './bookkeeping';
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
        expect(shouldApplySpellSlotUse(sheet, '', messages)).toBe(true);
    });

    it('npc cast in narrative does not qualify', () => {
        const sheet = wizardSheet();
        const narrative = 'The goblin shaman casts Magic Missile at Elara.';
        expect(narrativeDescribesPcLeveledCast(sheet, narrative)).toBe(false);
        expect(shouldApplySpellSlotUse(sheet, narrative, [])).toBe(false);
    });

    it('pc cast in narrative qualifies', () => {
        const sheet = wizardSheet();
        const narrative = 'Elara casts Shield as the arrow flies toward her.';
        expect(narrativeDescribesPcLeveledCast(sheet, narrative)).toBe(true);
    });

    it('filters spellSlotUse when transcript has no pc cast', () => {
        const sheet = wizardSheet();
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', spellSlotUse: { level: 1, count: 2 } }],
            events: []
        };
        const filtered = filterBookkeepingSpellSlotUses(
            diff,
            { '0': sheet },
            'The goblin shaman casts Magic Missile.',
            []
        );
        expect(filtered.deltas[0]?.spellSlotUse).toBeUndefined();
    });

    it('keeps spellSlotUse when player cast in batch', () => {
        const sheet = wizardSheet();
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', spellSlotUse: { level: 1, count: 1 } }],
            events: []
        };
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'chat',
                text: 'I cast Shield!',
                threadId: 'main'
            }
        ];
        const filtered = filterBookkeepingSpellSlotUses(
            diff,
            { '0': sheet },
            'The arrow whistles toward you.',
            messages
        );
        expect(filtered.deltas[0]?.spellSlotUse).toEqual({ level: 1, count: 1 });
    });

    it('repairs slots used without any pc cast in chat', () => {
        const sheet = wizardSheet();
        sheet.spellSlots.byLevel['1']!.used = 2;
        const changed = repairUntrackedSpellSlotUsage({ '0': sheet }, []);
        expect(changed).toBe(true);
        expect(sheet.spellSlots.byLevel['1']!.used).toBe(0);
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

    it('does not repair when chat shows a pc cast', () => {
        const sheet = wizardSheet();
        sheet.spellSlots.byLevel['1']!.used = 1;
        const chatTail: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'chat',
                text: 'I cast Shield.',
                threadId: 'main'
            }
        ];
        const changed = repairUntrackedSpellSlotUsage({ '0': sheet }, chatTail);
        expect(changed).toBe(false);
        expect(sheet.spellSlots.byLevel['1']!.used).toBe(1);
    });
});
