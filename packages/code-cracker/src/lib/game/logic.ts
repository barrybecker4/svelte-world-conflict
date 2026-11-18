import type {
    ColorIndex,
    GameOptions,
    GameRecord,
    GuesserBoard,
    CodeCrackerState,
    Player,
    ScoredGuess
} from './types';
import { codesEqual, isPerfectScore, scoreGuess } from './scoring';
import { normalizeOptions } from './options';

export function createEmptyBoard(slotIndex: number): GuesserBoard {
    return {
        slotIndex,
        guesses: [],
        pending: null,
        status: 'active'
    };
}

export function createInitialCodeCracker(
    options: Partial<GameOptions> | undefined,
    guesserSlots: number[]
): CodeCrackerState {
    return {
        options: normalizeOptions(options),
        secret: [],
        secretLocked: false,
        boards: guesserSlots.map(createEmptyBoard),
        winnerSlotIndex: null,
        noWinner: false,
        secretLockedAt: null
    };
}

export function getBoard(state: CodeCrackerState, slotIndex: number): GuesserBoard | null {
    return state.boards.find(b => b.slotIndex === slotIndex) ?? null;
}

function assertActive(game: GameRecord): void {
    if (game.status !== 'ACTIVE') throw new Error('Game is not active');
}

export function setSecretDraft(state: CodeCrackerState, pegs: ColorIndex[]): CodeCrackerState {
    if (state.secretLocked) throw new Error('Secret is already locked');
    const { positions, numColors } = state.options;
    if (pegs.length !== positions) throw new Error(`Secret must have ${positions} positions`);
    for (const p of pegs) {
        if (!Number.isInteger(p) || p < 0 || p >= numColors) {
            throw new Error(`Invalid color index ${p}`);
        }
    }
    return { ...state, secret: [...pegs] };
}

export function lockSecret(state: CodeCrackerState, now = Date.now()): CodeCrackerState {
    if (state.secretLocked) throw new Error('Secret is already locked');
    const { positions, numColors } = state.options;
    if (state.secret.length !== positions) {
        throw new Error('Secret must be fully set before locking');
    }
    for (const p of state.secret) {
        if (!Number.isInteger(p) || p < 0 || p >= numColors) {
            throw new Error(`Invalid color index ${p}`);
        }
    }
    return {
        ...state,
        secretLocked: true,
        secretLockedAt: now,
        secret: [...state.secret]
    };
}

export function generateRandomSecret(positions: number, numColors: number, rng = Math.random): ColorIndex[] {
    const out: ColorIndex[] = [];
    for (let i = 0; i < positions; i++) {
        out.push(Math.floor(rng() * numColors));
    }
    return out;
}

export function lockRandomSecret(state: CodeCrackerState, now = Date.now(), rng = Math.random): CodeCrackerState {
    const secret = generateRandomSecret(state.options.positions, state.options.numColors, rng);
    return lockSecret({ ...state, secret }, now);
}

