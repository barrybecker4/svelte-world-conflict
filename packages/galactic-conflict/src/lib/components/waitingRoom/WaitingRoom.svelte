<script lang="ts">
    import { WaitingRoomShell, createPendingSlotInfoBuilder, type WaitingRoomAdapter } from 'shared-ui';
    import type { PendingGameData } from '#lib/game/entities/gameTypes.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import {
        loadGameCreator,
        clearGameCreator,
        loadPlayerName,
        saveGameCreator,
        savePlayerName
    } from '#lib/client/stores/clientStorage.js';
    import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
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
        maxPlayers: GALACTIC_CONSTANTS.MAX_PLAYERS,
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
                clearGameCreator(gameId);
            },
            loadPlayerName,
            savePlayerName
        },
        game: {
            getGame: id => GameApiClient.getGame(id) as Promise<{ status: string } & PendingGameData>,
            async joinGame(id, name, slotIndex) {
                const result = await GameApiClient.joinGame(id, name, slotIndex);
                return { player: result.player };
            },
            async startGame(id) {
                await GameApiClient.startGame(id);
            },
            async leaveGame(id, slotIndex) {
                await GameApiClient.leaveGame(id, String(slotIndex));
            }
        },
        buildSlotInfo: createPendingSlotInfoBuilder({
            maxPlayers: GALACTIC_CONSTANTS.MAX_PLAYERS,
            getPlayerColor: slotIndex => getPlayerColor(slotIndex)
        }),
        settingsLine: game => ({
            prefix: 'Galaxy',
            text: `${game?.maxPlayers ?? GALACTIC_CONSTANTS.MAX_PLAYERS} seats`
        }),
        copy: {
            loadingText: 'Loading galaxy...',
            joinTitle: 'Join this game',
            namePlaceholder: 'Player name...',
            startLabel: 'Start game',
            startAnywayLabel: 'Start with AIs for empty seats',
            startAnywayHint: 'Open seats become AI when you start',
            leaveLabel: 'Leave game',
            waitingForHostText: 'Waiting for the host to start',
            inviteShareTitle: 'Join my Galactic Conflict game'
        }
    };
</script>

<WaitingRoomShell {gameId} {adapter} {initialGame} {onGameStarted} {onGameLeft} playWindowSchedule={playWindows} />
