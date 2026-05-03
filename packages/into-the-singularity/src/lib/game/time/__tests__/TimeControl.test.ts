import { describe, it, expect } from 'vitest';
import { TimeControlImpl } from '../TimeControl';

describe('TimeControlImpl', () => {
    describe('calculateActualRate', () => {
        it('returns baseRate when no humanPlayerIds', () => {
            const tc = new TimeControlImpl(2);
            tc.setPlayerVote('p1', 5);
            expect(tc.calculateActualRate()).toBe(2);
            expect(tc.calculateActualRate(undefined)).toBe(2);
        });

        it('returns baseRate when humanPlayerIds is empty', () => {
            const tc = new TimeControlImpl(3);
            tc.setPlayerVote('p1', 5);
            expect(tc.calculateActualRate(new Set())).toBe(3);
        });

        it('returns baseRate when no votes from human players', () => {
            const tc = new TimeControlImpl(1);
            tc.setPlayerVote('other', 10);
            expect(tc.calculateActualRate(new Set(['p1']))).toBe(1);
        });

        it('returns average of human player votes', () => {
            const tc = new TimeControlImpl(1);
            tc.setPlayerVote('p1', 2);
            tc.setPlayerVote('p2', 4);
            expect(tc.calculateActualRate(new Set(['p1', 'p2']))).toBe(3);
        });

        it('ignores non-human player votes', () => {
            const tc = new TimeControlImpl(1);
            tc.setPlayerVote('p1', 4);
            tc.setPlayerVote('ai1', 10);
            expect(tc.calculateActualRate(new Set(['p1']))).toBe(4);
        });
    });

    describe('setPlayerVote', () => {
        it('clamps rate to 0-10 by default', () => {
            const tc = new TimeControlImpl(1);
            tc.setPlayerVote('p1', -1);
            expect(tc.calculateActualRate(new Set(['p1']))).toBe(0);
            tc.setPlayerVote('p1', 15);
            expect(tc.calculateActualRate(new Set(['p1']))).toBe(10);
        });

        it('clamps rate to configured maxVoteRate', () => {
            const tc = new TimeControlImpl(1, 50);
            tc.setPlayerVote('p1', 45);
            expect(tc.calculateActualRate(new Set(['p1']))).toBe(45);
            tc.setPlayerVote('p1', 80);
            expect(tc.calculateActualRate(new Set(['p1']))).toBe(50);
        });
    });

    describe('removePlayerVote', () => {
        it('removes vote so player no longer affects rate', () => {
            const tc = new TimeControlImpl(1);
            tc.setPlayerVote('p1', 5);
            tc.removePlayerVote('p1');
            expect(tc.calculateActualRate(new Set(['p1']))).toBe(1);
        });
    });

    describe('getDaysToProcess', () => {
        it('returns actualRate * elapsedSeconds', () => {
            const tc = new TimeControlImpl(1);
            tc.setPlayerVote('p1', 2);
            const days = tc.getDaysToProcess(10, new Set(['p1']));
            expect(days).toBe(20);
        });
    });
});
