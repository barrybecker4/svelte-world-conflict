<script lang="ts">
    import {
        WaitingRoomShell,
        buildRematchWaitingText,
        createPendingSlotInfoBuilder,
        type WaitingRoomAdapter
    } from 'shared-ui';
    import type { PendingGameData } from '#lib/game/entities/gameTypes.js';
    import { GameApiClient } from '#lib/client/api/GameApiClient.js';
    import {
        loadGameCreator,
        clearGameCreator,
        loadPlayerName,
        saveGameCreator,
        savePlayerName
    } from '#lib/client/stores/clientStorage.js';
    import { canStartSnakeGame } from '#lib/game/rematch.js';
    import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { playWindows } from '#lib/config/playWindows.js';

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
        wsConfig: WEBSOCKET_CONFIG,
        // Prefill name only — do not auto-join with the shared browser name, or a second
        // tab reuses the first tab's guest and can knock that seat offline (#482).
        autoJoinWithStoredName: false,
        storage: {
            loadGameCreator,
            saveGameCreator,
            clearGameCreator,
            loadPlayerName,
            savePlayerName
        },
        game: {
            getGame: gameIdArg => GameApiClient.getGame(gameIdArg) as Promise<{ status: string } & PendingGameData>,
            joinGame: (gameIdArg, name) => GameApiClient.joinGame(gameIdArg, name),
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
        canStartGame: (game, currentPlayerId) =>
            canStartSnakeGame(game as Parameters<typeof canStartSnakeGame>[0], currentPlayerId),
        rematchWaitingText: game => buildRematchWaitingText(game),
        settingsLine: game => ({
            prefix: 'Settings',
            text: settingsSummary(game)
        }),
        copy: {
            loadingText: 'Loading arena...',
            joinTitle: 'Join this game',
            namePlaceholder: 'Player name...',
            startLabel: 'Start Game',
            startAnywayLabel: 'Start with AI for empty seats',
            startAnywayHint: 'Open seats become medium AI when you start',
            leaveLabel: 'Leave',
            waitingForHostText: 'Waiting for the host to start',
            inviteShareTitle: 'Join my Snake game'
        }
    };
</script>

<WaitingRoomShell {gameId} {adapter} {initialGame} {onGameStarted} {onGameLeft} playWindowSchedule={playWindows} />
