import { describe, expect, it } from 'vitest';
import { resolveHomeNewGameNavigation, resolveJoinByGameIdStatus } from './homeNavigation';

describe('resolveJoinByGameIdStatus', () => {
    it('opens join dialog for pending games with open slots', () => {
        expect(resolveJoinByGameIdStatus('PENDING', 1)).toEqual({
            type: 'openJoinDialog',
            slotIndex: 1
        });
    });

    it('returns error when pending game is full', () => {
        expect(resolveJoinByGameIdStatus('PENDING', -1).type).toBe('error');
    });

    it('routes paused games to game page', () => {
        expect(resolveJoinByGameIdStatus('PAUSED', 0).type).toBe('goToGame');
    });

    it('rejects completed games', () => {
        expect(resolveJoinByGameIdStatus('COMPLETED', 0).type).toBe('error');
    });
});

describe('resolveHomeNewGameNavigation', () => {
    it('routes entitled verified users to configure', () => {
        expect(resolveHomeNewGameNavigation({ emailVerified: true, isEntitled: true })).toBe('/configure');
    });

    it('routes unentitled users to account', () => {
        expect(resolveHomeNewGameNavigation({ emailVerified: true, isEntitled: false })).toBe('/account');
    });
});
