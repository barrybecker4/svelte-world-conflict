<script lang="ts">
    import { isArenaHost } from 'multiplayer-framework/shared';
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
    import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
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

    const cfg = SPACE_WAR_CONSTANTS.CONFIG;

    const buildSlotInfo = createPendingSlotInfoBuilder({
        maxPlayers: SPACE_WAR_CONSTANTS.MAX_PLAYERS,
        getPlayerColor
    });

    const adapter: WaitingRoomAdapter<PendingGameData> = {
        maxPlayers: SPACE_WAR_CONSTANTS.MAX_PLAYERS,
        wsConfig: WEBSOCKET_CONFIG,
        joinMode: 'single',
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
        canStartGame: isArenaHost,
        settingsLine: game => {
            const s = game?.pendingConfiguration?.settings;
            if (!s) {
                return { prefix: 'World', text: 'Default world' };
            }
            return {
                prefix: 'World',
                text: `${s.planetCount ?? cfg.PLANET_COUNT.default} planets · ${s.worldWidth ?? cfg.WORLD_WIDTH.default}×${s.worldHeight ?? cfg.WORLD_HEIGHT.default} · ${s.matchMinutes ?? cfg.MATCH_MINUTES.default} min`
            };
        },
        copy: {
            loadingText: 'Loading arena...',
            joinTitle: 'Join this game',
            namePlaceholder: 'Pilot name...',
            startLabel: 'Start game',
            startAnywayLabel: 'Start with AIs for empty seats',
            startAnywayHint: 'Empty slots will be filled with medium AI',
            leaveLabel: 'Leave game'
        }
    };
</script>

<WaitingRoomShell {gameId} {adapter} {initialGame} {onGameStarted} {onGameLeft} playWindowSchedule={playWindows} />
