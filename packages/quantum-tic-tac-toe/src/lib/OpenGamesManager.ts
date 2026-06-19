import { writable } from 'svelte/store';
import { applyLobbyUpdateToStore, type BaseSlotInfo, type LobbyGameRow } from 'shared-ui';
import { GameApiClient } from '$lib/GameApiClient';
import type { Player } from '$lib/game/types';
import { createClientStorage, type LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';
import {
    createQuantumTttLobbyMergeOptions,
    mergeFetchedOpenGamesWithExisting,
    toOpenGameDisplay
} from '$lib/lobbyState';

const lobbyMergeOptions = createQuantumTttLobbyMergeOptions();

const POLL_INTERVAL_MS = 10_000;

export interface OpenGameDisplay {
    gameId: string;
    status: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players?: Player[];
    hostSlotIndex?: 0 | 1;
}

const storage = createClientStorage({ prefix: 'qttt_' });

export class OpenGamesManager {
    games = writable<OpenGameDisplay[]>([]);
    loading = writable(true);
    error = writable<string | null>(null);
    wsConnected = writable(false);

    private destroyed = false;
    private pollInterval: ReturnType<typeof setInterval> | null = null;

    async loadOpenGames(): Promise<void> {
        if (this.destroyed) return;
        this.loading.set(true);
        this.error.set(null);
        try {
            const list = await GameApiClient.getOpenGames();
            if (this.destroyed) return;
            const display = list.map(toOpenGameDisplay);
            let current: OpenGameDisplay[] = [];
            const unsub = this.games.subscribe((v) => {
                current = v;
            });
            unsub();
            this.games.set(mergeFetchedOpenGamesWithExisting(current, display));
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
            setLoading: (loading) => this.loading.set(loading),
            onFallbackLoad: () => void this.loadOpenGames()
        });
    }

    startAutoRefresh(): void {
        if (this.pollInterval) clearInterval(this.pollInterval);
        this.pollInterval = setInterval(() => {
            if (!this.destroyed) void this.loadOpenGames();
        }, POLL_INTERVAL_MS);
    }

    getSlotInfo(game: LobbyGameRow, slotIndex: number): BaseSlotInfo & { canJoin: boolean } {
        const row = game as OpenGameDisplay;
        const player = row.players?.find(p => p.slotIndex === slotIndex);
        const host = row.hostSlotIndex ?? 0;
        if (!player?.name) {
            return {
                type: 'open',
                name: 'Join',
                canJoin: true,
                color: '#10b981'
            };
        }
        if (player.isAI) {
            return {
                type: 'ai',
                name: player.name,
                canJoin: false,
                color: '#8b5cf6'
            };
        }
        if (slotIndex === host) {
            return {
                type: 'creator',
                name: player.name,
                canJoin: false,
                color: player.color ?? '#3b82f6'
            };
        }
        return {
            type: 'taken',
            name: player.name,
            canJoin: false,
            color: player.color ?? '#94a3b8'
        };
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
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
            this.pollInterval = null;
        }
    }
}
