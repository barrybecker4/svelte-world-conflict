import { describe, expect, it } from 'vitest';
import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { spawnPadTooltipText } from './spawnPadTooltip.js';

const set: PlayerSlot = { slotIndex: 0, type: 'Set', name: 'Barry', teamId: 0 };
const ai: PlayerSlot = { slotIndex: 2, type: 'AI', teamId: 1 };
const open: PlayerSlot = { slotIndex: 3, type: 'Open', teamId: 0 };

describe('spawnPadTooltipText', () => {
    it('FFA uses display name only', () => {
        expect(spawnPadTooltipText(set, 'ffa')).toBe('Barry');
        expect(spawnPadTooltipText(ai, 'ffa')).toBe('AI 3');
        expect(spawnPadTooltipText(open, 'ffa')).toBe('Player 4');
    });

    it('Teams appends team label', () => {
        expect(spawnPadTooltipText(set, 'teams')).toBe('Barry · Team A');
        expect(spawnPadTooltipText(ai, 'teams')).toBe('AI 3 · Team B');
    });
});
