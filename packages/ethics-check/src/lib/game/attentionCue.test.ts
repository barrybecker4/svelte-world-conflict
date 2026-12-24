import { describe, expect, it } from 'vitest';
import { attentionCueFromState, nextAttentionCue } from './attentionCue';
import type { ActiveTurn } from './types';

function active(partial: Partial<ActiveTurn> = {}): ActiveTurn {
    return {
        askingSlot: 0,
        answeringSlot: 1,
        dilemmaId: 'd1',
        promptText: 'Would you…?',
        embellishment: null,
        answer: null,
        dependsReason: null,
        replyWas: null,
        matched: null,
        challengerSlot: null,
        askerPassedChallenge: false,
        challengePassedSlots: [],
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

describe('attentionCueFromState', () => {
    it('cues the asking player when it is their turn to ask', () => {
        expect(
            attentionCueFromState(
                { phase: 'ASK', askingSlot: 0, turnIndex: 2, active: active({ answeringSlot: null, dilemmaId: null }) },
                0
            )
        ).toEqual({ key: 'ask:2', kind: 'ask' });
    });

    it('does not cue other players during ASK', () => {
        expect(
            attentionCueFromState(
                { phase: 'ASK', askingSlot: 0, turnIndex: 2, active: active({ answeringSlot: null, dilemmaId: null }) },
                1
            )
        ).toBeNull();
    });

    it('cues the answering player when they receive a Dilemma', () => {
        expect(
            attentionCueFromState(
                { phase: 'ANSWER', askingSlot: 0, turnIndex: 2, active: active({ answeringSlot: 1, dilemmaId: 'd1' }) },
                1
            )
        ).toEqual({ key: 'question:2:d1', kind: 'question' });
    });

    it('does not cue the asking player when someone else must answer', () => {
        expect(
            attentionCueFromState(
                { phase: 'ANSWER', askingSlot: 0, turnIndex: 2, active: active({ answeringSlot: 1, dilemmaId: 'd1' }) },
                0
            )
        ).toBeNull();
    });

    it('does not cue later phases such as challenge or vote', () => {
        expect(
            attentionCueFromState(
                { phase: 'CHALLENGE_WINDOW', askingSlot: 0, turnIndex: 2, active: active() },
                0
            )
        ).toBeNull();
    });
});

describe('nextAttentionCue', () => {
    it('plays when a new cue appears', () => {
        expect(nextAttentionCue(null, { key: 'ask:0', kind: 'ask' })).toEqual({
            lastKey: 'ask:0',
            play: 'ask'
        });
    });

    it('does not replay the same cue on later state polls', () => {
        expect(nextAttentionCue('ask:0', { key: 'ask:0', kind: 'ask' })).toEqual({
            lastKey: 'ask:0',
            play: null
        });
    });

    it('plays again when the answering player receives a new Dilemma', () => {
        expect(nextAttentionCue('question:1:d1', { key: 'question:2:d2', kind: 'question' })).toEqual({
            lastKey: 'question:2:d2',
            play: 'question'
        });
    });

    it('clears the remembered cue when no local attention is needed', () => {
        expect(nextAttentionCue('ask:0', null)).toEqual({ lastKey: null, play: null });
    });
});
