import type { ColorIndex, GameRecord, GuesserBoard, ScoredGuess } from './types';
import { codesEqual, isPerfectScore, scoreGuess } from './scoring';
import { assertValidPegs } from './pegValidation';
import { getBoard, mapBoard } from './boards';
import { finishIfNoGuessersLeft } from './resign';

function assertActive(game: GameRecord): void {
    if (game.status !== 'ACTIVE') throw new Error('Game is not active');
}

function assertCanSubmitGuess(game: GameRecord, guesserSlot: number): GuesserBoard {
    const state = game.codeCracker;
    if (!state.secretLocked) throw new Error('Secret is not locked yet');
    const player = game.players.find(p => p.slotIndex === guesserSlot);
    if (!player || player.role !== 'guesser') throw new Error('Not a guesser');

    const board = getBoard(state, guesserSlot);
    if (!board) throw new Error('No board for guesser');
    if (board.status === 'eliminated') throw new Error('Guesser is eliminated');
    if (board.status === 'solved') throw new Error('Guesser already solved');
    if (board.pending) throw new Error('A guess is already waiting to be scored');
    if (board.guesses.length >= state.options.maxGuesses) throw new Error('Max guesses reached');
    return board;
}

function assertNotDuplicateGuess(board: GuesserBoard, pegs: ColorIndex[]): void {
    for (const g of board.guesses) {
        if (codesEqual(g.pegs, pegs)) throw new Error('Duplicate guess');
    }
}

export function submitGuess(
    game: GameRecord,
    guesserSlot: number,
    pegs: ColorIndex[],
    now = Date.now()
): GameRecord {
    assertActive(game);
    const state = game.codeCracker;
    const board = assertCanSubmitGuess(game, guesserSlot);
    assertValidPegs(pegs, state.options.positions, state.options.numColors, 'Guess');
    assertNotDuplicateGuess(board, pegs);

    const pending = {
        pegs: [...pegs],
        submittedAt: now,
        scoreDeadlineAt: now + state.options.autoScoreSeconds * 1000
    };

    const boards = state.boards.map(b =>
        b.slotIndex === guesserSlot
            ? { ...b, pending, status: 'waiting_score' as const }
            : b
    );

    return {
        ...game,
        codeCracker: { ...state, boards },
        lastMoveAt: now,
        lastUpdateAt: now
    };
}

function scorePendingOnBoard(
    secret: ColorIndex[],
    pendingPegs: ColorIndex[],
    scoringMode: GameRecord['codeCracker']['options']['scoringMode'],
    positions: number,
    now: number
): { scored: ScoredGuess; perfect: boolean } {
    const { counts, pegMarks } = scoreGuess(secret, pendingPegs, scoringMode);
    return {
        scored: {
            pegs: [...pendingPegs],
            counts,
            pegMarks,
            scoredAt: now
        },
        perfect: isPerfectScore(counts, positions)
    };
}

function nextBoardStatusAfterScore(
    perfect: boolean,
    guessCount: number,
    maxGuesses: number
): GuesserBoard['status'] {
    if (perfect) return 'solved';
    if (guessCount >= maxGuesses) return 'eliminated';
    return 'active';
}

function completeWithWinner(
    game: GameRecord,
    nextState: GameRecord['codeCracker'],
    winnerSlot: number,
    now: number
): GameRecord {
    return {
        ...game,
        status: 'COMPLETED',
        codeCracker: { ...nextState, winnerSlotIndex: winnerSlot, noWinner: false },
        lastMoveAt: now,
        lastUpdateAt: now
    };
}

export function applyScoreForBoard(
    game: GameRecord,
    guesserSlot: number,
    now = Date.now()
): GameRecord {
    assertActive(game);
    const state = game.codeCracker;
    if (!state.secretLocked || state.secret.length === 0) {
        throw new Error('Secret is not locked');
    }
    const board = getBoard(state, guesserSlot);
    if (!board?.pending) throw new Error('No pending guess to score');

    const { scored, perfect } = scorePendingOnBoard(
        state.secret,
        board.pending.pegs,
        state.options.scoringMode,
        state.options.positions,
        now
    );
    const guesses = [...board.guesses, scored];
    const nextStatus = nextBoardStatusAfterScore(
        perfect,
        guesses.length,
        state.options.maxGuesses
    );

    const nextState = {
        ...mapBoard(state, guesserSlot, b => ({
            ...b,
            guesses,
            pending: null,
            status: nextStatus
        })),
        winnerSlotIndex: perfect ? guesserSlot : state.winnerSlotIndex,
        noWinner: state.noWinner
    };

    if (perfect) {
        return completeWithWinner(game, nextState, guesserSlot, now);
    }

    return finishIfNoGuessersLeft(game, nextState, now);
}

/** Apply auto-score for any pending guesses whose deadline has passed. */
export function enforceScoreDeadlines(game: GameRecord, now = Date.now()): GameRecord {
    if (game.status !== 'ACTIVE') return game;
    if (!game.codeCracker.secretLocked) return game;
    let current = game;
    const due = current.codeCracker.boards
        .filter(b => b.pending && b.pending.scoreDeadlineAt <= now)
        .map(b => b.slotIndex);
    for (const slot of due) {
        if (current.status !== 'ACTIVE') break;
        current = applyScoreForBoard(current, slot, now);
    }
    return current;
}
