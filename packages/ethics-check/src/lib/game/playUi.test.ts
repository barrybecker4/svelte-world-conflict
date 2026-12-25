import { describe, expect, it } from 'vitest';
import type { ActiveTurn } from './types';
import { resolvePlayUi, type PlayUiContext } from './playUi';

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

function ctx(partial: Partial<PlayUiContext>): PlayUiContext {
    return {
        phase: 'ASK',
        askingSlot: 0,
        mySlot: 0,
        myHandCount: 5,
        myVote: undefined,
        active: null,
        answeringHandCount: 5,
        ...partial
    };
}

describe('resolvePlayUi', () => {
    it('marks ASK as hand input for the asking player', () => {
        const ui = resolvePlayUi(ctx({ phase: 'ASK', askingSlot: 0, mySlot: 0 }));
        expect(ui).toMatchObject({
            needsAction: true,
            handIsInput: true,
            hideHand: false,
            hideReply: false,
            actionKind: 'ask'
        });
        expect(ui.bannerText).toContain('pick a Dilemma');
    });

    it('waits during ASK for other players and keeps the hand visible', () => {
        const ui = resolvePlayUi(ctx({ phase: 'ASK', askingSlot: 0, mySlot: 1 }));
        expect(ui).toMatchObject({
            needsAction: false,
            handIsInput: false,
            hideHand: false,
            actionKind: null,
            bannerText: null
        });
    });

    it('hides the hand and Reply while answering', () => {
        const ui = resolvePlayUi(
            ctx({
                phase: 'ANSWER',
                mySlot: 1,
                active: active({ answeringSlot: 1 })
            })
        );
        expect(ui).toMatchObject({
            needsAction: true,
            handIsInput: false,
            hideHand: true,
            hideReply: true,
            actionKind: 'answer'
        });
    });

    it('keeps the Reply visible while waiting for someone else to answer', () => {
        const ui = resolvePlayUi(
            ctx({
                phase: 'ANSWER',
                mySlot: 0,
                active: active({ answeringSlot: 1 })
            })
        );
        expect(ui).toMatchObject({
            needsAction: false,
            hideReply: false,
            actionKind: null
        });
    });

    it('marks challenge turn as other action and hides the hand and Reply', () => {
        const ui = resolvePlayUi(
            ctx({
                phase: 'CHALLENGE_WINDOW',
                mySlot: 0,
                myHandCount: 5,
                answeringHandCount: 5,
                active: active({ askingSlot: 0, answeringSlot: 1, askerPassedChallenge: false })
            })
        );
        expect(ui).toMatchObject({
            needsAction: true,
            handIsInput: false,
            hideHand: true,
            hideReply: true,
            actionKind: 'challenge'
        });
    });

    it('keeps the Reply visible for players who are not challenging this turn', () => {
        const answering = resolvePlayUi(
            ctx({
                phase: 'CHALLENGE_WINDOW',
                mySlot: 1,
                myHandCount: 5,
                answeringHandCount: 5,
                active: active({ askingSlot: 0, answeringSlot: 1 })
            })
        );
        expect(answering.hideReply).toBe(false);

        const waiting = resolvePlayUi(
            ctx({
                phase: 'CHALLENGE_WINDOW',
                mySlot: 2,
                myHandCount: 5,
                answeringHandCount: 5,
                active: active({ askingSlot: 0, answeringSlot: 1, askerPassedChallenge: false })
            })
        );
        expect(waiting.hideReply).toBe(false);
    });

    it('does not offer the asking player a challenge turn after a matching answer', () => {
        const ui = resolvePlayUi(
            ctx({
                phase: 'CHALLENGE_WINDOW',
                mySlot: 0,
                myHandCount: 4,
                answeringHandCount: 5,
                active: active({
                    askingSlot: 0,
                    answeringSlot: 1,
                    matched: true,
                    askerPassedChallenge: true,
                    challengePassedSlots: [0]
                })
            })
        );
        expect(ui.needsAction).toBe(false);
        expect(ui.actionKind).toBeNull();
        expect(ui.hideHand).toBe(false);
        expect(ui.bannerText).toBe('Waiting for the other players to challenge or pass');
    });

    it('names remaining challengers on the match wait banner', () => {
        const ui = resolvePlayUi(
            ctx({
                phase: 'CHALLENGE_WINDOW',
                mySlot: 0,
                myHandCount: 4,
                answeringHandCount: 5,
                waitingChallengerNames: ['Alex', 'Sam'],
                active: active({
                    askingSlot: 0,
                    answeringSlot: 1,
                    matched: true,
                    askerPassedChallenge: true,
                    challengePassedSlots: [0]
                })
            })
        );
        expect(ui.bannerText).toBe('Waiting for Alex and Sam to challenge or pass');
    });

    it('does not treat a one-card hand as a challenge turn', () => {
        const ui = resolvePlayUi(
            ctx({
                phase: 'CHALLENGE_WINDOW',
                mySlot: 0,
                myHandCount: 1,
                answeringHandCount: 5,
                active: active({ askingSlot: 0, answeringSlot: 1 })
            })
        );
        expect(ui.needsAction).toBe(false);
        expect(ui.hideHand).toBe(false);
    });

    it('hides the hand while defending or rebutting', () => {
        const defense = resolvePlayUi(
            ctx({
                phase: 'DEFENSE',
                mySlot: 1,
                active: active({ answeringSlot: 1, challengerSlot: 0 })
            })
        );
        expect(defense).toMatchObject({ hideHand: true, actionKind: 'defense' });

        const rebuttal = resolvePlayUi(
            ctx({
                phase: 'REBUTTAL',
                mySlot: 0,
                active: active({ answeringSlot: 1, challengerSlot: 0 })
            })
        );
        expect(rebuttal).toMatchObject({ hideHand: true, actionKind: 'rebuttal' });
    });

    it('requires a vote until the local player has voted', () => {
        const pending = resolvePlayUi(
            ctx({
                phase: 'VOTE',
                mySlot: 2,
                myVote: undefined,
                active: active({ answeringSlot: 1, challengerSlot: 0 })
            })
        );
        expect(pending).toMatchObject({
            needsAction: true,
            hideHand: true,
            actionKind: 'vote'
        });

        const done = resolvePlayUi(
            ctx({
                phase: 'VOTE',
                mySlot: 2,
                myVote: 'SINCERE',
                active: active({ answeringSlot: 1, challengerSlot: 0, votes: { '2': 'SINCERE' } })
            })
        );
        expect(done).toMatchObject({
            needsAction: false,
            hideHand: false,
            actionKind: null,
            bannerText: null
        });
    });

    it('does not ask the answering player to vote on their own answer', () => {
        const ui = resolvePlayUi(
            ctx({
                phase: 'VOTE',
                mySlot: 1,
                myVote: undefined,
                active: active({ answeringSlot: 1, challengerSlot: 0 })
            })
        );
        expect(ui).toMatchObject({
            needsAction: false,
            hideHand: false,
            actionKind: null,
            bannerText: null
        });
    });

    it('keeps Your Hand as the GIVE_CARD picker', () => {
        const ui = resolvePlayUi(
            ctx({
                phase: 'GIVE_CARD',
                mySlot: 1,
                active: active({ giveFromSlot: 1, giveToSlot: 0 })
            })
        );
        expect(ui).toMatchObject({
            needsAction: true,
            handIsInput: true,
            hideHand: false,
            actionKind: 'give_card'
        });
    });

    it('asks the asking player to continue after a result nobody can challenge', () => {
        const ui = resolvePlayUi(
            ctx({
                phase: 'REVEAL',
                askingSlot: 0,
                mySlot: 0,
                active: active({ askingSlot: 0, answeringSlot: 1, matched: true, answer: 'YES', replyWas: 'YES' })
            })
        );
        expect(ui).toMatchObject({
            needsAction: true,
            hideHand: false,
            hideReply: false,
            actionKind: 'continue',
            bannerText: 'Continue when you are ready'
        });
    });

    it('waits for the asking player to continue on the other seat', () => {
        const ui = resolvePlayUi(
            ctx({
                phase: 'REVEAL',
                askingSlot: 0,
                mySlot: 1,
                active: active({ askingSlot: 0, answeringSlot: 1, matched: true, answer: 'YES', replyWas: 'YES' })
            })
        );
        expect(ui.needsAction).toBe(false);
        expect(ui.actionKind).toBeNull();
        expect(ui.bannerText).toBeNull();
    });

    it('shows no banner during JUDGE or GAME_OVER', () => {
        for (const phase of ['JUDGE', 'GAME_OVER'] as const) {
            const ui = resolvePlayUi(ctx({ phase, mySlot: 0, active: active() }));
            expect(ui.needsAction).toBe(false);
            expect(ui.bannerText).toBeNull();
            expect(ui.hideHand).toBe(false);
        }
    });
});
