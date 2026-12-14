<script lang="ts">
    import { canStartWebHockeyGame } from '#lib/game/rematch.js';
    import {
        WaitingRoomShell,
        buildRematchWaitingText,
        createPendingSlotInfoBuilder,
        type WaitingRoomAdapter
    } from 'shared-ui';
    import type { PendingGameData } from '#lib/game/entities/gameTypes.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import {
        loadGameCreator,
        clearGameCreator,
        loadPlayerName,
        saveGameCreator,
        savePlayerName
    } from '#lib/client/stores/clientStorage.js';
    import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { playWindows } from '#lib/config/playWindows.js';
    import { audioSystem } from '#lib/client/audio/index.js';

    interface Props {
        gameId: string;
        initialGame: PendingGameData | null;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    const buildSlotInfo = createPendingSlotInfoBuilder({
        maxPlayers: WEB_HOCKEY_CONSTANTS.MAX_PLAYERS,
        getPlayerColor
    });

    const adapter: WaitingRoomAdapter<PendingGameData> = {
        maxPlayers: WEB_HOCKEY_CONSTANTS.MAX_PLAYERS,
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
                GameApiClient.joinGame(gameIdArg, name) as ReturnType<
                    WaitingRoomAdapter<PendingGameData>['game']['joinGame']
                >,
            startGame: async gameIdArg => {
                // Unlock on Start Match click so arena drag is not the first gesture.
                audioSystem.unlockFromUserGesture();
                void audioSystem.enable();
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
        // Confirm the stored name instead of joining silently as whoever used this browser last.
        autoJoinWithStoredName: false,
        canStartGame: (game, currentPlayerId) =>
            canStartWebHockeyGame(game as Parameters<typeof canStartWebHockeyGame>[0], currentPlayerId),
        rematchWaitingText: game => buildRematchWaitingText(game),
        settingsLine: game => {
            const s = game?.pendingConfiguration?.settings;
            const n = s?.tableSize ?? game?.pendingConfiguration?.playerSlots?.length ?? 2;
            const scoreTo = s?.scoreTo ?? WEB_HOCKEY_CONSTANTS.DEFAULT_SCORE_TO;
            const frictionId = s?.puckFriction ?? WEB_HOCKEY_CONSTANTS.DEFAULT_FRICTION;
            const frictionLabel =
                WEB_HOCKEY_CONSTANTS.FRICTION_OPTIONS.find(o => o.id === frictionId)?.label ?? 'Normal';
            return {
                prefix: 'Table',
                text: `${n} players · first to ${scoreTo} · friction ${frictionLabel}`
            };
        },
        copy: {
            loadingText: 'Loading table...',
            joinTitle: 'Join this game',
            namePlaceholder: 'Player name...',
            startLabel: 'Start Match',
            startAnywayLabel: 'Start with AI for empty seats',
            startAnywayHint: 'Open seats become medium AI when you start',
            leaveLabel: 'Leave',
            waitingForHostText: 'Waiting for the host to start',
            inviteShareTitle: 'Join my Web Hockey game'
        }
    };
</script>

<WaitingRoomShell {gameId} {adapter} {initialGame} {onGameStarted} {onGameLeft} playWindowSchedule={playWindows} />
