<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        GameInfoHeader,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        useWaitingRoomSync
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import PlayPlaceholder from '#lib/components/PlayPlaceholder.svelte';
    import type { GameRecord, QDayState } from '#lib/game/types.js';

    const storage = createClientStorage({ prefix: 'qd_' });

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let qDayState = $state<QDayState | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);

    const gameId = $derived(page.params.gameId as string);

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (phase === 'waiting') return 'waiting';
        if (phase === 'playing') return 'playing';
        return 'none';
    }

    function handleWsGameUpdate(state: QDayState & { status?: string }) {
        if (!state || typeof state !== 'object' || !('epoch' in state)) return;
        qDayState = state as QDayState;
        if (state.status === 'COMPLETED' && game) {
            game = { ...game, status: 'COMPLETED', qDayState: state as QDayState };
            phase = 'completed';
        }
    }

    useWaitingRoomSync<QDayState & { status?: string }>({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => phase === 'waiting' || phase === 'playing',
        pollMode: syncPollMode,
        fetchState: () => loadGame({ silent: true }),
        onGameUpdate: handleWsGameUpdate,
        onGameStarted: () => {
            void loadGame({ silent: true });
        },
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        const player = game.players.find(entry => entry.slotIndex === slotIndex);
        if (!player?.name) {
            return {
                type: 'open' as const,
                name: 'Empty',
                canJoin: false,
                color: '#10b981',
                isCurrentPlayer: false
            };
        }
        return {
            type: slotIndex === 0 ? ('creator' as const) : ('taken' as const),
            name: player.name,
            canJoin: false,
            color: player.color,
            isCurrentPlayer: mySlotIndex === slotIndex
        };
    }

    async function loadGame(opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (!silent) {
            phase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(gameId);
            const api = new GameApiClient(gameId);
            const data = await api.getGameState();

            if (data.status === 'PENDING') {
                game = data;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'waiting';
                return;
            }
            if (data.status === 'ACTIVE') {
                game = data;
                qDayState = data.qDayState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'playing';
                return;
            }
            if (data.status === 'COMPLETED') {
                game = data;
                qDayState = data.qDayState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'completed';
                return;
            }
            if (!silent) {
                error = `Unexpected status: ${data.status}`;
                phase = 'error';
            }
        } catch (e) {
            if (!silent) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                phase = 'error';
            }
        }
    }

    onMount(() => {
        loadGame();
    });
</script>

{#if phase === 'loading'}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading game..." />
    </div>
{:else if phase === 'error'}
    <div class="game-page">
        <p class="error">{error}</p>
        <Button variant="secondary" onclick={() => goto('/')}>Back to lobby</Button>
    </div>
{:else if phase === 'waiting' && game}
    {@const filledCount = game.players.filter(player => player.name).length}
    {@const maxPlayers = game.players.length}
    <div class="game-page" data-testid="waiting-room">
        <GameInfoHeader {gameId} playerCount={filledCount} {maxPlayers} isConnected={wsConnected} />
        <WaitingRoomStatusMessage
            openSlotsCount={maxPlayers - filledCount}
            {gameId}
            waitingText="Waiting for teammates to join..."
        />
        <div class="slots">
            {#each game.players as player (player.slotIndex)}
                <PlayerSlotCard slotIndex={player.slotIndex} slotInfo={getSlotInfo(player.slotIndex)} />
            {/each}
        </div>
        <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
    </div>
{:else if (phase === 'playing' || phase === 'completed') && game && qDayState}
    <div class="game-page">
        <PlayPlaceholder state={qDayState} />
        <Button variant="secondary" onclick={() => goto('/')}>Back to lobby</Button>
    </div>
{:else}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading..." />
    </div>
{/if}

<style>
    .game-page {
        min-height: 100vh;
        padding: 1rem;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.5rem;
    }
    .error {
        color: #f87171;
        margin: 0;
    }
    .slots {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
        justify-content: center;
    }
</style>
