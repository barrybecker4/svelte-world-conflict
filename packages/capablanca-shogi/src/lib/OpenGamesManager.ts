import { writable } from 'svelte/store';
import { applyLobbyUpdateToStore, type BaseSlotInfo, type LobbyGameRow } from 'shared-ui';
import { GameApiClient } from '$lib/GameApiClient';
import type { OpenGameInfo } from '$lib/game/types';
import {
    createClientStorage,
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    mergeFetchedWithExisting,
    type LobbyGameSummary,
    type LobbyMergeOptions,
    type LobbyUpdateMessage
} from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';

export interface OpenGameDisplay extends OpenGameInfo {
    creator: string;
}

const storage = createClientStorage({ prefix: 'csc_' });

function toOpenGameDisplay(g: OpenGameInfo): OpenGameDisplay {
    const players = g.players;
    const hostIdx = g.hostSlotIndex ?? 0;
    const hostPlayer = players?.find((p) => p.slotIndex === hostIdx);
    const creatorName =
        hostPlayer?.name && !hostPlayer.isAI
            ? hostPlayer.name
            : (players?.find((p) => p.name && !p.isAI)?.name ?? players?.find((p) => p.name)?.name ?? '—');
    return {
        gameId: g.gameId,
        status: g.status,
        creator: creatorName,
        playerCount: g.playerCount ?? players?.filter((p) => p.name).length ?? 0,
        maxPlayers: g.maxPlayers,
        createdAt: g.createdAt,
        players,
        hostSlotIndex: g.hostSlotIndex
    };
}

function summaryToOpenGameDisplay(summary: LobbyGameSummary): OpenGameDisplay {
    const players = (summary.players as OpenGameDisplay['players']) ?? [];
    const hostIdx = ((summary as LobbyGameSummary & { hostSlotIndex?: 0 | 1 }).hostSlotIndex ?? 0) as 0 | 1;
    const hostPlayer = players?.find((p) => p.slotIndex === hostIdx);
    const creatorName =
        hostPlayer?.name && !hostPlayer.isAI
            ? hostPlayer.name
            : (players?.find((p) => p.name && !p.isAI)?.name ?? players?.find((p) => p.name)?.name ?? '—');
    return {
        gameId: summary.gameId,
        status: summary.status,
        creator: creatorName,
        playerCount: summary.playerCount,
        maxPlayers: summary.maxPlayers,
        createdAt: summary.createdAt,
        players,
        hostSlotIndex: hostIdx
    };
}

function createMergeOptions(): LobbyMergeOptions<OpenGameDisplay> {
    return {
        isStillInLobby: defaultIsPendingLobby,
        sortGames: (games) => [...games].sort((a, b) => b.createdAt - a.createdAt),
        summaryToGame: summaryToOpenGameDisplay,
        shouldKeepFetchedExtra: (game) => game.playerCount < game.maxPlayers,
        preserveOnUpdate: (prev, updated) => {
            const merged = defaultPreserveLobbySummaryFields(
                prev as OpenGameDisplay & LobbyGameSummary,
                updated as OpenGameDisplay & LobbyGameSummary
            ) as OpenGameDisplay;
            return {
                ...merged,
                hostSlotIndex: updated.hostSlotIndex ?? prev.hostSlotIndex,
                creator: updated.creator || prev.creator
            };
        }
    };
}

const lobbyMergeOptions = createMergeOptions();

export class OpenGamesManager {
    games = writable<OpenGameDisplay[]>([]);
    loading = writable(true);
    error = writable<string | null>(null);
    wsConnected = writable(false);
    private destroyed = false;

    async loadOpenGames(): Promise<void> {
        if (this.destroyed) return;
        this.loading.set(true);
        this.error.set(null);
        try {
            const list = await GameApiClient.getOpenGames();
            if (this.destroyed) return;
            const fetched = list.map(toOpenGameDisplay);
            let current: OpenGameDisplay[] = [];
            const unsub = this.games.subscribe((v) => { current = v; });
            unsub();
            const merged = mergeFetchedWithExisting(current, fetched, {
                sortGames: (games) => [...games].sort((a, b) => b.createdAt - a.createdAt),
                shouldKeepFetchedExtra: (game) => game.playerCount < game.maxPlayers
            });
            this.games.set(merged);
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
        applyLobbyUpdateToStore(this.games, message, lobbyMergeOptions, {
            setLoading: (l) => this.loading.set(l),
            onFallbackLoad: () => void this.loadOpenGames()
        });
    }

    getSlotInfo(game: LobbyGameRow, slotIndex: number): BaseSlotInfo & { canJoin: boolean } {
        const row = game as OpenGameDisplay;
        const player = row.players?.find((p) => p.slotIndex === slotIndex);
        if (!player?.name) {
            return { type: 'open', name: 'Join', canJoin: true, color: '#10b981' };
        }
        if (player.isAI) {
            return { type: 'ai', name: player.name, canJoin: false, color: '#8b5cf6' };
        }
        if (slotIndex === (row.hostSlotIndex ?? 0)) {
            return { type: 'creator', name: player.name, canJoin: false, color: player.color ?? '#3b82f6' };
        }
        return { type: 'taken', name: player.name, canJoin: false, color: player.color ?? '#94a3b8' };
    }

    async joinGameInSlot(gameId: string, _slotIndex: number): Promise<void> {
        const playerName = storage.loadPlayerName()?.trim();
        if (!playerName) {
            this.error.set('Enter your name first');
            return;
        }
        this.error.set(null);
        try {
            const result = await GameApiClient.joinGame(gameId, playerName);
            storage.saveGameCreator(gameId, {
                playerId: String(result.player.slotIndex),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            await goto(`/game/${gameId}`);
        } catch (e) {
            this.error.set(e instanceof Error ? e.message : 'Failed to join');
        }
    }

    destroy(): void {
        this.destroyed = true;
    }
}
