import { describe, it, expect } from 'vitest';
import { getGameOverWinnerName } from '../gameOverWinner';

describe('getGameOverWinnerName', () => {
    it('returns gameWinnerCompanyName when provided', () => {
        const result = getGameOverWinnerName(
            null,
            'c1',
            'Acme Corp',
            []
        );
        expect(result).toBe('Acme Corp');
    });

    it('returns null when gameWinnerCompanyId is undefined', () => {
        const result = getGameOverWinnerName(
            {} as any,
            undefined,
            undefined,
            []
        );
        expect(result).toBe(null);
    });

    it('returns winner name from companies when gameStateData has companies', () => {
        const gameStateData = {
            companies: {
                c1: { id: 'c1', name: 'Winner Inc' } as any,
                c2: { id: 'c2', name: 'Other' } as any
            }
        } as any;
        const result = getGameOverWinnerName(
            gameStateData,
            'c1',
            undefined,
            []
        );
        expect(result).toBe('Winner Inc');
    });

    it('returns winner name from companies when companies is a Map', () => {
        const gameStateData = {
            companies: new Map([
                ['c1', { id: 'c1', name: 'Map Winner' } as any],
                ['c2', { id: 'c2', name: 'Other' } as any]
            ])
        } as any;
        const result = getGameOverWinnerName(
            gameStateData,
            'c1',
            undefined,
            []
        );
        expect(result).toBe('Map Winner');
    });

    it('returns winner name from players when not in companies', () => {
        const result = getGameOverWinnerName(
            { companies: {} } as any,
            'c1',
            undefined,
            [
                { companyId: 'c2', name: 'Alice' },
                { companyId: 'c1', name: 'Bob' }
            ]
        );
        expect(result).toBe('Bob');
    });

    it('returns null when winner not in companies or players', () => {
        const result = getGameOverWinnerName(
            { companies: { c2: { name: 'Other' } } as any } as any,
            'c1',
            undefined,
            [{ companyId: 'c2', name: 'Alice' }]
        );
        expect(result).toBe(null);
    });
});
