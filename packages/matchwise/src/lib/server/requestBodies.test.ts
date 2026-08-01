import { describe, expect, it } from 'vitest';
import { parseClaimBody, parseCreateGameBody, parseExpireBody, parseRematchBody } from './requestBodies';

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
    it('accepts a valid body with new options', () => {
        const result = parseCreateGameBody({
            playerName: ' Ada ',
            maxPlayers: 4,
            endCondition: 'timed',
            timedSeconds: 300,
            hintLevel: 'partial'
        });
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.value.playerName).toBe('Ada');
            expect(result.value.maxPlayers).toBe(4);
            expect(result.value.endCondition).toBe('timed');
            expect(result.value.timedSeconds).toBe(300);
            expect(result.value.hintLevel).toBe('partial');
        }
    });

    it('still accepts legacy showTriads', () => {
        const result = parseCreateGameBody({ playerName: 'Ada', showTriads: true });
        expect(result.ok).toBe(true);
        if (result.ok) {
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

    it('rejects invalid endCondition', () => {
        const result = parseCreateGameBody({ playerName: 'Ada', endCondition: 'suddenDeath' });
        expect(result.ok).toBe(false);
    });

    it('rejects non-boolean showTriads', () => {
        const result = parseCreateGameBody({ playerName: 'Ada', showTriads: 'yes' });
        expect(result.ok).toBe(false);
    });
});

describe('parseRematchBody / parseExpireBody', () => {
    it('accepts playerSlotIndex', () => {
        expect(parseRematchBody({ playerSlotIndex: 0 }).ok).toBe(true);
        expect(parseExpireBody({ playerSlotIndex: 2 }).ok).toBe(true);
    });

    it('rejects missing slot', () => {
        expect(parseRematchBody({}).ok).toBe(false);
        expect(parseExpireBody(null).ok).toBe(false);
    });
});
