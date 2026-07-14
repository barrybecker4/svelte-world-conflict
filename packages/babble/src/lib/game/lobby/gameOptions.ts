import {
    DEFAULT_HINTS_ENABLED,
    DEFAULT_MAX_PLAYERS,
    DEFAULT_PLAY_MODE,
    DEFAULT_TURN_SECONDS,
    MAX_PLAYERS,
    MAX_TURN_SECONDS,
    MIN_PLAYERS,
    MIN_TURN_SECONDS,
    type PlayMode
} from '../constants';

export interface CreateGameOptions {
    maxPlayers: number;
    playMode: PlayMode;
    hintsEnabled: boolean;
    turnSeconds: number | null;
}

function clampInt(n: unknown, min: number, max: number, fallback: number): number {
    const v = typeof n === 'number' ? n : Number(n);
    if (!Number.isFinite(v)) return fallback;
    return Math.min(max, Math.max(min, Math.round(v)));
}

export function resolveCreateGameOptions(body: Record<string, unknown> = {}): CreateGameOptions {
    const maxPlayers = clampInt(body.maxPlayers, MIN_PLAYERS, MAX_PLAYERS, DEFAULT_MAX_PLAYERS);

    let playMode: PlayMode =
        body.playMode === 'async' || body.playMode === 'turn'
            ? body.playMode
            : DEFAULT_PLAY_MODE;

    if (maxPlayers === 1) {
        playMode = 'async';
    }

    const hintsEnabled =
        typeof body.hintsEnabled === 'boolean' ? body.hintsEnabled : DEFAULT_HINTS_ENABLED;

    let turnSeconds: number | null = DEFAULT_TURN_SECONDS;
    if (body.turnSeconds === null || body.turnSeconds === 'unlimited' || body.turnSeconds === 0) {
        turnSeconds = null;
    } else if (body.turnSeconds != null) {
        turnSeconds = clampInt(body.turnSeconds, MIN_TURN_SECONDS, MAX_TURN_SECONDS, 180);
    }
    if (playMode === 'async') {
        turnSeconds = null;
    }

    return { maxPlayers, playMode, hintsEnabled, turnSeconds };
}
