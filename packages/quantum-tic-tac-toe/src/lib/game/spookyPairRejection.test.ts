import { describe, it, expect } from 'vitest';
import { applySpookyMove, createInitialState } from './logic';
import { spookyPairRejectionReason } from './spookyPairRejection';

describe('spookyPairRejectionReason', () => {
    it('returns null for a legal pair', () => {
        expect(spookyPairRejectionReason(createInitialState('ok'), 0, 8)).toBeNull();
    });

    it('explains a repeated pair for the same player', () => {
        let s = createInitialState('dupe');
        s = applySpookyMove(s, 1, 7); // X move 1
        s = applySpookyMove(s, 0, 2); // O move 2
        const reason = spookyPairRejectionReason(s, 7, 1);
        expect(reason).toMatch(/already linked squares 8 and 2 \(move 1\)/);
    });

    it('allows the opponent to reuse the same pair', () => {
        let s = createInitialState('opp');
        s = applySpookyMove(s, 1, 7); // X
        expect(spookyPairRejectionReason(s, 1, 7)).toBeNull();
    });
});
