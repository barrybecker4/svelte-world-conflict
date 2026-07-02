import {
    DEFAULT_MAX_PLAYERS,
    DEFAULT_ROUND_DURATION_MINUTES,
    MAX_PLAYERS,
    MAX_ROUND_DURATION_MINUTES,
    MAX_ROUND_DURATION_MS,
    MIN_PLAYERS,
    MIN_ROUND_DURATION_MINUTES,
    MIN_ROUND_DURATION_MS,
    PLAYER_COLORS,
    resolveBoardSize,
    type BoardSize
} from './constants';

export function clampInt(n: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, Math.trunc(n)));
}

export function clampMaxPlayers(n: number): number {
    return clampInt(n, MIN_PLAYERS, Math.min(MAX_PLAYERS, PLAYER_COLORS.length));
}

export function clampRoundDurationMinutes(n: number): number {
    return clampInt(n, MIN_ROUND_DURATION_MINUTES, MAX_ROUND_DURATION_MINUTES);
}

export function resolveRoundDurationMs(minutes: number): number {
    return clampInt(minutes * 60_000, MIN_ROUND_DURATION_MS, MAX_ROUND_DURATION_MS);
}

export interface ResolvedCreateGameOptions {
    maxPlayers: number;
    roundDurationMinutes: number;
    roundDurationMs: number;
    boardSize: BoardSize;
}

export function resolveCreateGameOptions(body: {
    maxPlayers?: number;
    roundDurationMinutes?: number;
    boardSize?: number;
}): ResolvedCreateGameOptions {
    const roundDurationMinutes = clampRoundDurationMinutes(
        typeof body.roundDurationMinutes === 'number'
            ? body.roundDurationMinutes
            : DEFAULT_ROUND_DURATION_MINUTES
    );
    return {
        maxPlayers: clampMaxPlayers(
            typeof body.maxPlayers === 'number' ? body.maxPlayers : DEFAULT_MAX_PLAYERS
        ),
        roundDurationMinutes,
        roundDurationMs: resolveRoundDurationMs(roundDurationMinutes),
        boardSize: resolveBoardSize(body.boardSize)
    };
}
