<script lang="ts">
    import {
        WAITING_ROOM_POLL_MS,
        WaitingRoomShell,
        createPendingSlotInfoBuilder,
        type WaitingRoomAdapter
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/client/GameApiClient.js';
    import { MAX_PLAYERS, PLAYER_COLORS } from '#lib/game/constants.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import type { GameRecord } from '#lib/game/types.js';
    import {
        codeCrackerSlotLabel,
        toWaitingRoomPending,
        type CodeCrackerWaitingGame,
        type SeatRecord
    } from '#lib/waitingRoom/pendingView.js';

    interface Props {
        gameId: string;
        initialGame?: GameRecord | null;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    const storage = createClientStorage({ prefix: 'cc_' });

    const buildSlotInfo = createPendingSlotInfoBuilder({
        maxPlayers: MAX_PLAYERS,
        getPlayerColor: slotIndex => PLAYER_COLORS[slotIndex % PLAYER_COLORS.length]
    });

    function settingsSummary(game: CodeCrackerWaitingGame | null): string {
        const options = game?.pendingConfiguration.settings;
        if (!options) return 'Default rules';
        const scoring = options.scoringMode === 'easy' ? 'easy scoring' : 'traditional scoring';
        return `${options.positions} pegs · ${options.numColors} colors · ${scoring} · ${options.maxGuesses} guesses`;
    }

    function loadSeat(id: string): SeatRecord | null {
        const info = storage.loadGameCreator(id) as SeatRecord | null;
        if (!info || typeof info.playerSlotIndex !== 'number') return null;
        return info;
    }

    const adapter: WaitingRoomAdapter<CodeCrackerWaitingGame> = {
        maxPlayers: MAX_PLAYERS,
        waitingPollMs: WAITING_ROOM_POLL_MS,
        wsConfig: WEBSOCKET_CONFIG,
        storage: {
            loadGameCreator(id) {
                const info = loadSeat(id);
                if (!info) return null;
                return {
                    playerId: info.playerId,
                    playerSlotIndex: info.playerSlotIndex,
                    playerName: info.playerName,
                    isCreator: info.isCreator === true
                };
            },
            saveGameCreator(id, record) {
                const seat: SeatRecord = {
                    playerId: record.playerId,
                    playerSlotIndex: record.playerSlotIndex,
                    playerName: record.playerName,
                    ...(record.isCreator ? { isCreator: true } : {})
                };
                storage.saveGameCreator(id, seat);
            },
            clearGameCreator() {
                storage.removeGameCreator(gameId);
            },
            loadPlayerName: () => storage.loadPlayerName(),
            savePlayerName: name => storage.savePlayerName(name)
        },
        game: {
            async getGame(id) {
                const creator = loadSeat(id);
                const api = new GameApiClient(id);
                const record = await api.getGameState(creator?.playerSlotIndex ?? null);
                return toWaitingRoomPending(record);
            },
            async joinGame(id, name) {
                const result = await GameApiClient.joinGame(id, name);
                return {
                    success: result.success,
                    player: result.player,
                    gameStarted: result.game.status === 'ACTIVE'
                };
            },
            async startGame(id) {
                const creator = loadSeat(id);
                if (creator == null) {
                    throw new Error('You must be in the game to start it');
                }
                const api = new GameApiClient(id);
                await api.start(creator.playerSlotIndex, { startAnyway: true });
            },
            async leaveGame(id, slotIndex) {
                const api = new GameApiClient(id);
                await api.leave(slotIndex);
            }
        },
        buildSlotInfo,
        settingsLine: game => ({
            prefix: 'Rules',
            text: settingsSummary(game)
        }),
        slotLabel: codeCrackerSlotLabel,
        copy: {
            loadingText: 'Loading Code Cracker…',
            joinTitle: 'Join this game',
            namePlaceholder: 'Player name...',
            startLabel: 'Start Game',
            startAnywayLabel: 'Start Anyway',
            startAnywayHint: 'Open seats become Medium AI guessers. Seats you set to AI keep their difficulty.',
            startAnywayConfirm:
                'Start now? Every Open seat will be filled with a Medium AI guesser, and players who have not joined yet will not be able to.',
            leaveLabel: 'Leave'
        }
    };
</script>

<WaitingRoomShell
    {gameId}
    {adapter}
    initialGame={initialGame ? toWaitingRoomPending(initialGame) : null}
    {onGameStarted}
    {onGameLeft}
/>
