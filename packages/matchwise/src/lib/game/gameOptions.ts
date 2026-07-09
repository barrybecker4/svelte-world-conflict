import { DEFAULT_MAX_PLAYERS, DEFAULT_SHOW_TRIADS, MAX_PLAYERS, MIN_PLAYERS } from './constants';
import type { MatchwiseSettings } from './types';

export function clampMaxPlayers(value: unknown): number {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return MIN_PLAYERS;
    return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(n)));
}

function resolveBoolean(value: unknown, defaultValue: boolean): boolean {
    if (typeof value === 'boolean') return value;
    return defaultValue;
}

export interface ResolvedCreateGameOptions {
    maxPlayers: number;
    settings: MatchwiseSettings;
}

export function resolveCreateGameOptions(body: { maxPlayers?: number; showTriads?: boolean }): ResolvedCreateGameOptions {
    return {
        maxPlayers: clampMaxPlayers(body.maxPlayers ?? DEFAULT_MAX_PLAYERS),
        settings: {
            showTriads: resolveBoolean(body.showTriads, DEFAULT_SHOW_TRIADS)
        }
    };
}
