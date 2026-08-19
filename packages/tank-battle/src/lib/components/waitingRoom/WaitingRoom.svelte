<script lang="ts">
    import { WaitingRoomShell, createPendingSlotInfoBuilder, type WaitingRoomAdapter } from 'shared-ui';
    import type { PendingGameData } from '$lib/game/entities/gameTypes';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import {
        loadGameCreator,
        clearGameCreator,
        loadPlayerName,
        saveGameCreator,
        savePlayerName
    } from '$lib/client/stores/clientStorage';
    import { MAP_DEFINITIONS } from '$lib/game/maps';
    import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { getPlayerColor } from '$lib/game/constants/playerConfigs';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import { playWindows } from '$lib/config/playWindows';

    interface Props {
        gameId: string;
        initialGame: PendingGameData | null;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    const buildSlotInfo = createPendingSlotInfoBuilder({
        maxPlayers: TANK_BATTLE_CONSTANTS.MAX_PLAYERS,
        getPlayerColor
    });

    const adapter: WaitingRoomAdapter<PendingGameData> = {
        maxPlayers: TANK_BATTLE_CONSTANTS.MAX_PLAYERS,
        waitingPollMs: TANK_BATTLE_CONSTANTS.WAITING_ROOM_POLL_INTERVAL_MS,
        wsConfig: WEBSOCKET_CONFIG,
        storage: {
            loadGameCreator,
            saveGameCreator,
            clearGameCreator,
            loadPlayerName,
            savePlayerName
        },
        game: {
            getGame: gameIdArg => GameApiClient.getGame(gameIdArg) as Promise<{ status: string } & PendingGameData>,
            joinGame: (gameIdArg, name) =>
                GameApiClient.joinGame(gameIdArg, name) as ReturnType<WaitingRoomAdapter<PendingGameData>['game']['joinGame']>,
            startGame: async gameIdArg => {
                const creator = loadGameCreator(gameIdArg);
                if (creator == null || typeof creator.playerSlotIndex !== 'number') {
                    throw new Error('You must be in the game to start it');
                }
                await GameApiClient.startGame(gameIdArg, creator.playerSlotIndex);
            },
            leaveGame: async (gameIdArg, slotIndex) => {
                await GameApiClient.leaveGame(gameIdArg, slotIndex);
            }
        },
        buildSlotInfo,
        settingsLine: game => ({
            prefix: 'Map',
            text:
                MAP_DEFINITIONS.find(m => m.id === game?.pendingConfiguration?.settings?.mapId)?.name ?? 'Arena'
        }),
        copy: {
            loadingText: 'Loading arena...',
            joinTitle: 'Join this game',
            namePlaceholder: 'Commander name...',
            startLabel: 'Start Battle',
            startAnywayLabel: 'Start Anyway',
            startAnywayHint: 'Empty slots will be filled with medium AI',
            leaveLabel: 'Leave'
        }
    };
</script>

<WaitingRoomShell {gameId} {adapter} {initialGame} {onGameStarted} {onGameLeft} playWindowSchedule={playWindows} />
