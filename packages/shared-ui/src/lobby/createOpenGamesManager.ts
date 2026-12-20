import { writable, type Readable, type Writable } from 'svelte/store';
import type { LobbyMergeOptions, LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { applyLobbyUpdateToStore } from './applyLobbyUpdate';
import type { LobbyGameRow, LobbyGamesManagerLike } from './types';
import { getSlotInfoFromGame, type BaseSlotInfo } from '../utils/slotUtils';

function getStoreValue<T>(store: Readable<T>): T {
    let value: T;
    const unsub = store.subscribe(v => {
        value = v;
    });
    unsub();
    return value!;
}

type OpenGameDisplayRow = LobbyGameRow & { status: string };

export interface OpenGamesManagerDeps<TDisplay extends OpenGameDisplayRow, TFetched = TDisplay> {
    /** Fetch the raw list of open games from the server. */
    fetchGames(): Promise<TFetched[]>;
    /** Map a raw fetched game into the display shape stored in `games`. */
    toDisplay(raw: TFetched): TDisplay;
    /** Merge a freshly fetched list with what's already in the store (preserves optimistic/local state). */
    mergeFetchedWithExisting(current: TDisplay[], fetched: TDisplay[]): TDisplay[];
    /** Options controlling how `LobbyUpdateMessage`s are folded into the games store. */
    mergeOptions: LobbyMergeOptions<TDisplay>;
    /** Per-game slot rendering (open/creator/taken/ai/etc). */
    getSlotInfo(game: LobbyGameRow, slotIndex: number): BaseSlotInfo & { canJoin: boolean };
    /** Per-slot join for games where slot order matters. */
    joinGameInSlot?(
        gameId: string,
        slotIndex: number,
        ctx: { setError: (message: string | null) => void }
    ): void | Promise<void>;
    /** Single-button join for order-independent games. */
    joinGame?(gameId: string, ctx: { setError: (message: string | null) => void }): void | Promise<void>;
}

/**
 * Generic lobby "open games" manager: stores + fetch/merge/WebSocket-update lifecycle shared by
 * every game's lobby. Games inject their own fetch/display-mapping/slot/join logic via `deps`.
 */
export class OpenGamesManager<
    TDisplay extends OpenGameDisplayRow,
    TFetched = TDisplay
> implements LobbyGamesManagerLike {
    games: Writable<TDisplay[]> = writable([]);
    loading: Writable<boolean> = writable(true);
    error: Writable<string | null> = writable(null);
    wsConnected: Writable<boolean> = writable(false);
    /** Set while a join request is in flight (gameId), so lobby UI can show a spinner. */
    joiningGameId: Writable<string | null> = writable(null);

    private destroyed = false;

    constructor(private readonly deps: OpenGamesManagerDeps<TDisplay, TFetched>) {}

    async loadOpenGames(): Promise<void> {
        if (this.destroyed) return;
        this.loading.set(true);
        this.error.set(null);
        try {
            const list = await this.deps.fetchGames();
            if (this.destroyed) return;
            const display = list.map(raw => this.deps.toDisplay(raw));
            let current: TDisplay[] = [];
            const unsub = this.games.subscribe(v => {
                current = v;
            });
            unsub();
            this.games.set(this.deps.mergeFetchedWithExisting(current, display));
        } catch (e) {
            if (!this.destroyed) {
                this.error.set(e instanceof Error ? e.message : 'Failed to load games');
            }
        } finally {
            if (!this.destroyed) this.loading.set(false);
        }
    }

    handleLobbyUpdate(message?: LobbyUpdateMessage): void {
        if (this.destroyed) return;
        applyLobbyUpdateToStore(this.games, message, this.deps.mergeOptions, {
            setLoading: loading => this.loading.set(loading),
            onFallbackLoad: () => void this.loadOpenGames()
        });
    }

    getSlotInfo(game: LobbyGameRow, slotIndex: number): BaseSlotInfo & { canJoin: boolean } {
        return this.deps.getSlotInfo(game, slotIndex);
    }

    async joinGameInSlot(gameId: string, slotIndex: number): Promise<void> {
        if (!this.deps.joinGameInSlot) {
            throw new Error('joinGameInSlot is not configured for this lobby');
        }
        if (getStoreValue(this.joiningGameId)) return;
        this.joiningGameId.set(gameId);
        try {
            await this.deps.joinGameInSlot(gameId, slotIndex, {
                setError: message => this.error.set(message)
            });
        } finally {
            if (!this.destroyed) this.joiningGameId.set(null);
        }
    }

    async joinGame(gameId: string): Promise<void> {
        if (!this.deps.joinGame) {
            throw new Error('joinGame is not configured for this lobby');
        }
        if (getStoreValue(this.joiningGameId)) return;
        this.joiningGameId.set(gameId);
        try {
            await this.deps.joinGame(gameId, {
                setError: message => this.error.set(message)
            });
        } finally {
            if (!this.destroyed) this.joiningGameId.set(null);
        }
    }

    destroy(): void {
        this.destroyed = true;
    }
}

/**
 * Shared slot-info logic for simple 1v1/host-first lobbies: slot 0 is the creator, other taken
 * slots show the player's name, everything else is open.
 */
export function simpleHostSlotInfo(
    game: LobbyGameRow,
    slotIndex: number,
    maxPlayers: number
): BaseSlotInfo & { canJoin: boolean } {
    const base = getSlotInfoFromGame({ players: game.players, pendingConfiguration: undefined }, slotIndex, {
        maxPlayers
    });
    const player = game.players?.find(p => p.slotIndex === slotIndex);
    if (slotIndex === 0 && player?.name) {
        return { ...base, type: 'creator', name: player.name, canJoin: false, isHost: true };
    }
    if (player?.name) {
        return { ...base, type: 'taken', name: player.name, canJoin: false };
    }
    return { ...base, type: 'open', name: '', canJoin: true };
}

interface HostSlotAwareGame {
    hostSlotIndex?: number;
    players?: Array<{ slotIndex: number; name: string; isAI?: boolean; color?: string }>;
}

/**
 * Shared slot-info logic for lobbies with an explicit `hostSlotIndex` (which may differ from
 * slot 0, e.g. after a rematch swaps host) plus AI seats and per-player colors.
 */
export function hostSlotAwareSlotInfo(game: HostSlotAwareGame, slotIndex: number): BaseSlotInfo & { canJoin: boolean } {
    const player = game.players?.find(p => p.slotIndex === slotIndex);
    if (!player?.name) {
        return { type: 'open', name: '', canJoin: true, color: '#10b981' };
    }
    if (player.isAI) {
        return { type: 'ai', name: player.name, canJoin: false, color: '#8b5cf6' };
    }
    if (slotIndex === (game.hostSlotIndex ?? 0)) {
        return { type: 'creator', name: player.name, canJoin: false, color: player.color ?? '#3b82f6', isHost: true };
    }
    return { type: 'taken', name: player.name, canJoin: false, color: player.color ?? '#94a3b8' };
}
