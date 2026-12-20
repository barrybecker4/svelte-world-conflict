<script lang="ts">
    import { isArenaHost } from 'multiplayer-framework/shared';
    import { WaitingRoomShell, createPendingSlotInfoBuilder, type WaitingRoomAdapter } from 'shared-ui';
    import type { PendingGameData } from '#lib/game/entities/gameTypes.js';
    import { GameApiClient } from '#lib/client/net/GameApiClient.js';
    import {
        loadGameCreator,
        clearGameCreator,
        loadPlayerName,
        saveGameCreator,
        savePlayerName
    } from '#lib/client/stores/clientStorage.js';
    import { DEFAULT_AI_DIFFICULTY, WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';
    import { ARENAS, DEFAULT_ARENA_ID } from '#lib/game/maps/arenaDefs.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { playWindows } from '#lib/config/playWindows.js';
    import { waitingRoomSlotLabel } from '#lib/game/ui/waitingRoomSlotLabel.js';

    interface Props {
        gameId: string;
        initialGame: PendingGameData | null;
        onGameStarted?: (detail: { gameId: string; autoStarted: boolean }) => void;
        onGameLeft?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    const cfg = WARFRONT_CONSTANTS.CONFIG;

    const buildSlotInfo = createPendingSlotInfoBuilder({
        maxPlayers: WARFRONT_CONSTANTS.MAX_PLAYERS,
        getPlayerColor
    });

    const adapter: WaitingRoomAdapter<PendingGameData> = {
        maxPlayers: WARFRONT_CONSTANTS.MAX_PLAYERS,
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
        canStartGame: isArenaHost,
        slotLabel: waitingRoomSlotLabel,
        settingsLine: game => {
            const s = game?.pendingConfiguration?.settings;
            if (!s) {
                return { prefix: 'Arena', text: ARENAS[DEFAULT_ARENA_ID].name };
            }
            const arena = ARENAS[s.arenaId ?? DEFAULT_ARENA_ID];
            const fog = (s.fogOfWar ?? true) ? 'Fog on' : 'Fog off';
            const match = (s.matchMode ?? 'ffa') === 'teams' ? 'Teams' : 'FFA';
            const fade = s.scorchedEarthFade ?? cfg.SCORCHED_EARTH_FADE.default;
            const scorch =
                fade === 'never' ? 'Scorch never fades' : fade === '1m' ? 'Scorch fades 1m' : 'Scorch fades 5m';
            return {
                prefix: 'Arena',
                text: `${arena.name} · ${match} · ${fog} · ${s.gameSpeed ?? cfg.GAME_SPEED.default}x speed · ${s.unitCap ?? cfg.UNIT_CAP.default} unit cap · ${scorch}`
            };
        },
        copy: {
            loadingText: 'Loading arena...',
            joinTitle: 'Join this game',
            namePlaceholder: 'Commander name...',
            startLabel: 'Start game',
            startAnywayLabel: 'Start with AIs for empty seats',
            startAnywayHint: `Empty slots will be filled with ${DEFAULT_AI_DIFFICULTY} AI commanders`,
            leaveLabel: 'Leave game',
            autoStartHint: 'The battle starts automatically as soon as every open seat is filled.'
        }
    };
</script>

<WaitingRoomShell {gameId} {adapter} {initialGame} {onGameStarted} {onGameLeft} playWindowSchedule={playWindows} />
