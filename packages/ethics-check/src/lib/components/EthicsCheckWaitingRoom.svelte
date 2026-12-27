<script lang="ts">
    import { WaitingRoomShell, createNamedSeatWaitingAdapter, toNamedSeatPending } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import {
        DEFAULT_GAME_DURATION,
        formatRatingFilter,
        gameDurationLabel,
        isGameDuration,
        MAX_PLAYERS,
        MIN_PLAYERS,
        PLAYER_COLORS,
        resolveRatingFilter
    } from '#lib/game/constants.js';
    import type { GameRecord } from '#lib/game/types.js';

    interface Props {
        gameId: string;
        initialGame?: GameRecord | null;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    const storage = createClientStorage({ prefix: 'echeck_' });

    // svelte-ignore state_referenced_locally
    const adapter = createNamedSeatWaitingAdapter<GameRecord>({
        gameId,
        maxPlayers: MAX_PLAYERS,
        wsConfig: WEBSOCKET_CONFIG,
        storage,
        getPlayerColor: slotIndex => PLAYER_COLORS[slotIndex % PLAYER_COLORS.length]!,
        getGame: (id, slot) => new GameApiClient(id).getGameState(slot),
        joinGame: async (id, name, slotIndex) => {
            const result = await GameApiClient.joinGame(id, name, slotIndex);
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
        startWithCurrentPlayers: true,
        settingsLine: game => {
            const tags =
                (game?.ethicsState?.tagFilter?.length ?? 0) > 0
                    ? `${game!.ethicsState.tagFilter.length} tags`
                    : 'all tags';
            const duration = gameDurationLabel(
                isGameDuration(game?.ethicsState?.gameDuration)
                    ? game!.ethicsState.gameDuration!
                    : DEFAULT_GAME_DURATION
            );
            const timer =
                game?.ethicsState?.timersEnabled === false
                    ? 'timer off'
                    : `${Math.round((game?.ethicsState?.timeLimitMs ?? 60_000) / 60_000)} min`;
            return {
                prefix: 'Deck',
                text: `${formatRatingFilter(resolveRatingFilter(game?.ethicsState ?? {}))} · ${tags} · ${duration} · ${timer}`
            };
        },
        copy: {
            loadingText: 'Loading Ethics Check…',
            joinTitle: 'Join this game',
            namePlaceholder: 'Player name...',
            startLabel: 'Start game',
            startAnywayLabel: 'Start now with current players',
            startAnywayHint: `Need at least ${MIN_PLAYERS} players`,
            leaveLabel: 'Leave game'
        }
    });
</script>

<WaitingRoomShell
    {gameId}
    {adapter}
    initialGame={initialGame ? toNamedSeatPending(initialGame) : null}
    {onGameStarted}
    {onGameLeft}
/>
