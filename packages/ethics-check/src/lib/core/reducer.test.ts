import { describe, expect, it } from 'vitest';
import { applyActiveLeave } from './leave';
import { CHALLENGE_WINDOW_MS, NO_ANSWER_REASON, PLAYER_COLORS, handSizeFor } from './constants';
import { dealInitialState } from './deal';
import { EthicsRuleError, applyTimeout, reduce } from './reducer';
import type { GameDuration, GameRecord, Player, Reply, VerdictVote } from './types';

function rngFrom(seed: number) {
    let s = seed;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

const FAKE_IDS = Array.from({ length: 50 }, (_, i) => `d${i + 1}`);

function seatedPlayers(n: number): Player[] {
    return Array.from({ length: n }, (_, i) => ({
        slotIndex: i,
        name: `Player ${i}`,
        color: PLAYER_COLORS[i % PLAYER_COLORS.length]!
    }));
}

function makeGame(
    playerCount: number,
    now = 1_000,
    rng: () => number = rngFrom(1),
    gameDuration: GameDuration = 'normal'
): GameRecord {
    const players = seatedPlayers(playerCount);
    return {
        gameId: 'test-game',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        players,
        maxPlayers: playerCount,
        ethicsState: dealInitialState(players, [...FAKE_IDS], ['everyone', 'teen', 'mature'], [], now, rng, {
            timersEnabled: true,
            gameDuration
        }),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now
    };
}

function setAskerReply(game: GameRecord, reply: Reply): void {
    game.ethicsState.replies[String(game.ethicsState.askingSlot)] = reply;
}

function ask(game: GameRecord, now: number, answeringSlot = 1) {
    const asker = game.ethicsState.askingSlot;
    const dilemmaId = game.ethicsState.hands[String(asker)]![0]!;
    reduce(
        game,
        {
            type: 'ASK',
            actorSlot: asker,
            answeringSlot,
            dilemmaId,
            promptText: `Prompt for ${dilemmaId}`
        },
        now
    );
    return { asker, answeringSlot, dilemmaId };
}

function answer(game: GameRecord, now: number, rng: () => number, reply: Reply, dependsReason?: string): void {
    const answeringSlot = game.ethicsState.active!.answeringSlot!;
    reduce(game, { type: 'ANSWER', actorSlot: answeringSlot, answer: reply, dependsReason }, now, rng);
}

function skipTimedPhase(game: GameRecord, rng: () => number): void {
    applyTimeout(game, game.ethicsState.phaseEndsAt, rng);
}

function playToChallengeWindow(game: GameRecord, now: number, rng: () => number, answerReply: Reply = 'YES') {
    setAskerReply(game, 'YES');
    const asked = ask(game, now);
    answer(game, now, rng, answerReply, answerReply === 'DEPENDS' ? 'It depends on the details' : undefined);
    // Answers move to CHALLENGE_WINDOW, or REVEAL when nobody can challenge.
    return asked;
}

function openVote(game: GameRecord, now: number, challenger = 0, answerer = 1): void {
    reduce(game, { type: 'CHALLENGE', reason: 'I do not believe that answer', actorSlot: challenger }, now);
    reduce(game, { type: 'DEFENSE', text: 'I answered honestly', actorSlot: answerer }, now);
    reduce(game, { type: 'REBUTTAL', text: 'Still unconvinced', actorSlot: challenger }, now);
}

function voteAll(game: GameRecord, now: number, votes: Record<number, VerdictVote>): void {
    for (const [slot, vote] of Object.entries(votes)) {
        reduce(game, { type: 'VOTE', vote, actorSlot: Number(slot) }, now);
    }
}

describe('deal hand sizes', () => {
    it.each([
        [2, 'short', 3],
        [2, 'normal', 4],
        [2, 'long', 5],
        [3, 'short', 3],
        [3, 'normal', 4],
        [3, 'long', 5],
        [6, 'short', 2],
        [6, 'normal', 3],
        [6, 'long', 4],
        [9, 'short', 2],
        [9, 'normal', 3],
        [9, 'long', 4],
        [10, 'short', 1],
        [10, 'normal', 2],
        [10, 'long', 3],
        [12, 'short', 1],
        [12, 'normal', 2],
        [12, 'long', 3]
    ] as const)('deals %i players %s → %i cards each', (playerCount, duration, expectedHand) => {
        expect(handSizeFor(playerCount, duration)).toBe(expectedHand);
        const game = makeGame(playerCount, 1_000, rngFrom(1), duration);
        expect(game.ethicsState.gameDuration).toBe(duration);
        for (let slot = 0; slot < playerCount; slot++) {
            expect(game.ethicsState.hands[String(slot)]).toHaveLength(expectedHand);
        }
        const dealt = playerCount * expectedHand;
        expect(game.ethicsState.dilemmaDeck).toHaveLength(FAKE_IDS.length - dealt);
        expect(game.ethicsState.judgeMode).toBe(playerCount === 2);
    });
});

describe('match and miss resolution', () => {
    it('discards a matched dilemma without redrawing', () => {
        const rng = rngFrom(3);
        const game = makeGame(3, 1_000, rng);
        const asker = game.ethicsState.askingSlot;
        const handBefore = [...game.ethicsState.hands[String(asker)]!];
        const deckBefore = game.ethicsState.dilemmaDeck.length;
        setAskerReply(game, 'YES');
        const { dilemmaId } = ask(game, 1_000);
        answer(game, 1_000, rng, 'YES');

        expect(game.ethicsState.active?.matched).toBe(true);
        expect(game.ethicsState.hands[String(asker)]).toEqual(handBefore.filter(id => id !== dilemmaId));
        expect(game.ethicsState.hands[String(asker)]).toHaveLength(handBefore.length - 1);
        expect(game.ethicsState.dilemmaDiscard).toEqual([dilemmaId]);
        expect(game.ethicsState.dilemmaDeck).toHaveLength(deckBefore);
    });

    it('redraws a replacement after a miss', () => {
        const rng = rngFrom(4);
        const game = makeGame(3, 1_000, rng);
        const asker = game.ethicsState.askingSlot;
        const handBefore = [...game.ethicsState.hands[String(asker)]!];
        const deckBefore = game.ethicsState.dilemmaDeck.length;
        const nextDraw = game.ethicsState.dilemmaDeck[0];
        setAskerReply(game, 'YES');
        const { dilemmaId } = ask(game, 1_000);
        answer(game, 1_000, rng, 'NO');

        expect(game.ethicsState.active?.matched).toBe(false);
        expect(game.ethicsState.hands[String(asker)]).toHaveLength(handBefore.length);
        expect(game.ethicsState.hands[String(asker)]).not.toContain(dilemmaId);
        expect(game.ethicsState.hands[String(asker)]).toContain(nextDraw);
        expect(game.ethicsState.dilemmaDiscard).toEqual([dilemmaId]);
        expect(game.ethicsState.dilemmaDeck).toHaveLength(deckBefore - 1);
    });
});

describe('Depends requires a reason', () => {
    it('rejects DEPENDS without a non-empty reason', () => {
        const game = makeGame(3);
        setAskerReply(game, 'DEPENDS');
        ask(game, 1_000);

        expect(() => reduce(game, { type: 'ANSWER', actorSlot: 1, answer: 'DEPENDS' }, 1_000)).toThrow(EthicsRuleError);
        expect(() =>
            reduce(game, { type: 'ANSWER', actorSlot: 1, answer: 'DEPENDS', dependsReason: '   ' }, 1_000)
        ).toThrow(/Depends requires a reason/);
    });

    it('accepts DEPENDS with a reason', () => {
        const rng = rngFrom(5);
        const game = makeGame(3, 1_000, rng);
        setAskerReply(game, 'DEPENDS');
        ask(game, 1_000);
        answer(game, 1_000, rng, 'DEPENDS', 'Only if nobody else is harmed');

        expect(game.ethicsState.active?.answer).toBe('DEPENDS');
        expect(game.ethicsState.active?.dependsReason).toBe('Only if nobody else is harmed');
        expect(game.ethicsState.active?.matched).toBe(true);
    });
});

describe('last-card challenge rules', () => {
    it('blocks a last-card player from challenging', () => {
        const rng = rngFrom(6);
        const game = makeGame(3, 1_000, rng);
        const asker = game.ethicsState.askingSlot;
        game.ethicsState.hands[String(asker)] = game.ethicsState.hands[String(asker)]!.slice(0, 2);
        playToChallengeWindow(game, 1_000, rng, 'YES');
        expect(game.ethicsState.hands[String(asker)]).toHaveLength(1);

        expect(() =>
            reduce(game, { type: 'CHALLENGE', reason: 'Sounds like a bluff', actorSlot: asker }, 1_000)
        ).toThrow(/Cannot challenge/);
    });

    it('blocks challenging a last-card answering player', () => {
        const rng = rngFrom(7);
        const game = makeGame(3, 1_000, rng);
        game.ethicsState.hands['1'] = [game.ethicsState.hands['1']![0]!];
        playToChallengeWindow(game, 1_000, rng, 'YES');

        expect(game.ethicsState.phase).toBe('REVEAL');
        expect(() => reduce(game, { type: 'CHALLENGE', reason: 'Sounds like a bluff', actorSlot: 0 }, 1_000)).toThrow(
            /Not the challenge window/
        );
    });

    it('blocks a last-card bystander after the asker passes', () => {
        const rng = rngFrom(8);
        const game = makeGame(4, 1_000, rng);
        game.ethicsState.hands['3'] = [game.ethicsState.hands['3']![0]!];
        playToChallengeWindow(game, 1_000, rng, 'NO');
        reduce(game, { type: 'PASS_CHALLENGE', actorSlot: 0 }, 1_000);

        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        expect(() => reduce(game, { type: 'CHALLENGE', reason: 'I want that card', actorSlot: 3 }, 1_000)).toThrow(
            /Cannot challenge/
        );
    });

    it('closes the window when the asker passes and nobody else can challenge', () => {
        const rng = rngFrom(8);
        const game = makeGame(3, 1_000, rng);
        game.ethicsState.hands['2'] = [game.ethicsState.hands['2']![0]!];
        playToChallengeWindow(game, 1_000, rng, 'NO');
        reduce(game, { type: 'PASS_CHALLENGE', actorSlot: 0 }, 1_000);
        expect(game.ethicsState.phase).toBe('ASK');
    });

    it('ends the challenge window when the two-player asker passes', () => {
        const rng = rngFrom(19);
        const game = makeGame(2, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        reduce(game, { type: 'PASS_CHALLENGE', actorSlot: 0 }, 1_000);
        expect(game.ethicsState.phase).toBe('ASK');
        expect(game.ethicsState.turnIndex).toBe(1);
    });

    it('ends the challenge window after every eligible player passes', () => {
        const rng = rngFrom(20);
        const game = makeGame(3, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        reduce(game, { type: 'PASS_CHALLENGE', actorSlot: 0 }, 1_000);
        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        reduce(game, { type: 'PASS_CHALLENGE', actorSlot: 2 }, 1_000);
        expect(game.ethicsState.phase).toBe('ASK');
        expect(game.ethicsState.turnIndex).toBe(1);
    });
});

describe('match skips the asking player challenge', () => {
    it('holds a two-player match on the result until the asking player continues', () => {
        const rng = rngFrom(25);
        const game = makeGame(2, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'YES');

        expect(game.ethicsState.active?.matched).toBe(true);
        expect(game.ethicsState.phase).toBe('REVEAL');
        expect(game.ethicsState.askingSlot).toBe(0);
        expect(game.ethicsState.turnIndex).toBe(0);
        expect(game.ethicsState.turnLog).toHaveLength(1);
        expect(game.ethicsState.turnLog[0]?.matched).toBe(true);
        expect(() => reduce(game, { type: 'CONTINUE', actorSlot: 1 }, 1_000)).toThrow(/asking player/i);

        reduce(game, { type: 'CONTINUE', actorSlot: 0 }, 1_000);
        expect(game.ethicsState.phase).toBe('ASK');
        expect(game.ethicsState.askingSlot).toBe(1);
        expect(game.ethicsState.turnIndex).toBe(1);
        expect(game.ethicsState.turnLog.at(-1)?.matched).toBe(true);
    });

    it('auto-passes the asking player after a three-player match and lets a bystander challenge', () => {
        const rng = rngFrom(26);
        const game = makeGame(3, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'YES');

        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        expect(game.ethicsState.active?.matched).toBe(true);
        expect(game.ethicsState.active?.askerPassedChallenge).toBe(true);
        expect(() => reduce(game, { type: 'CHALLENGE', reason: 'I still doubt that', actorSlot: 0 }, 1_000)).toThrow(
            /Cannot challenge/
        );

        reduce(game, { type: 'CHALLENGE', reason: 'That sounded rehearsed', actorSlot: 2 }, 1_000);
        expect(game.ethicsState.phase).toBe('DEFENSE');
        expect(game.ethicsState.active?.challengerSlot).toBe(2);
    });

    it('keeps the asking player first chance to challenge after a miss', () => {
        const rng = rngFrom(27);
        const game = makeGame(3, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');

        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        expect(game.ethicsState.active?.matched).toBe(false);
        expect(game.ethicsState.active?.askerPassedChallenge).toBe(false);
        expect(() => reduce(game, { type: 'CHALLENGE', reason: 'Too soon for others', actorSlot: 2 }, 1_000)).toThrow(
            /first chance/
        );
    });
});

describe('challenge votes', () => {
    it('sends a card from challenger to answerer on a bluff majority', () => {
        const rng = rngFrom(9);
        const game = makeGame(4, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        openVote(game, 1_000);
        voteAll(game, 1_000, { 2: 'BLUFF', 3: 'SINCERE' });

        expect(game.ethicsState.phase).toBe('GIVE_CARD');
        expect(game.ethicsState.active?.giveFromSlot).toBe(0);
        expect(game.ethicsState.active?.giveToSlot).toBe(1);
    });

    it('sends a card from answerer to challenger on a sincere majority', () => {
        const rng = rngFrom(10);
        const game = makeGame(4, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        openVote(game, 1_000);
        voteAll(game, 1_000, { 2: 'SINCERE', 3: 'SINCERE' });

        expect(game.ethicsState.phase).toBe('GIVE_CARD');
        expect(game.ethicsState.active?.giveFromSlot).toBe(1);
        expect(game.ethicsState.active?.giveToSlot).toBe(0);
    });

    it('breaks a five-player tie with the Judge and continues to give-card', () => {
        const rng = rngFrom(11);
        const game = makeGame(5, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        openVote(game, 1_000);
        voteAll(game, 1_000, { 2: 'SINCERE', 3: 'SINCERE', 4: 'BLUFF' });

        expect(game.ethicsState.judgeMode).toBe(false);
        expect(game.ethicsState.judgeVerdict).toBeTruthy();
        expect(game.ethicsState.judgeReason).toBeTruthy();
        expect(game.ethicsState.phase).toBe('GIVE_CARD');
        expect(game.ethicsState.active?.votes).toEqual({
            '0': 'BLUFF',
            '2': 'SINCERE',
            '3': 'SINCERE',
            '4': 'BLUFF'
        });
        const bluffWins = game.ethicsState.judgeVerdict === 'BLUFF';
        expect(game.ethicsState.active?.giveFromSlot).toBe(bluffWins ? 0 : 1);
        expect(game.ethicsState.active?.giveToSlot).toBe(bluffWins ? 1 : 0);
    });

    it('breaks a three-player 1–1 split with the Judge', () => {
        const rng = rngFrom(45);
        const game = makeGame(3, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        openVote(game, 1_000);
        reduce(game, { type: 'VOTE', vote: 'SINCERE', actorSlot: 2 }, 1_000);

        expect(game.ethicsState.judgeMode).toBe(false);
        expect(game.ethicsState.judgeVerdict).toBeTruthy();
        expect(game.ethicsState.phase).toBe('GIVE_CARD');
        expect(game.ethicsState.active?.votes).toEqual({ '0': 'BLUFF', '2': 'SINCERE' });
        const verdict = game.ethicsState.judgeVerdict!;
        const reason = game.ethicsState.judgeReason!;
        const bluffWins = verdict === 'BLUFF';
        expect(game.ethicsState.active?.giveFromSlot).toBe(bluffWins ? 0 : 1);
        expect(game.ethicsState.active?.giveToSlot).toBe(bluffWins ? 1 : 0);

        const giver = game.ethicsState.active!.giveFromSlot!;
        const dilemmaId = game.ethicsState.hands[String(giver)]![0]!;
        reduce(game, { type: 'GIVE_CARD', actorSlot: giver, dilemmaId }, 1_000, rng);
        const challenge = game.ethicsState.turnLog.at(-1)?.challenge;
        expect(challenge?.outcome).toBe(verdict);
        expect(challenge?.sincereVotes).toBe(1);
        expect(challenge?.bluffVotes).toBe(1);
        expect(challenge?.judgeReason).toBe(reason);
    });

    it('leaves the Judge out when the human tally has a majority', () => {
        const rng = rngFrom(46);
        const game = makeGame(3, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        openVote(game, 1_000);
        reduce(game, { type: 'VOTE', vote: 'BLUFF', actorSlot: 2 }, 1_000);

        expect(game.ethicsState.judgeVerdict).toBeNull();
        expect(game.ethicsState.judgeReason).toBeNull();
        expect(game.ethicsState.phase).toBe('GIVE_CARD');
        expect(game.ethicsState.active?.giveFromSlot).toBe(0);
        expect(game.ethicsState.active?.giveToSlot).toBe(1);
    });

    it('counts only the implied challenger Bluff when nobody else votes before the timeout', () => {
        const rng = rngFrom(47);
        const game = makeGame(3, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        openVote(game, 1_000);
        expect(game.ethicsState.phase).toBe('VOTE');
        expect(game.ethicsState.active?.votes).toEqual({ '0': 'BLUFF' });

        applyTimeout(game, game.ethicsState.phaseEndsAt, rng);

        expect(game.ethicsState.judgeVerdict).toBeNull();
        expect(game.ethicsState.phase).toBe('GIVE_CARD');
        expect(game.ethicsState.active?.giveFromSlot).toBe(0);
        expect(game.ethicsState.active?.giveToSlot).toBe(1);
    });

    it('does not let the answering player vote on their own answer', () => {
        const rng = rngFrom(28);
        const game = makeGame(3, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        openVote(game, 1_000);

        expect(() => reduce(game, { type: 'VOTE', vote: 'SINCERE', actorSlot: 1 }, 1_000)).toThrow(
            /answering player|own answer|cannot vote/i
        );
        expect(game.ethicsState.phase).toBe('VOTE');
        expect(game.ethicsState.active?.votes).toEqual({ '0': 'BLUFF' });
    });

    it('casts Bluff for the challenger and rejects an explicit challenger vote', () => {
        const rng = rngFrom(30);
        const game = makeGame(4, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        openVote(game, 1_000);

        expect(game.ethicsState.active?.votes).toEqual({ '0': 'BLUFF' });
        expect(() => reduce(game, { type: 'VOTE', vote: 'SINCERE', actorSlot: 0 }, 1_000)).toThrow(
            /challenger already counts as a Bluff vote/
        );
        expect(game.ethicsState.active?.votes).toEqual({ '0': 'BLUFF' });
    });

    it('resolves the vote when every player except the answerer and challenger has voted', () => {
        const rng = rngFrom(29);
        const game = makeGame(4, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        openVote(game, 1_000);

        reduce(game, { type: 'VOTE', vote: 'BLUFF', actorSlot: 2 }, 1_000);
        expect(game.ethicsState.phase).toBe('VOTE');
        reduce(game, { type: 'VOTE', vote: 'BLUFF', actorSlot: 3 }, 1_000);

        expect(game.ethicsState.phase).toBe('GIVE_CARD');
        expect(game.ethicsState.active?.giveFromSlot).toBe(0);
        expect(game.ethicsState.active?.giveToSlot).toBe(1);
        expect(game.ethicsState.active?.votes).toEqual({ '0': 'BLUFF', '2': 'BLUFF', '3': 'BLUFF' });
    });
});

describe('winning', () => {
    it('wins only by matching the last dilemma, not by giving a last card in a challenge', () => {
        const rng = rngFrom(12);
        const matchGame = makeGame(3, 1_000, rng);
        const matchAsker = matchGame.ethicsState.askingSlot;
        matchGame.ethicsState.hands[String(matchAsker)] = [matchGame.ethicsState.hands[String(matchAsker)]![0]!];
        setAskerReply(matchGame, 'YES');
        ask(matchGame, 1_000);
        answer(matchGame, 1_000, rng, 'YES');
        expect(matchGame.ethicsState.winnerSlot).toBe(matchAsker);
        expect(matchGame.ethicsState.hands[String(matchAsker)]).toHaveLength(0);
        // Winning match completes immediately (no REVEAL+Continue gate).
        expect(matchGame.ethicsState.phase).toBe('GAME_OVER');
        expect(matchGame.status).toBe('COMPLETED');

        const giveGame = makeGame(4, 1_000, rngFrom(13));
        playToChallengeWindow(giveGame, 1_000, rngFrom(13), 'NO');
        openVote(giveGame, 1_000);
        const lastCard = giveGame.ethicsState.hands['0']![0]!;
        giveGame.ethicsState.hands['0'] = [lastCard];
        voteAll(giveGame, 1_000, { 2: 'BLUFF', 3: 'BLUFF' });
        expect(giveGame.ethicsState.phase).toBe('GIVE_CARD');
        reduce(giveGame, { type: 'GIVE_CARD', actorSlot: 0, dilemmaId: lastCard }, 1_000, rngFrom(13));

        expect(giveGame.ethicsState.hands['0']).toHaveLength(0);
        expect(giveGame.ethicsState.winnerSlot).toBeNull();
        expect(giveGame.status).toBe('ACTIVE');
        expect(giveGame.ethicsState.phase).toBe('ASK');
    });
});

describe('timeouts', () => {
    it('does not skip an untimed ask', () => {
        const rng = rngFrom(15);
        const game = makeGame(3, 1_000, rng);
        game.ethicsState.timersEnabled = false;
        game.ethicsState.phaseEndsAt = 0;
        const asker = game.ethicsState.askingSlot;
        applyTimeout(game, 1_000_000, rng);

        expect(game.ethicsState.phase).toBe('ASK');
        expect(game.ethicsState.askingSlot).toBe(asker);
        expect(game.ethicsState.turnIndex).toBe(0);
    });

    it('skips the asking turn when the ask timer expires', () => {
        const rng = rngFrom(14);
        const game = makeGame(3, 1_000, rng);
        const asker = game.ethicsState.askingSlot;
        applyTimeout(game, game.ethicsState.phaseEndsAt, rng);

        expect(game.ethicsState.phase).toBe('ASK');
        expect(game.ethicsState.turnIndex).toBe(1);
        expect(game.ethicsState.askingSlot).toBe((asker + 1) % 3);
        expect(game.ethicsState.active?.askingSlot).toBe(game.ethicsState.askingSlot);
        expect(game.ethicsState.active?.dilemmaId).toBeNull();
    });

    it('lets the asker pass automatically when they cannot challenge', () => {
        const rng = rngFrom(16);
        const game = makeGame(3, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        expect(game.ethicsState.active?.askerPassedChallenge).toBe(false);

        const lastCardGame = makeGame(3, 1_000, rngFrom(17));
        const asker = lastCardGame.ethicsState.askingSlot;
        lastCardGame.ethicsState.hands[String(asker)] = lastCardGame.ethicsState.hands[String(asker)]!.slice(0, 2);
        playToChallengeWindow(lastCardGame, 1_000, rngFrom(17), 'YES');
        expect(lastCardGame.ethicsState.hands[String(asker)]).toHaveLength(1);
        expect(lastCardGame.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        expect(lastCardGame.ethicsState.active?.askerPassedChallenge).toBe(true);
    });

    it('skips the challenge window when nobody can challenge', () => {
        const rng = rngFrom(18);
        const game = makeGame(3, 1_000, rng);
        game.ethicsState.hands['1'] = [game.ethicsState.hands['1']![0]!];
        playToChallengeWindow(game, 1_000, rng, 'YES');
        expect(game.ethicsState.phase).toBe('REVEAL');
        expect(game.ethicsState.askingSlot).toBe(0);
        expect(game.ethicsState.turnIndex).toBe(0);
        reduce(game, { type: 'CONTINUE', actorSlot: 0 }, 1_000);
        expect(game.ethicsState.phase).toBe('ASK');
        expect(game.ethicsState.askingSlot).toBe(1);
        expect(game.ethicsState.turnIndex).toBe(1);
    });

    it('answers DEPENDS with No answer given when the answer timer expires', () => {
        const rng = rngFrom(15);
        const game = makeGame(3, 1_000, rng);
        setAskerReply(game, 'YES');
        ask(game, 1_000);
        applyTimeout(game, game.ethicsState.phaseEndsAt, rng);

        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        expect(game.ethicsState.active?.answer).toBe('DEPENDS');
        expect(game.ethicsState.active?.dependsReason).toBe(NO_ANSWER_REASON);
        expect(game.ethicsState.active?.dependsReason).toBe('No answer given');
    });
});

describe('last-player challenge timeout', () => {
    it('starts a 20s deadline on an untimed two-player miss', () => {
        const rng = rngFrom(40);
        const game = makeGame(2, 1_000, rng);
        game.ethicsState.timersEnabled = false;
        game.ethicsState.phaseEndsAt = 0;
        playToChallengeWindow(game, 5_000, rng, 'NO');

        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        expect(game.ethicsState.phaseEndsAt).toBe(5_000 + CHALLENGE_WINDOW_MS);
    });

    it('does not start the 20s clock on a three-player miss until one remains', () => {
        const rng = rngFrom(41);
        const game = makeGame(3, 1_000, rng);
        game.ethicsState.timersEnabled = false;
        game.ethicsState.phaseEndsAt = 0;
        playToChallengeWindow(game, 5_000, rng, 'NO');

        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        expect(game.ethicsState.phaseEndsAt).toBe(0);

        reduce(game, { type: 'PASS_CHALLENGE', actorSlot: 0 }, 6_000);
        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        expect(game.ethicsState.phaseEndsAt).toBe(6_000 + CHALLENGE_WINDOW_MS);
    });

    it('auto-passes the last player when the 20s deadline expires', () => {
        const rng = rngFrom(42);
        const game = makeGame(2, 1_000, rng);
        game.ethicsState.timersEnabled = false;
        playToChallengeWindow(game, 5_000, rng, 'NO');
        const endsAt = game.ethicsState.phaseEndsAt;
        expect(endsAt).toBe(5_000 + CHALLENGE_WINDOW_MS);

        applyTimeout(game, endsAt, rng);
        expect(game.ethicsState.phase).toBe('ASK');
        expect(game.ethicsState.turnIndex).toBe(1);
        expect(game.ethicsState.askingSlot).toBe(1);
    });

    it('takes the earlier of the phase timer and the last-player 20s clock', () => {
        const rng = rngFrom(43);
        const game = makeGame(3, 1_000, rng);
        game.ethicsState.timersEnabled = true;
        game.ethicsState.timeLimitMs = 60_000;
        playToChallengeWindow(game, 5_000, rng, 'YES');

        // Match auto-passes the asker; only slot 2 remains → 20s, not 60s.
        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        expect(game.ethicsState.phaseEndsAt).toBe(5_000 + CHALLENGE_WINDOW_MS);
    });

    it('starts the 20s clock when a leave leaves one undecided challenger', () => {
        const rng = rngFrom(44);
        const game = makeGame(4, 1_000, rng);
        game.ethicsState.timersEnabled = false;
        playToChallengeWindow(game, 5_000, rng, 'NO');
        reduce(game, { type: 'PASS_CHALLENGE', actorSlot: 0 }, 6_000);
        expect(game.ethicsState.phaseEndsAt).toBe(0);

        // Slots 2 and 3 still undecided; remove slot 2 → only slot 3 remains.
        applyActiveLeave(game, 2, 7_000);
        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        expect(game.ethicsState.phaseEndsAt).toBe(7_000 + CHALLENGE_WINDOW_MS);
    });
});

describe('two-player AI judge', () => {
    it('alternates asks between the two humans', () => {
        const rng = rngFrom(20);
        const game = makeGame(2, 1_000, rng);
        expect(game.ethicsState.judgeMode).toBe(true);
        expect(game.ethicsState.askingSlot).toBe(0);
        setAskerReply(game, 'YES');
        ask(game, 1_000, 1);
        answer(game, 1_000, rng, 'NO');
        expect(game.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        skipTimedPhase(game, rng);
        expect(game.ethicsState.phase).toBe('ASK');
        expect(game.ethicsState.askingSlot).toBe(1);
        expect(game.ethicsState.turnIndex).toBe(1);
    });

    it('routes challenges through the AI judge instead of VOTE', () => {
        const rng = rngFrom(21);
        const game = makeGame(2, 1_000, rng);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        reduce(game, { type: 'CHALLENGE', reason: 'Sounds false', actorSlot: 0 }, 1_000);
        reduce(game, { type: 'DEFENSE', text: 'I answered honestly about this', actorSlot: 1 }, 1_000);
        reduce(game, { type: 'REBUTTAL', text: 'Still unconvinced', actorSlot: 0 }, 1_000);

        expect(() => reduce(game, { type: 'VOTE', vote: 'BLUFF', actorSlot: 0 }, 1_000)).toThrow(
            /AI judge rules Challenges|Not the vote phase/
        );
        expect(game.ethicsState.judgeVerdict).toBe('SINCERE');
        expect(game.ethicsState.phase).toBe('GIVE_CARD');
        expect(game.ethicsState.active?.giveFromSlot).toBe(1);
        expect(game.ethicsState.active?.giveToSlot).toBe(0);
    });

    it('treats a thin Depends reason as a bluff under the stub judge', () => {
        const rng = rngFrom(23);
        const thin = makeGame(2, 1_000, rng);
        setAskerReply(thin, 'YES');
        ask(thin, 1_000, 1);
        answer(thin, 1_000, rng, 'DEPENDS', 'no');
        expect(thin.ethicsState.phase).toBe('CHALLENGE_WINDOW');
        reduce(thin, { type: 'CHALLENGE', reason: 'Too thin', actorSlot: 0 }, 1_000);
        reduce(thin, { type: 'DEFENSE', text: 'I stand by it', actorSlot: 1 }, 1_000);
        reduce(thin, { type: 'REBUTTAL', text: '', actorSlot: 0 }, 1_000);

        expect(thin.ethicsState.judgeVerdict).toBe('BLUFF');
        expect(thin.ethicsState.phase).toBe('GIVE_CARD');
        expect(thin.ethicsState.active?.giveFromSlot).toBe(0);
        expect(thin.ethicsState.active?.giveToSlot).toBe(1);
    });

    it('keeps three-player jury votes on the VOTE path', () => {
        const rng = rngFrom(24);
        const game = makeGame(3, 1_000, rng);
        expect(game.ethicsState.judgeMode).toBe(false);
        playToChallengeWindow(game, 1_000, rng, 'NO');
        openVote(game, 1_000);
        expect(game.ethicsState.phase).toBe('VOTE');
    });
});
