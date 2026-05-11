import { writable } from 'svelte/store';
import type { BaseSlotInfo } from 'shared-ui';
import { GameApiClient } from '$lib/GameApiClient';
import type { Player } from '$lib/game/types';
import { createClientStorage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';

export interface OpenGameDisplay {
    gameId: string;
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

    async loadOpenGames(): Promise<void> {
        if (this.destroyed) return;
        this.loading.set(true);
        this.error.set(null);
        try {
            const list = await GameApiClient.getOpenGames();
            if (this.destroyed) return;
            const display: OpenGameDisplay[] = list.map(g => {
                const players = g.players;
                const hostIdx = g.hostSlotIndex ?? 0;
                const hostPlayer = players?.find(p => p.slotIndex === hostIdx);
                const creatorName =
                    hostPlayer?.name && !hostPlayer.isAI
                        ? hostPlayer.name
                        : (players?.find(p => p.name && !p.isAI)?.name ?? players?.find(p => p.name)?.name ?? '—');
                return {
                    gameId: g.gameId,
                    creator: creatorName,
                    playerCount: g.playerCount ?? players?.filter(p => p.name).length ?? 0,
                    maxPlayers: g.maxPlayers ?? 2,
                    createdAt: g.createdAt,
                    players,
                    hostSlotIndex: g.hostSlotIndex
                };
            });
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
        const player = game.players?.find(p => p.slotIndex === slotIndex);
        const host = game.hostSlotIndex ?? 0;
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
    }
}
