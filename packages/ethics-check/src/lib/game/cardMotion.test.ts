import { describe, expect, it } from 'vitest';
import { cardMotionFromHands, resolvedTurnSnapshot } from './cardMotion';
import type { ActiveTurn, EthicsGameState } from './types';

describe('cardMotionFromHands', () => {
    it('discards the asked dilemma after a match', () => {
        expect(cardMotionFromHands(['a', 'b', 'c'], ['b', 'c'], 'a', true)).toEqual({
            discardedId: 'a',
            drawnId: null,
            matched: true
        });
    });

    it('discards the asked dilemma and draws a replacement after a miss', () => {
        expect(cardMotionFromHands(['a', 'b', 'c'], ['b', 'c', 'd'], 'a', false)).toEqual({
            discardedId: 'a',
            drawnId: 'd',
            matched: false
        });
    });

    it('returns null when the asked dilemma is still in hand', () => {
        expect(cardMotionFromHands(['a', 'b'], ['a', 'b'], 'a', true)).toBeNull();
    });
});

function active(partial: Partial<ActiveTurn> = {}): ActiveTurn {
    return {
        askingSlot: 0,
        answeringSlot: 1,
        dilemmaId: 'd1',
        promptText: 'Would you…?',
        embellishment: null,
        answer: 'YES',
        dependsReason: null,
        replyWas: 'YES',
        matched: true,
        challengerSlot: null,
        askerPassedChallenge: true,
        challengePassedSlots: [0],
        challengeReason: null,
        defense: null,
        rebuttal: null,
        votes: {},
        voteReveal: false,
        giveFromSlot: null,
        giveToSlot: null,
        ...partial
    };
}

describe('resolvedTurnSnapshot', () => {
    it('reads a live resolved turn from active state', () => {
        const snap = resolvedTurnSnapshot({
            phase: 'CHALLENGE_WINDOW',
            turnIndex: 2,
            active: active(),
            turnLog: []
        } as Pick<EthicsGameState, 'phase' | 'turnIndex' | 'active' | 'turnLog'>);
        expect(snap).toMatchObject({
            key: '2:d1:true',
            dilemmaId: 'd1',
            matched: true,
            replyWas: 'YES'
        });
    });

    it('falls back to the last log entry after a winning match clears active', () => {
        const snap = resolvedTurnSnapshot({
            phase: 'GAME_OVER',
            turnIndex: 4,
            active: null,
            turnLog: [
                {
                    turnIndex: 4,
                    askingSlot: 0,
                    answeringSlot: 1,
                    dilemmaId: 'last',
                    prompt: 'Last dilemma',
                    answer: 'NO',
                    replyWas: 'NO',
                    matched: true
                }
            ]
        });
        expect(snap).toMatchObject({
            key: '4:last:true',
            prompt: 'Last dilemma',
            matched: true
        });
    });

    it('keeps the last log available after a match skips ahead to the next ask', () => {
        const snap = resolvedTurnSnapshot({
            phase: 'ASK',
            turnIndex: 1,
            active: active({ dilemmaId: null, answer: null, replyWas: null, matched: null, answeringSlot: null }),
            turnLog: [
                {
                    turnIndex: 0,
                    askingSlot: 0,
                    answeringSlot: 1,
                    dilemmaId: 'd1',
                    prompt: 'Would you…?',
                    answer: 'YES',
                    replyWas: 'YES',
                    matched: true
                }
            ]
        });
        expect(snap?.key).toBe('0:d1:true');
    });
});
