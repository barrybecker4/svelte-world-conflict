import { writable } from 'svelte/store';
import { applyLobbyUpdateToStore, getLobbySlotInfo, type BaseSlotInfo, type LobbyGameRow } from 'shared-ui';
import { GameApiClient } from '$lib/GameApiClient';
import { createClientStorage, type LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';
import type { PlayerSetup } from '@dnd/game-core/types';
import {
    createDndLobbyMergeOptions,
    mergeFetchedOpenGamesWithExisting,
    toOpenGameDisplay,
    type OpenGameDisplay
} from '$lib/lobbyState';

export type { OpenGameDisplay };

const storage = createClientStorage({ prefix: 'dnd_' });
const lobbyMergeOptions = createDndLobbyMergeOptions();

export class OpenGamesManager {
    games = writable<OpenGameDisplay[]>([]);
    loading = writable(true);
    error = writable<string | null>(null);
    wsConnected = writable(false);

    /** When set, slot join opens character setup instead of joining immediately */
    onJoinRequested?: (gameId: string, slotIndex: number) => void;

    private destroyed = false;

    async loadOpenGames(): Promise<void> {
        if (this.destroyed) return;
        this.loading.set(true);
        this.error.set(null);
        try {
            const { games } = await GameApiClient.listOpenGames();
            const list = (games as Array<Record<string, unknown>>) ?? [];
            if (this.destroyed) return;
            const display = list.map((g) => toOpenGameDisplay(g));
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

    getSlotInfo(game: LobbyGameRow, slotIndex: number): BaseSlotInfo & { canJoin: boolean } {
        return getLobbySlotInfo(game as OpenGameDisplay, slotIndex);
    }

    handleLobbyUpdate(message?: LobbyUpdateMessage): void {
        if (this.destroyed) return;
        applyLobbyUpdateToStore(this.games, message, lobbyMergeOptions, {
            setLoading: (loading) => this.loading.set(loading),
            onFallbackLoad: () => void this.loadOpenGames()
        });
    }

    joinGameInSlot(gameId: string, slotIndex: number): void {
        if (this.onJoinRequested) {
            this.onJoinRequested(gameId, slotIndex);
            return;
        }
        void this.completeJoin(gameId, slotIndex, null);
    }

    async completeJoin(gameId: string, slotIndex: number, playerSetup: PlayerSetup | null): Promise<void> {
        const playerName = storage.loadPlayerName()?.trim();
        if (!playerName) {
            this.error.set('Enter your name first');
            return;
        }
        if (!playerSetup) {
            this.error.set('Character setup is required');
            return;
        }
        this.error.set(null);
        try {
            const claimId = crypto.randomUUID();
            const result = await GameApiClient.joinGame(gameId, playerName, playerSetup, slotIndex, claimId);
            storage.saveGameCreator(gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: playerSetup.characterName,
                claimId: result.claimId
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
