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
    import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { getPlayerColor } from '$lib/game/constants/playerConfigs';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

    interface Props {
        gameId: string;
        initialGame: PendingGameData | null;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    const buildSlotInfo = createPendingSlotInfoBuilder({
        maxPlayers: SNAKE_CONSTANTS.MAX_PLAYERS,
        getPlayerColor
    });

    function settingsSummary(game: PendingGameData | null): string {
        const s = game?.pendingConfiguration?.settings;
        if (!s) return 'Default arena';
        const wrap = s.wrapBoard ? 'wrap' : 'walls';
        const food = s.foodKind === 'rat' ? 'rats' : 'apples';
        const speedLabel = typeof s.speed === 'number' ? `${s.speed.toFixed(1)}×` : String(s.speed);
        return `${s.boardPreset} · ${speedLabel} · ${s.totalRounds} rounds · ${food} · ${wrap}`;
    }

    const adapter: WaitingRoomAdapter<PendingGameData> = {
        maxPlayers: SNAKE_CONSTANTS.MAX_PLAYERS,
        waitingPollMs: SNAKE_CONSTANTS.WAITING_ROOM_POLL_INTERVAL_MS,
        wsConfig: WEBSOCKET_CONFIG,
        storage: {
            loadGameCreator,
            saveGameCreator,
            clearGameCreator,
            loadPlayerName,
            savePlayerName
        },
        game: {
            getGame: gameIdArg =>
                GameApiClient.getGame(gameIdArg) as Promise<{ status: string } & PendingGameData>,
            joinGame: (gameIdArg, name) =>
                GameApiClient.joinGame(gameIdArg, name) as ReturnType<
                    WaitingRoomAdapter<PendingGameData>['game']['joinGame']
                >,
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
            prefix: 'Settings',
            text: settingsSummary(game)
        }),
        copy: {
            loadingText: 'Loading arena...',
            joinTitle: 'Join this game',
            namePlaceholder: 'Player name...',
            startLabel: 'Start Game',
            startAnywayLabel: 'Start Anyway',
            startAnywayHint: 'Empty slots will be filled with medium AI',
            leaveLabel: 'Leave'
        }
    };
</script>

<WaitingRoomShell {gameId} {adapter} {initialGame} {onGameStarted} {onGameLeft} />
