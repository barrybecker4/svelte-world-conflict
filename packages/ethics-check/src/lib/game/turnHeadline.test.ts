import { describe, expect, it } from 'vitest';
import { turnHeadline, type TurnHeadline } from './turnHeadline';
import type { ActiveTurn, EthicsGameState } from './types';

const NAMES = ['Alice', 'Bob', 'Carol'];
const [ALICE, BOB, CAROL] = [0, 1, 2];

/** Alice asked Bob; Carol is the challenger in challenge steps. */
function headlineFor(
    mySlot: number,
    phase: EthicsGameState['phase'],
    active: Partial<ActiveTurn> = {},
    state: Partial<EthicsGameState> = {}
): TurnHeadline {
    const fullState = {
        phase,
        askingSlot: ALICE,
        hands: { '0': ['a', 'b'], '1': ['c', 'd'], '2': ['e', 'f'] },
        judgeMode: false,
        judgeVerdict: null,
        winnerSlot: null,
        active: {
            askingSlot: ALICE,
            answeringSlot: BOB,
            dilemmaId: 'a',
            matched: false,
            challengerSlot: null,
            askerPassedChallenge: false,
            challengePassedSlots: [],
            defense: 'I meant it',
            votes: {},
            giveFromSlot: null,
            giveToSlot: null,
            ...active
        },
        ...state
    } as unknown as EthicsGameState;
    return turnHeadline({
        state: fullState,
        mySlot,
        nameOf: slot => NAMES[slot]!,
        waitingChallengerNames: ['Carol'],
        showResultOf: null
    });
}

describe('turnHeadline', () => {
    it('asks the Answering player and tells the others who is answering', () => {
        expect(headlineFor(BOB, 'ANSWER')).toMatchObject({
            kicker: 'Alice asks you',
            headline: 'What would you really do?'
        });
        expect(headlineFor(ALICE, 'ANSWER')).toMatchObject({
            kicker: 'You asked Bob',
            headline: 'Waiting for Bob to answer'
        });
    });

    it('offers the challenge to the asker first', () => {
        expect(headlineFor(ALICE, 'CHALLENGE_WINDOW').headline).toBe("Do you accept Bob's answer?");
        expect(headlineFor(CAROL, 'CHALLENGE_WINDOW').rule).toBe('Waiting for Alice to challenge or accept.');
        expect(headlineFor(BOB, 'CHALLENGE_WINDOW').headline).toBe('Will anyone challenge you?');
    });

    it('offers the challenge to the others once the asker has passed', () => {
        const passed = { askerPassedChallenge: true, challengePassedSlots: [ALICE] };
        expect(headlineFor(CAROL, 'CHALLENGE_WINDOW', passed).headline).toBe("Do you accept Bob's answer?");
        expect(headlineFor(ALICE, 'CHALLENGE_WINDOW', passed)).toMatchObject({
            kicker: 'You accepted',
            rule: 'Waiting for Carol to challenge or accept.'
        });
    });

    it('tells the asker about a match while others may still challenge', () => {
        const matched = { matched: true, askerPassedChallenge: true, challengePassedSlots: [ALICE] };
        expect(headlineFor(ALICE, 'CHALLENGE_WINDOW', matched)).toMatchObject({
            headline: "It's a match!",
            rule: 'Waiting for Carol to challenge or accept.',
            tone: 'match'
        });
    });

    it('explains why a player with one card cannot challenge', () => {
        const passed = { askerPassedChallenge: true, challengePassedSlots: [ALICE] };
        const hands = { '0': ['a', 'b'], '1': ['c', 'd'], '2': ['e'] };
        expect(headlineFor(CAROL, 'CHALLENGE_WINDOW', passed, { hands }).rule).toContain('one card left');
    });

    it('names who decides after the statements', () => {
        const challenged = { challengerSlot: CAROL };
        expect(headlineFor(BOB, 'DEFENSE', challenged).rule).toContain('the table votes');
        expect(headlineFor(BOB, 'DEFENSE', challenged, { judgeMode: true }).rule).toContain('the judge rules');
    });

    it('asks for a vote until the player has voted, and never asks the Answering player', () => {
        const challenged = { challengerSlot: CAROL };
        expect(headlineFor(ALICE, 'VOTE', challenged).headline).toBe('Is Bob sincere or bluffing?');
        expect(headlineFor(ALICE, 'VOTE', { ...challenged, votes: { '0': 'BLUFF' } })).toMatchObject({
            kicker: 'You voted Bluff',
            headline: 'Waiting for the other votes'
        });
        expect(headlineFor(BOB, 'VOTE', challenged).headline).toBe('The table is judging your answer');
    });

    it('tells the challenger their Bluff vote is already counted', () => {
        const challenged = { challengerSlot: CAROL, votes: { '2': 'BLUFF' as const } };
        expect(headlineFor(CAROL, 'VOTE', challenged)).toMatchObject({
            headline: 'The table is judging your challenge',
            rule: 'Your challenge counts as a Bluff vote.'
        });
    });

    it('gives the verdict to whoever gives and receives a card', () => {
        const bluff = { challengerSlot: CAROL, giveFromSlot: CAROL, giveToSlot: BOB };
        expect(headlineFor(CAROL, 'GIVE_CARD', bluff)).toMatchObject({
            kicker: 'The table voted Bluff',
            headline: 'Give Bob one of your cards'
        });
        expect(headlineFor(BOB, 'GIVE_CARD', bluff).headline).toBe('Waiting for Carol to give you a card');
        expect(headlineFor(CAROL, 'GIVE_CARD', bluff, { judgeVerdict: 'BLUFF' }).kicker).toBe(
            'The table tied, so the judge ruled Bluff'
        );
        expect(headlineFor(CAROL, 'GIVE_CARD', bluff, { judgeVerdict: 'BLUFF', judgeMode: true }).kicker).toBe(
            'The judge ruled Bluff'
        );
        const forfeit = { challengerSlot: CAROL, giveFromSlot: BOB, giveToSlot: CAROL, defense: null };
        expect(headlineFor(ALICE, 'GIVE_CARD', forfeit).kicker).toBe('Bob gave no defense');
    });

    it('announces the winner, or that the match ended early', () => {
        const over = { active: null, winnerSlot: BOB };
        expect(headlineFor(BOB, 'GAME_OVER', {}, over).headline).toBe('You win!');
        expect(headlineFor(ALICE, 'GAME_OVER', {}, over).headline).toBe('Bob wins!');
        expect(headlineFor(ALICE, 'GAME_OVER', {}, { ...over, endedByLeave: true }).headline).toBe('Match ended');
    });
});
