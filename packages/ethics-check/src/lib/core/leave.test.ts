import { describe, expect, it } from 'vitest';
import { PLAYER_COLORS } from './constants';
import { dealInitialState } from './deal';
import { reduce } from './reducer';
import type { GameRecord, Player, Reply, VerdictVote } from './types';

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

function makeGame(playerCount: number, now = 1_000, rng: () => number = rngFrom(1)): GameRecord {
    const players = seatedPlayers(playerCount);
    return {
        gameId: 'test-game',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        players,
        maxPlayers: playerCount,
        ethicsState: dealInitialState(players, [...FAKE_IDS], ['everyone', 'teen', 'mature'], [], now, rng, {
            timersEnabled: true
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
}

function answer(game: GameRecord, now: number, rng: () => number, reply: Reply, dependsReason?: string): void {
    const answeringSlot = game.ethicsState.active!.answeringSlot!;
    reduce(game, { type: 'ANSWER', actorSlot: answeringSlot, answer: reply, dependsReason }, now, rng);
}

function openVote(game: GameRecord, now: number, challenger = 0, answerer = 1): void {
    reduce(game, { type: 'CHALLENGE', reason: 'I do not believe that answer', actorSlot: challenger }, now);
    reduce(game, { type: 'DEFENSE', text: 'I answered honestly', actorSlot: answerer }, now);
    reduce(game, { type: 'REBUTTAL', text: 'Still unconvinced', actorSlot: challenger }, now);
}

function playToVote(game: GameRecord, now: number, rng: () => number): void {
    setAskerReply(game, 'YES');
    ask(game, now, 1);
    answer(game, now, rng, 'NO');
    openVote(game, now, 0, 1);
}

describe('mid-game leave', () => {
    it('switches a three-player VOTE to the AI judge when one player leaves', () => {
        const rng = rngFrom(30);
        const game = makeGame(3, 1_000, rng);
        expect(game.ethicsState.judgeMode).toBe(false);
        playToVote(game, 1_000, rng);
        expect(game.ethicsState.phase).toBe('VOTE');

        reduce(game, { type: 'VOTE', vote: 'SINCERE' as VerdictVote, actorSlot: 0 }, 1_000);
        reduce(game, { type: 'LEAVE', actorSlot: 2 }, 1_100);

        expect(game.players[2]!.name).toBe('');
        expect(game.ethicsState.judgeMode).toBe(true);
        expect(game.ethicsState.judgeVerdict).toBeTruthy();
        expect(game.ethicsState.phase).toBe('GIVE_CARD');
        expect(game.status).toBe('ACTIVE');
    });

    it('keeps a four-player jury of the remaining three after a leave during VOTE', () => {
        const rng = rngFrom(31);
        const game = makeGame(4, 1_000, rng);
        playToVote(game, 1_000, rng);
        expect(game.ethicsState.phase).toBe('VOTE');

        reduce(game, { type: 'VOTE', vote: 'BLUFF' as VerdictVote, actorSlot: 0 }, 1_000);
        reduce(game, { type: 'LEAVE', actorSlot: 3 }, 1_100);

        expect(game.ethicsState.judgeMode).toBe(false);
        expect(game.ethicsState.phase).toBe('VOTE');
        expect(Object.keys(game.ethicsState.active!.votes)).not.toContain('3');

        reduce(game, { type: 'VOTE', vote: 'BLUFF' as VerdictVote, actorSlot: 2 }, 1_200);
        expect(game.ethicsState.phase).toBe('GIVE_CARD');
        expect(game.ethicsState.active?.giveFromSlot).toBe(0);
        expect(game.ethicsState.active?.giveToSlot).toBe(1);
    });

    it('breaks a tied leftover tally with the Judge after a leave during VOTE', () => {
        const rng = rngFrom(35);
        const game = makeGame(4, 1_000, rng);
        playToVote(game, 1_000, rng);
        expect(game.ethicsState.phase).toBe('VOTE');

        // Answerer is slot 1 (cannot vote). Slot 0 sincere, slot 2 bluff, slot 3 leaves → 1–1.
        reduce(game, { type: 'VOTE', vote: 'SINCERE' as VerdictVote, actorSlot: 0 }, 1_000);
        reduce(game, { type: 'VOTE', vote: 'BLUFF' as VerdictVote, actorSlot: 2 }, 1_050);
        reduce(game, { type: 'LEAVE', actorSlot: 3 }, 1_100);

        expect(game.ethicsState.judgeMode).toBe(false);
        expect(game.ethicsState.judgeVerdict).toBeTruthy();
        expect(game.ethicsState.phase).toBe('GIVE_CARD');
        expect(game.ethicsState.active?.votes).toEqual({ '0': 'SINCERE', '2': 'BLUFF' });
        const bluffWins = game.ethicsState.judgeVerdict === 'BLUFF';
        expect(game.ethicsState.active?.giveFromSlot).toBe(bluffWins ? 0 : 1);
        expect(game.ethicsState.active?.giveToSlot).toBe(bluffWins ? 1 : 0);
    });

    it('skips the unfinished turn when the asking player leaves during ASK', () => {
        const rng = rngFrom(32);
        const game = makeGame(3, 1_000, rng);
        expect(game.ethicsState.phase).toBe('ASK');
        expect(game.ethicsState.askingSlot).toBe(0);

        const handBefore = [...game.ethicsState.hands['0']!];
        const deckBefore = game.ethicsState.dilemmaDeck.length;
        const replyBefore = game.ethicsState.replies['0'];

        reduce(game, { type: 'LEAVE', actorSlot: 0 }, 1_100);

        expect(game.players[0]!.name).toBe('');
        expect(game.ethicsState.hands['0']).toEqual([]);
        expect(game.ethicsState.dilemmaDeck.length).toBe(deckBefore + handBefore.length);
        expect(game.ethicsState.replyDiscard).toContain(replyBefore);
        expect(game.ethicsState.phase).toBe('ASK');
        expect(game.ethicsState.askingSlot).toBe(1);
        expect(game.ethicsState.turnIndex).toBe(1);
        expect(game.hostSlotIndex).toBe(1);
    });

    it('ends the game when only one human remains', () => {
        const rng = rngFrom(33);
        const game = makeGame(2, 1_000, rng);
        expect(game.ethicsState.judgeMode).toBe(true);

        reduce(game, { type: 'LEAVE', actorSlot: 1 }, 1_100);

        expect(game.players[1]!.name).toBe('');
        expect(game.status).toBe('COMPLETED');
        expect(game.ethicsState.phase).toBe('GAME_OVER');
        expect(game.ethicsState.winnerSlot).toBeNull();
        expect(game.ethicsState.endedByLeave).toBe(true);
    });

    it('skips ANSWER when the answering player leaves', () => {
        const rng = rngFrom(34);
        const game = makeGame(3, 1_000, rng);
        setAskerReply(game, 'YES');
        ask(game, 1_000, 1);
        expect(game.ethicsState.phase).toBe('ANSWER');
        expect(game.ethicsState.active?.answeringSlot).toBe(1);

        reduce(game, { type: 'LEAVE', actorSlot: 1 }, 1_100);

        expect(game.ethicsState.phase).toBe('ASK');
        expect([0, 2]).toContain(game.ethicsState.askingSlot);
        expect(game.ethicsState.turnIndex).toBe(1);
    });
});
