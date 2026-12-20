import { playPath, OpenGamesManager as BaseOpenGamesManager, hostSlotAwareSlotInfo } from 'shared-ui';
import { GameApiClient } from '#lib/GameApiClient.js';
import type { OpenGameInfo } from '#lib/game/types.js';
import {
    createClientStorage,
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    mergeFetchedWithExisting,
    type LobbyGameSummary,
    type LobbyMergeOptions
} from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';

export interface OpenGameDisplay extends OpenGameInfo {
    creator: string;
}

const storage = createClientStorage({ prefix: 'csc_' });

function toOpenGameDisplay(g: OpenGameInfo): OpenGameDisplay {
    const players = g.players;
    const hostIdx = g.hostSlotIndex ?? 0;
    const hostPlayer = players?.find(p => p.slotIndex === hostIdx);
    const creatorName =
        hostPlayer?.name && !hostPlayer.isAI
            ? hostPlayer.name
            : (players?.find(p => p.name && !p.isAI)?.name ?? players?.find(p => p.name)?.name ?? '—');
    return {
        gameId: g.gameId,
        roomCode: g.roomCode,
        status: g.status,
        creator: creatorName,
        playerCount: g.playerCount ?? players?.filter(p => p.name).length ?? 0,
        maxPlayers: g.maxPlayers,
        createdAt: g.createdAt,
        players,
        hostSlotIndex: g.hostSlotIndex
    };
}

function summaryToOpenGameDisplay(summary: LobbyGameSummary): OpenGameDisplay {
    const players = (summary.players as OpenGameDisplay['players']) ?? [];
    const hostIdx = ((summary as LobbyGameSummary & { hostSlotIndex?: 0 | 1 }).hostSlotIndex ?? 0) as 0 | 1;
    const hostPlayer = players?.find(p => p.slotIndex === hostIdx);
    const creatorName =
        hostPlayer?.name && !hostPlayer.isAI
            ? hostPlayer.name
            : (players?.find(p => p.name && !p.isAI)?.name ?? players?.find(p => p.name)?.name ?? '—');
    return {
        gameId: summary.gameId,
        roomCode: summary.roomCode,
        status: summary.status,
        creator: creatorName,
        playerCount: summary.playerCount,
        maxPlayers: summary.maxPlayers,
        createdAt: summary.createdAt,
        players,
        hostSlotIndex: hostIdx
    };
}

const sortByCreatedAtDesc = (games: OpenGameDisplay[]) => [...games].sort((a, b) => b.createdAt - a.createdAt);
const shouldKeepFetchedExtra = (game: OpenGameDisplay) => game.playerCount < game.maxPlayers;

function createMergeOptions(): LobbyMergeOptions<OpenGameDisplay> {
    return {
        isStillInLobby: defaultIsPendingLobby,
        sortGames: sortByCreatedAtDesc,
        summaryToGame: summaryToOpenGameDisplay,
        shouldKeepFetchedExtra,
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

export class OpenGamesManager extends BaseOpenGamesManager<OpenGameDisplay, OpenGameInfo> {
    constructor() {
        super({
            fetchGames: () => GameApiClient.getOpenGames(),
            toDisplay: toOpenGameDisplay,
            mergeFetchedWithExisting: (current, fetched) =>
                mergeFetchedWithExisting(current, fetched, {
                    sortGames: sortByCreatedAtDesc,
                    shouldKeepFetchedExtra
                }),
            mergeOptions: createMergeOptions(),
            getSlotInfo: (game, slotIndex) => hostSlotAwareSlotInfo(game as OpenGameDisplay, slotIndex),
            async joinGameInSlot(gameId, _slotIndex, { setError }) {
                const playerName = storage.loadPlayerName()?.trim();
                if (!playerName) {
                    setError('Enter your name first');
                    return;
                }
                setError(null);
                try {
                    const result = await GameApiClient.joinGame(gameId, playerName);
                    storage.saveGameCreator(gameId, {
                        playerId: String(result.player.slotIndex),
                        playerSlotIndex: result.player.slotIndex,
                        playerName: result.player.name
                    });
                    await goto(playPath(gameId));
                } catch (e) {
                    setError(e instanceof Error ? e.message : 'Failed to join');
                }
            }
        });
    }
}
