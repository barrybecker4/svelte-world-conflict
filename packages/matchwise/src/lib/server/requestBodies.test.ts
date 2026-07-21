import { describe, expect, it } from 'vitest';
import { parseClaimBody, parseCreateGameBody } from './requestBodies';

describe('parseClaimBody', () => {
    it('accepts a valid body', () => {
        const result = parseClaimBody({
            playerSlotIndex: 1,
            cardIds: ['a', 'b', 'c']
        });
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.value.playerSlotIndex).toBe(1);
            expect(result.value.cardIds).toEqual(['a', 'b', 'c']);
        }
    });

    it('rejects missing slot', () => {
        const result = parseClaimBody({ cardIds: ['a', 'b', 'c'] });
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.status).toBe(400);
            expect(result.error).toMatch(/playerSlotIndex/);
        }
    });

    it('rejects wrong cardIds length', () => {
        const result = parseClaimBody({ playerSlotIndex: 0, cardIds: ['a', 'b'] });
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.error).toMatch(/cardIds/);
        }
    });
});

describe('parseCreateGameBody', () => {
    it('accepts a valid body', () => {
        const result = parseCreateGameBody({
            playerName: ' Ada ',
            maxPlayers: 4,
            showTriads: true
        });
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.value.playerName).toBe('Ada');
            expect(result.value.maxPlayers).toBe(4);
            expect(result.value.showTriads).toBe(true);
        }
    });

    it('rejects empty name', () => {
        const result = parseCreateGameBody({ playerName: '  ' });
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.error).toMatch(/name/i);
        }
    });

    it('rejects non-boolean showTriads', () => {
        const result = parseCreateGameBody({ playerName: 'Ada', showTriads: 'yes' });
        expect(result.ok).toBe(false);
    });
});
