import { describe, expect, it } from 'vitest';
import { resolveGameLoad } from './resolveGameLoad';

type TestGame = { status: string };

describe('resolveGameLoad', () => {
    it('maps pending games to waiting phase', () => {
        const result = resolveGameLoad({
            data: { status: 'PENDING' },
            slotIndex: 0,
            currentUiPhase: 'loading',
            silent: false
        });

        expect(result).toEqual({
            kind: 'loaded',
            game: { status: 'PENDING' },
            slotIndex: 0,
            uiPhase: 'waiting',
            pollMode: 'waiting'
        });
    });

    it('skips pending reload while playing when silent', () => {
        const result = resolveGameLoad<TestGame>({
            data: { status: 'PENDING' },
            slotIndex: 0,
            currentUiPhase: 'playing',
            silent: true
        });

        expect(result).toEqual({ kind: 'skip' });
    });
});
