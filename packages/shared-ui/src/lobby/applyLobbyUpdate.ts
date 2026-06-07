import type { LobbyMergeOptions, LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { reduceLobbyGames } from 'multiplayer-framework/shared';
import type { Writable } from 'svelte/store';
import { get } from 'svelte/store';

export type ApplyLobbyUpdateContext<T extends { gameId: string; status: string }> = {
    getGames: () => T[];
    setGames: (games: T[]) => void;
    setLoading?: (loading: boolean) => void;
    onFallbackLoad?: () => void;
};

export function applyLobbyUpdate<T extends { gameId: string; status: string }>(
    ctx: ApplyLobbyUpdateContext<T>,
    message: LobbyUpdateMessage | undefined,
    mergeOptions: LobbyMergeOptions<T>
): void {
    const result = reduceLobbyGames(ctx.getGames(), message, mergeOptions);
    if (result.type === 'games') {
        ctx.setLoading?.(false);
        ctx.setGames(result.games);
        return;
    }
    ctx.onFallbackLoad?.();
}

export function applyLobbyUpdateToStore<T extends { gameId: string; status: string }>(
    gamesStore: Writable<T[]>,
    message: LobbyUpdateMessage | undefined,
    mergeOptions: LobbyMergeOptions<T>,
    options?: { setLoading?: (loading: boolean) => void; onFallbackLoad?: () => void }
): void {
    applyLobbyUpdate(
        {
            getGames: () => get(gamesStore),
            setGames: (games) => gamesStore.set(games),
            setLoading: options?.setLoading,
            onFallbackLoad: options?.onFallbackLoad
        },
        message,
        mergeOptions
    );
}