function validateGuessPegs(state: CodeCrackerState, pegs: ColorIndex[]): void {
    const { positions, numColors } = state.options;
    if (pegs.length !== positions) throw new Error(`Guess must have ${positions} positions`);
    for (const p of pegs) {
        if (!Number.isInteger(p) || p < 0 || p >= numColors) {
            throw new Error(`Invalid color index ${p}`);
        }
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
    if (!state.secretLocked) throw new Error('Secret is not locked yet');
    const player = game.players.find(p => p.slotIndex === guesserSlot);
    if (!player || player.role !== 'guesser') throw new Error('Not a guesser');

    const board = getBoard(state, guesserSlot);
    if (!board) throw new Error('No board for guesser');
    if (board.status === 'eliminated') throw new Error('Guesser is eliminated');
    if (board.status === 'solved') throw new Error('Guesser already solved');
    if (board.pending) throw new Error('A guess is already waiting to be scored');
    if (board.guesses.length >= state.options.maxGuesses) throw new Error('Max guesses reached');

    validateGuessPegs(state, pegs);
    for (const g of board.guesses) {
        if (codesEqual(g.pegs, pegs)) throw new Error('Duplicate guess');
    }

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

function mapBoard(
    state: CodeCrackerState,
    slotIndex: number,
    fn: (b: GuesserBoard) => GuesserBoard
): CodeCrackerState {
    return {
        ...state,
        boards: state.boards.map(b => (b.slotIndex === slotIndex ? fn(b) : b))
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

    const { counts, pegMarks } = scoreGuess(
        state.secret,
        board.pending.pegs,
        state.options.scoringMode
    );
    const scored: ScoredGuess = {
        pegs: [...board.pending.pegs],
        counts,
        pegMarks,
        scoredAt: now
    };
    const guesses = [...board.guesses, scored];
    const perfect = isPerfectScore(counts, state.options.positions);

    let nextStatus = board.status;
    let winnerSlotIndex = state.winnerSlotIndex;
    let noWinner = state.noWinner;
    let status = game.status;

    if (perfect) {
        nextStatus = 'solved';
        winnerSlotIndex = guesserSlot;
        status = 'COMPLETED';
    } else if (guesses.length >= state.options.maxGuesses) {
        nextStatus = 'eliminated';
    } else {
        nextStatus = 'active';
    }

    let nextState = mapBoard(state, guesserSlot, b => ({
        ...b,
        guesses,
        pending: null,
        status: nextStatus
    }));
    nextState = {
        ...nextState,
        winnerSlotIndex,
        noWinner
    };

    if (status === 'COMPLETED') {
        return {
            ...game,
            status,
            codeCracker: nextState,
            lastMoveAt: now,
            lastUpdateAt: now
        };
    }

    // All remaining guessers eliminated?
    const anyActive = nextState.boards.some(
        b => b.status === 'active' || b.status === 'waiting_score'
    );
    if (!anyActive && nextState.boards.every(b => b.status === 'eliminated')) {
        nextState = { ...nextState, noWinner: true, winnerSlotIndex: null };
        status = 'COMPLETED';
    }

    return {
        ...game,
        status,
        codeCracker: nextState,
        lastMoveAt: now,
        lastUpdateAt: now
    };
}

function finishIfNoGuessersLeft(game: GameRecord, state: CodeCrackerState, now: number): GameRecord {
    const anyActive = state.boards.some(b => b.status === 'active' || b.status === 'waiting_score');
    if (anyActive) {
        return {
            ...game,
            codeCracker: state,
            lastMoveAt: now,
            lastUpdateAt: now
        };
    }
    return {
        ...game,
        status: 'COMPLETED',
        codeCracker: { ...state, noWinner: true, winnerSlotIndex: null },
        lastMoveAt: now,
        lastUpdateAt: now
    };
}

/**
 * A seated human leaves the match.
 * Guessers are eliminated (a pending guess is dropped). The Master forfeits and the match ends.
 */
export function resignSeat(game: GameRecord, slotIndex: number, now = Date.now()): GameRecord {
    assertActive(game);
    const player = game.players.find(p => p.slotIndex === slotIndex);
    if (!player) throw new Error('Player not in game');
    if (player.isAI) throw new Error('AI cannot resign');

    if (player.role === 'master') {
        return {
            ...game,
            status: 'COMPLETED',
            codeCracker: { ...game.codeCracker, noWinner: true, winnerSlotIndex: null },
            lastMoveAt: now,
            lastUpdateAt: now
        };
    }

    const board = getBoard(game.codeCracker, slotIndex);
    if (!board) throw new Error('No board for guesser');
    if (board.status === 'eliminated') throw new Error('Guesser is eliminated');
    if (board.status === 'solved') throw new Error('Guesser already solved');

    const nextState = mapBoard(game.codeCracker, slotIndex, b => ({
        ...b,
        pending: null,
        status: 'eliminated'
    }));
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

export function masterSlot(players: Player[]): number {
    const m = players.find(p => p.role === 'master');
    if (!m) throw new Error('No master seat');
    return m.slotIndex;
}

export function guesserSlots(players: Player[]): number[] {
    return players.filter(p => p.role === 'guesser').map(p => p.slotIndex);
}
