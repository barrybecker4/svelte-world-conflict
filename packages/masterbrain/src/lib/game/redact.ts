import type { GameRecord, GuesserBoard, MasterbrainState, Player } from './types';

function emptyOtherBoard(board: GuesserBoard): GuesserBoard {
    return {
        slotIndex: board.slotIndex,
        guesses: [],
        pending: null,
        status: board.status
    };
}

/**
 * Redact game for a viewer slot.
 * - Guesser: no secret; only own board rows; other boards stripped to status.
 * - Master: full state including secret.
 * - forSlot null (broadcast): strip secret and all guess rows (status only).
 */
export function redactGameForSlot(game: GameRecord, forSlot: number | null): GameRecord {
    if (game.status === 'PENDING') {
        return {
            ...game,
            masterbrain: {
                ...game.masterbrain,
                secret: [],
                secretLocked: game.masterbrain.secretLocked
            }
        };
    }

    const viewer: Player | undefined =
        forSlot === null ? undefined : game.players.find(p => p.slotIndex === forSlot);
    const isMaster = viewer?.role === 'master';

    if (isMaster) {
        return game;
    }

    const mb = game.masterbrain;
    const boards: GuesserBoard[] = mb.boards.map(b => {
        if (forSlot !== null && b.slotIndex === forSlot) return b;
        return emptyOtherBoard(b);
    });

    const masterbrain: MasterbrainState = {
        ...mb,
        secret: [],
        boards
    };

    return { ...game, masterbrain };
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
            const board = game.masterbrain.boards.find(b => b.slotIndex === p.slotIndex);
            const last = board?.guesses[board.guesses.length - 1];
            return {
                slotIndex: p.slotIndex,
                name: p.name,
                guessCount: board?.guesses.length ?? 0,
                status: board?.status ?? 'active',
                lastBlack: last ? last.counts.black : null,
                lastWhite: last ? last.counts.white : null
            };
        });
}
