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
    import { buildWaitingRoomJoinResult } from '#lib/composables/waiting-room/waitingRoomSeat.js';
    import { GALACTOPOLY_CONSTANTS as GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { playWindows } from '#lib/config/playWindows.js';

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
            loadPlayerName,
            savePlayerName
        },
        game: {
            async getGame(id) {
                const data = await new GameApiClient(id).getGameState();
                return data as { status: string } & PendingGameData;
            },
            async joinGame(id, name, slotIndex) {
                const client = new GameApiClient(id);
                const open =
                    slotIndex ??
                    (await client.getGameState()).pendingConfiguration?.playerSlots.find(
                        (slot: { type: string; slotIndex: number }) => slot.type === 'Open'
                    )?.slotIndex;
                if (typeof open !== 'number') throw new Error('No open seat');
                const result = await client.joinGame(name, open);
                return buildWaitingRoomJoinResult(
                    result.player.slotIndex,
                    result.player.name,
                    result.gameStarted
                );
            },
            async startGame(id) {
                await new GameApiClient(id).startGame({ startAnyway: true });
            },
            async leaveGame(id, slotIndex) {
                await new GameApiClient(id).leaveGame(String(slotIndex));
            }
        },
        buildSlotInfo: createPendingSlotInfoBuilder({
            maxPlayers: GAME_CONSTANTS.MAX_PLAYERS,
            getPlayerColor
        }),
        settingsLine: () => ({ prefix: 'Board', text: 'Galactopoly' }),
        copy: {
            loadingText: 'Loading game...',
            joinTitle: 'Join this game',
            namePlaceholder: 'Player name...',
            startLabel: 'Start game',
            startAnywayLabel: 'Start with AIs for empty seats',
            startAnywayHint: 'Open seats become AI when you start',
            leaveLabel: 'Leave game',
            waitingForHostText: 'Waiting for the host to start',
            inviteShareTitle: 'Join my Galactopoly game'
        }
    };
</script>

<WaitingRoomShell {gameId} {adapter} {initialGame} {onGameStarted} {onGameLeft} playWindowSchedule={playWindows} />
