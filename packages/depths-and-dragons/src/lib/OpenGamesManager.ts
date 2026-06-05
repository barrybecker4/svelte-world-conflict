import { writable } from 'svelte/store';
import { getSlotInfoFromGame, type BaseSlotInfo } from 'shared-ui';
import { GameApiClient } from '$lib/GameApiClient';
import { createClientStorage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';
import type { PlayerSetup, GameDifficulty } from '@dnd/game-core/types';
import { difficultyLabel } from '@dnd/game-core/game/difficulty';

export interface OpenGameDisplay {
    gameId: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    scenarioTitle?: string;
    difficulty?: GameDifficulty;
    players?: Array<{ slotIndex: number; name: string }>;
}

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
            const display = list
                .map((g) => ({
                    gameId: String(g.gameId),
                    creator: (g.players as { name?: string; slotIndex?: number }[])?.[0]?.name ?? '—',
                    playerCount: Number(g.playerCount ?? 0),
                    maxPlayers: Number(g.maxPlayers ?? 4),
                    createdAt: Number(g.createdAt ?? 0),
                    scenarioTitle: g.scenarioTitle as string | undefined,
                    difficulty: g.difficulty as GameDifficulty | undefined,
                    players: (g.players as { name?: string; slotIndex?: number }[])?.map((p, i) => ({
                        slotIndex: p.slotIndex ?? i,
                        name: p.name ?? ''
                    }))
                }))
                .sort((a, b) => b.createdAt - a.createdAt);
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
