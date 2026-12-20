<script lang="ts">
    import { WaitingRoomShell, createNamedSeatWaitingAdapter, toNamedSeatPending } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { MAX_PLAYERS, PLAYER_COLORS } from '#lib/game/constants.js';
    import type { GameRecord } from '#lib/game/types.js';

    interface Props {
        gameId: string;
        initialGame?: GameRecord | null;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    const storage = createClientStorage({ prefix: 'fermi_' });

    const adapter = createNamedSeatWaitingAdapter<GameRecord>({
        gameId,
        maxPlayers: MAX_PLAYERS,
        wsConfig: WEBSOCKET_CONFIG,
        storage,
        getPlayerColor: slotIndex => PLAYER_COLORS[slotIndex % PLAYER_COLORS.length]!,
        getGame: (id, slot) => new GameApiClient(id).getGameState(slot),
        joinGame: async (id, name, slotIndex) => {
            const result = await GameApiClient.joinGame(id, name);
            return {
                success: result.success,
                player: result.player,
                gameStarted: result.game.status === 'ACTIVE'
            };
        },
        async startGame(id, slotIndex) {
            await new GameApiClient(id).start(slotIndex);
        },
        async leaveGame(id, slotIndex) {
            await new GameApiClient(id).leave(slotIndex);
        },
        joinMode: 'single',
        hostCanStartWithOpenSlots: false,

        settingsLine: game => ({
            prefix: 'Rounds',
            text: `${game?.fermi.totalRounds ?? '?'} rounds · ${game?.fermi.difficulty ?? 'mixed'}`
        }),
        copy: {
            loadingText: 'Loading Fermi Showdown…',
            joinTitle: 'Join this game',
            namePlaceholder: 'Your name',
            startLabel: 'Start game',
            startAnywayLabel: 'Start with AIs for empty seats',
            startAnywayHint: 'Open seats stay empty when you start with current players',
            leaveLabel: 'Leave game',
            waitingForHostText: 'Waiting for the host to start',
            autoStartHint: 'The game starts when every seat is filled.',
            inviteShareTitle: 'Join my Fermi Showdown game'
        }
    });

    const pendingInitial = $derived(initialGame ? toNamedSeatPending(initialGame) : null);
</script>

<WaitingRoomShell {gameId} {adapter} initialGame={pendingInitial} {onGameStarted} {onGameLeft} />
