import { writable } from 'svelte/store';
import { getSlotInfoFromGame, type BaseSlotInfo } from 'shared-ui';
import { GameApiClient } from '$lib/GameApiClient';
import { createClientStorage, type LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';
import type { PlayerSetup, GameDifficulty } from '@dnd/game-core/types';
import {
    getGameRemovedIdFromMessage,
    getGameUpdatedFromMessage,
    getOptimisticGameFromMessage,
    mergeFetchedOpenGamesWithExisting,
    mergeGameUpdateIntoGames,
    mergeOptimisticIntoGames,
    toOpenGameDisplay,
    type OpenGameDisplay
} from '$lib/lobbyState';

export type { OpenGameDisplay };

const storage = createClientStorage({ prefix: 'dnd_' });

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

    getSlotInfo(game: OpenGameDisplay, slotIndex: number): BaseSlotInfo & { canJoin: boolean } {
        const base = getSlotInfoFromGame({ players: game.players, pendingConfiguration: undefined }, slotIndex, {
            maxPlayers: game.maxPlayers
        });
        const player = game.players?.find((p) => p.slotIndex === slotIndex);
        if (slotIndex === 0 && player?.name) {
            return { ...base, type: 'creator', name: player.name, canJoin: false };
        }
        if (player?.name) {
            return { ...base, type: 'taken', name: player.name, canJoin: false };
        }
        return { ...base, type: 'open', name: 'Join', canJoin: true };
    }

    handleLobbyUpdate(message?: LobbyUpdateMessage): void {
        if (this.destroyed) return;
        const optimisticGame = getOptimisticGameFromMessage(message);
        if (optimisticGame) {
            this.loading.set(false);
            this.games.update((current) => mergeOptimisticIntoGames(current, optimisticGame));
            return;
        }
        const removedId = getGameRemovedIdFromMessage(message);
        if (removedId) {
            this.loading.set(false);
            this.games.update((current) => current.filter((g) => g.gameId !== removedId));
            return;
        }
        const updatedGame = getGameUpdatedFromMessage(message);
        if (updatedGame) {
            this.loading.set(false);
            this.games.update((current) => mergeGameUpdateIntoGames(current, updatedGame));
            return;
        }
        void this.loadOpenGames();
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
