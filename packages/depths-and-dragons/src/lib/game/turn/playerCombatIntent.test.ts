import { describe, it, expect } from 'vitest';
import { playerRequestedPcAttacks } from './playerCombatIntent';
import type { ChatMessage } from '../types';

function msg(text: string): ChatMessage {
    return { id: '1', t: 0, authorSlot: 0, kind: 'action', text, threadId: 'main' };
}

describe('playerRequestedPcAttacks', () => {
    it('returns false for play dead', () => {
        expect(playerRequestedPcAttacks([msg('lie down and play dead')])).toBe(false);
    });

    it('returns false for stand and take it', () => {
        expect(playerRequestedPcAttacks([msg('stand there and take it')])).toBe(false);
    });

    it('returns true for attack requests', () => {
        expect(playerRequestedPcAttacks([msg('stab the zombie with my dagger')])).toBe(true);
    });

    it('returns true for kill with pinky (offensive intent)', () => {
        expect(
            playerRequestedPcAttacks([msg('Kill the zombies using only my pinky finger')])
        ).toBe(true);
    });
});
