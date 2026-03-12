import { writable } from 'svelte/store';
import { getSlotInfoFromGame, type BaseSlotInfo } from 'shared-ui';
import { GameApiClient } from '$lib/GameApiClient';
import { createClientStorage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';

export interface OpenGameDisplay {
    gameId: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players?: Array<{ slotIndex: number; name: string }>;
}

const storage = createClientStorage({ prefix: 'ttt_' });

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
            const display: OpenGameDisplay[] = list.map(g => ({
                gameId: g.gameId,
                creator: g.players?.[0]?.name ?? '—',
                playerCount: g.playerCount ?? g.players?.filter(p => p.name).length ?? 0,
                maxPlayers: g.maxPlayers ?? 2,
                createdAt: g.createdAt,
                players: g.players
            }));
            this.games.set(display);
        } catch (e) {
            if (!this.destroyed) {
                this.error.set(e instanceof Error ? e.message : 'Failed to load games');
            }
        } finally {
            if (!this.destroyed) this.loading.set(false);
        }
    }

    getSlotInfo(game: OpenGameDisplay, slotIndex: number): BaseSlotInfo & { canJoin: boolean } {
        const base = getSlotInfoFromGame(
            { players: game.players, pendingConfiguration: undefined },
            slotIndex,
            { maxPlayers: 2 }
        );
        const player = game.players?.find(p => p.slotIndex === slotIndex);
        if (slotIndex === 0 && player?.name) {
            return { ...base, type: 'creator', name: player.name, canJoin: false };
        }
        if (player?.name) {
            return { ...base, type: 'taken', name: player.name, canJoin: false };
        }
        return { ...base, type: 'open', name: 'Join', canJoin: true };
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
