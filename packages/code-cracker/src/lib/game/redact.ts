import type { BoardProgress, GameRecord, GuesserBoard, CodeCrackerState, Player } from './types';

function boardProgress(board: GuesserBoard): BoardProgress {
    if (board.progress) return board.progress;
    const last = board.guesses[board.guesses.length - 1];
    return {
        guessCount: board.guesses.length,
        last: last ? { ...last.counts } : null
    };
}

function emptyOtherBoard(board: GuesserBoard): GuesserBoard {
    return {
        slotIndex: board.slotIndex,
        guesses: [],
        pending: null,
        status: board.status,
        progress: boardProgress(board)
    };
}

/**
 * Redact game for a viewer slot.
 * - Guesser: no secret; only own board rows; other boards stripped to status + progress.
 * - Master: full state including secret.
 * - forSlot null (broadcast): strip secret and all guess rows (status + progress).
 */
export function redactGameForSlot(game: GameRecord, forSlot: number | null): GameRecord {
    if (game.status === 'PENDING') {
        return {
            ...game,
            codeCracker: {
                ...game.codeCracker,
                secret: [],
                secretLocked: game.codeCracker.secretLocked
            }
        };
    }

    const viewer: Player | undefined = forSlot === null ? undefined : game.players.find(p => p.slotIndex === forSlot);
    const isMaster = viewer?.role === 'master';

    if (isMaster) {
        return game;
    }

    const mb = game.codeCracker;
    const boards: GuesserBoard[] = mb.boards.map(b => {
        if (forSlot !== null && b.slotIndex === forSlot) return b;
        return emptyOtherBoard(b);
    });

    const revealSecret = game.status === 'COMPLETED';
    const codeCracker: CodeCrackerState = {
        ...mb,
        secret: revealSecret ? [...mb.secret] : [],
        boards
    };

    return { ...game, codeCracker };
}

/** Nav-safe summary: counts visible without other boards' pegs. */
export function guesserNavSummary(game: GameRecord): Array<{
    slotIndex: number;
    name: string;
    guessCount: number;
    status: GuesserBoard['status'];
    lastBlack: number | null;
    lastWhite: number | null;
}> {
    return game.players
        .filter(p => p.role === 'guesser')
        .map(p => {
            const board = game.codeCracker.boards.find(b => b.slotIndex === p.slotIndex);
            const progress = board ? boardProgress(board) : { guessCount: 0, last: null };
            return {
                slotIndex: p.slotIndex,
                name: p.name,
                guessCount: progress.guessCount,
                status: board?.status ?? 'active',
                lastBlack: progress.last ? progress.last.black : null,
                lastWhite: progress.last ? progress.last.white : null
            };
        });
}
