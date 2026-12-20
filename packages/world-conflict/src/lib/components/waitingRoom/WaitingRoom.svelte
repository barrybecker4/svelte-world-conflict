<script lang="ts">
    import { WaitingRoomShell, createPendingSlotInfoBuilder, type WaitingRoomAdapter } from 'shared-ui';
    import type { PendingGameData } from '#lib/game/entities/gameTypes.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import {
        loadGameCreator,
        removeGameCreator,
        loadPlayerName,
        saveGameCreator,
        savePlayerName
    } from '#lib/client/stores/clientStorage.js';
    import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import GameSettingsDisplay from './GameSettingsDisplay.svelte';

    interface Props {
        gameId: string;
        initialGame?: PendingGameData | null;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    const adapter: WaitingRoomAdapter<PendingGameData> = {
        maxPlayers: GAME_CONSTANTS.MAX_PLAYERS,
        wsConfig: WEBSOCKET_CONFIG,
        joinMode: 'slots',
        storage: {
            loadGameCreator(id) {
                const info = loadGameCreator(id);
                if (!info) return null;
                return {
                    playerId: info.playerId,
                    playerSlotIndex: info.playerSlotIndex,
                    playerName: info.playerName,
                    isCreator: info.isCreator === true
                };
            },
            saveGameCreator(id, record) {
                saveGameCreator(id, {
                    playerId: record.playerId,
                    playerSlotIndex: record.playerSlotIndex,
                    playerName: record.playerName,
                    isCreator: record.isCreator
                });
            },
            clearGameCreator() {
                removeGameCreator(gameId);
            },
            loadPlayerName: () => loadPlayerName() || null,
            savePlayerName
        },
        game: {
            async getGame(id) {
                const data = await new GameApiClient(id).getGameState();
                return {
                    gameId: data.gameId ?? id,
                    status: data.status ?? 'PENDING',
                    players: data.players ?? [],
                    pendingConfiguration: data.pendingConfiguration,
                    roomCode: data.roomCode,
                    hostSlotIndex: data.hostSlotIndex,
                    rematchArrivedSlots: data.rematchArrivedSlots
                };
            },
            async joinGame(id, name, slotIndex) {
                const result = await new GameApiClient(id).joinGame(name, slotIndex);
                return { player: result.player };
            },
            async startGame(id) {
                await new GameApiClient(id).startGame();
            },
            async leaveGame(id, slotIndex) {
                const creator = loadGameCreator(id);
                await new GameApiClient(id).leaveGame(String(slotIndex), creator?.playerName);
            }
        },
        buildSlotInfo: createPendingSlotInfoBuilder({
            maxPlayers: GAME_CONSTANTS.MAX_PLAYERS,
            getPlayerColor
        }),
        settingsLine: game => ({
            prefix: 'Map',
            text: game?.pendingConfiguration?.settings?.mapSize ?? 'Standard'
        }),
        copy: {
            loadingText: 'Loading game...',
            joinTitle: 'Join this game',
            namePlaceholder: 'Player name...',
            startLabel: 'Start game',
            startAnywayLabel: 'Start with AIs for empty seats',
            startAnywayHint: 'Open seats become AI when you start',
            leaveLabel: 'Leave game',
            waitingForHostText: 'Waiting for the host to start',
            inviteShareTitle: 'Join my World Conflict game'
        }
    };
</script>

{#snippet details(game: PendingGameData | null)}
    {#if game}
        <GameSettingsDisplay {game} />
    {/if}
{/snippet}

<WaitingRoomShell {gameId} {adapter} {initialGame} {onGameStarted} {onGameLeft} {details} />
