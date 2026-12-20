<script lang="ts">
    import { WaitingRoomShell, createPendingSlotInfoBuilder, type WaitingRoomAdapter } from 'shared-ui';
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { MAX_PLAYERS, PLAYER_COLORS } from '#lib/game/constants.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import type { GameRecord } from '#lib/game/types.js';
    import {
        matchwiseSettingsSummary,
        toWaitingRoomPending,
        type MatchwiseWaitingGame
    } from '#lib/waitingRoom/pendingView.js';

    interface Props {
        gameId: string;
        initialGame: GameRecord;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
        playWindowSchedule?: PlayWindowSchedule;
    }

    let { gameId, initialGame, onGameStarted, onGameLeft, playWindowSchedule }: Props = $props();

    const storage = createClientStorage({ prefix: 'matchwise_' });

    // Host seat is fixed for the lifetime of a lobby.
    // svelte-ignore state_referenced_locally
    let hostSlotIndex = initialGame.hostSlotIndex;

    type SeatRecord = { playerId: string; playerSlotIndex: number; playerName: string };

    function loadSeat(id: string): SeatRecord | null {
        const info = storage.loadGameCreator(id) as SeatRecord | null;
        if (!info || typeof info.playerSlotIndex !== 'number') return null;
        return info;
    }

    const adapter: WaitingRoomAdapter<MatchwiseWaitingGame> = {
        maxPlayers: MAX_PLAYERS,
        wsConfig: WEBSOCKET_CONFIG,
        joinMode: 'single',
        storage: {
            loadGameCreator(id) {
                const seat = loadSeat(id);
                if (!seat) return null;
                return { ...seat, isCreator: seat.playerSlotIndex === hostSlotIndex };
            },
            saveGameCreator(id, record) {
                storage.saveGameCreator(id, {
                    playerId: record.playerId,
                    playerSlotIndex: record.playerSlotIndex,
                    playerName: record.playerName
                });
            },
            clearGameCreator() {
                storage.removeGameCreator(gameId);
            },
            loadPlayerName: () => storage.loadPlayerName(),
            savePlayerName: name => storage.savePlayerName(name)
        },
        game: {
            async getGame(id) {
                const seat = loadSeat(id);
                const record = await new GameApiClient(id).getGameState(seat?.playerSlotIndex ?? 0);
                hostSlotIndex = record.hostSlotIndex;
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
                const seat = loadSeat(id);
                if (!seat) throw new Error('You must be in the game to start it');
                await new GameApiClient(id).start(seat.playerSlotIndex);
            },
            async leaveGame(id, slotIndex) {
                await new GameApiClient(id).leave(slotIndex);
            }
        },
        buildSlotInfo: createPendingSlotInfoBuilder({
            maxPlayers: MAX_PLAYERS,
            getPlayerColor: slotIndex => PLAYER_COLORS[slotIndex % PLAYER_COLORS.length]!
        }),
        settingsLine: game => ({ prefix: 'Rules', text: matchwiseSettingsSummary(game) }),
        hostCanStartWithOpenSlots: false,
        startWithCurrentPlayers: true,
        copy: {
            loadingText: 'Loading Matchwise…',
            joinTitle: 'Join this game',
            namePlaceholder: 'Player name...',
            startLabel: 'Start game',
            startAnywayLabel: 'Start now with current players',
            startAnywayHint: 'Play with the players already here',
            leaveLabel: 'Leave game'
        }
    };
</script>

<WaitingRoomShell
    {gameId}
    {adapter}
    initialGame={toWaitingRoomPending(initialGame)}
    {onGameStarted}
    {onGameLeft}
    {playWindowSchedule}
/>
