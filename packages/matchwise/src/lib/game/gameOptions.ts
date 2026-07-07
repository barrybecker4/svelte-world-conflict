import { MAX_PLAYERS, MIN_PLAYERS } from './constants';

export function clampMaxPlayers(value: unknown): number {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return MIN_PLAYERS;
    return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(n)));
}

export function resolveCreateGameOptions(body: { maxPlayers?: number }) {
    return {
        maxPlayers: clampMaxPlayers(body.maxPlayers)
    };
}
