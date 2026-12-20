<script lang="ts">
    import {
        WaitingRoomShell,
        createNamedSeatWaitingAdapter,
        toNamedSeatPending
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { PLAYER_COLORS } from '#lib/game/constants.js';
    import type { GameRecord } from '#lib/game/types.js';
    
    

    interface Props {
        gameId: string;
        initialGame?: GameRecord | null;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
        
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    const storage = createClientStorage({ prefix: 'csc_' });

    const adapter = createNamedSeatWaitingAdapter<GameRecord>({
        gameId,
        maxPlayers: 2,
        wsConfig: WEBSOCKET_CONFIG,
        storage,
        getPlayerColor: slotIndex => PLAYER_COLORS[slotIndex % PLAYER_COLORS.length]!,
        getGame: (id) => new GameApiClient(id).getGameState(),
        joinGame: async (id, name, slotIndex) => {
            const result = await GameApiClient.joinGame(
                id,
                name,
                typeof slotIndex === 'number' ? { slotIndex } : undefined
            );
            return {
                success: result.success,
                player: result.player,
                gameStarted: result.game.status === 'ACTIVE'
            };
        },
        async startGame() {
            // The server starts the match when the last human seat is filled.
        },
        async leaveGame(id, slotIndex) {
            await new GameApiClient(id).leave(slotIndex);
        },
        joinMode: 'slots',
        
        
        slotLabel: slotIndex => (slotIndex === 0 ? 'White' : 'Black'),
        canStartGame: () => false,
        settingsLine: game => ({ prefix: 'Board', text: '10×8 Capablanca Shogi Chess' }),
        copy: {
            loadingText: 'Loading Capablanca Shogi…',
            joinTitle: 'Join this game',
            namePlaceholder: 'Your name',
            startLabel: 'Start game',
            startAnywayLabel: 'Start with AIs for empty seats',
            startAnywayHint: 'Open seats stay empty when you start with current players',
            leaveLabel: 'Leave game',
            waitingForHostText: 'Waiting for the host to start',
            autoStartHint: 'The game starts when every seat is filled.',
            inviteShareTitle: 'Join my Capablanca Shogi game'
        }
    });

    const pendingInitial = $derived(initialGame ? toNamedSeatPending(initialGame) : null);
</script>

<WaitingRoomShell
    {gameId}
    {adapter}
    initialGame={pendingInitial}
    {onGameStarted}
    {onGameLeft}
    
/>
