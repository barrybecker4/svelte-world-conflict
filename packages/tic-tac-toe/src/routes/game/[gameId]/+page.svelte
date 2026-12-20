<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        NameInput,
        GameInfoHeader,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        useWaitingRoomSync
    } from 'shared-ui';
    import { createClientStorage, joinNamedSeatGame } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import TTTBoard from '#lib/components/TTTBoard.svelte';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import type { GameRecord, TTTState } from '#lib/game/types.js';

    const storage = createClientStorage({ prefix: 'ttt_' });

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let tttState = $state<TTTState | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let joining = $state(false);
    let joinError = $state<string | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);

    const gameId = $derived(page.params.gameId as string);

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (phase === 'waiting') return 'waiting';
        if (phase === 'playing') return 'playing';
        return 'none';
    }

    function handleWsGameUpdate(state: TTTState & { status?: string }) {
        if (state && typeof state === 'object' && 'board' in state) {
            const newState = state as TTTState;
            tttState = newState;
            if (
                phase === 'playing' &&
                newState.winner !== null &&
                newState.winner !== 'draw' &&
                mySlotIndex !== null &&
                typeof window !== 'undefined'
            ) {
                phase = 'completed';
                if (game) game = { ...game, status: 'COMPLETED', tttState: newState };
                const sound = mySlotIndex === newState.winner ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
                audioSystem.playSound(sound).catch(() => {});
            }
        }
    }

    useWaitingRoomSync<TTTState & { status?: string }>({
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
        const p = game.players.find(x => x.slotIndex === slotIndex);
        if (!p?.name)
            return {
                type: 'open' as const,
                name: 'Empty',
                canJoin: false,
                color: '#10b981',
                isCurrentPlayer: false
            };
        return {
            type: slotIndex === 0 ? ('creator' as const) : ('taken' as const),
            name: p.name,
            canJoin: false,
            color: p.color,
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
                mySlotIndex = creator && data.players.some(
                    player => player.slotIndex === creator.playerSlotIndex && player.name === creator.playerName
                ) ? creator.playerSlotIndex : null;
                phase = 'waiting';
                return;
            }
            if (data.status === 'ACTIVE') {
                game = data;
                tttState = data.tttState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'playing';
                return;
            }
            if (data.status === 'COMPLETED') {
                game = data;
                tttState = data.tttState;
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

    async function confirmJoin({ name }: { name: string }) {
        if (joining || mySlotIndex !== null) return;
        joining = true;
        joinError = null;
        try {
            const { player } = await joinNamedSeatGame(GameApiClient.joinGame, storage, gameId, name);
            storage.savePlayerName(player.name);
            mySlotIndex = player.slotIndex;
            await loadGame();
        } catch (e) {
            joinError = e instanceof Error ? e.message : 'Failed to join game';
        } finally {
            joining = false;
        }
    }

    async function handlePlace(cell: number) {
        if (game?.status !== 'ACTIVE' || mySlotIndex === null || !tttState) return;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.place(cell, mySlotIndex);
            tttState = res.gameState;
            if (res.status === 'COMPLETED') {
                game = { ...game, status: 'COMPLETED', tttState: res.gameState };
                phase = 'completed';
                if (
                    res.gameState.winner !== null &&
                    res.gameState.winner !== 'draw' &&
                    mySlotIndex !== null &&
                    typeof window !== 'undefined'
                ) {
                    const sound = mySlotIndex === res.gameState.winner ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
                    audioSystem.playSound(sound).catch(() => {});
                }
            }
        } catch (e) {
            error = e instanceof Error ? e.message : 'Invalid move';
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
    {@const filledCount = game.players.filter(p => p.name).length}
    {@const maxPlayers = game.players.length}
    <div class="game-page" data-testid="waiting-room">
        <GameInfoHeader
            {gameId}
            playerCount={filledCount}
            {maxPlayers}
            isConnected={wsConnected}
        />
        <WaitingRoomStatusMessage
            openSlotsCount={maxPlayers - filledCount}
            {gameId}
            waitingText="Waiting for the other player to join..."
        />
        <div class="slots">
            {#each game.players as player (player.slotIndex)}
                <PlayerSlotCard slotIndex={player.slotIndex} slotInfo={getSlotInfo(player.slotIndex)} />
            {/each}
        </div>
        {#if mySlotIndex === null && filledCount < maxPlayers}
            <NameInput
                title="Join this game"
                buttonText="Join game"
                initialName={storage.loadPlayerName() ?? ''}
                loading={joining}
                error={joinError}
                onsubmit={confirmJoin}
            />
        {/if}
        <Button variant="secondary" disabled={joining} onclick={() => goto('/')}>
            {mySlotIndex === null ? 'Back to lobby' : 'Leave'}
        </Button>
    </div>
{:else if (phase === 'playing' || phase === 'completed') && game && tttState}
    <div class="game-page" data-testid="game-interface">
        <TTTBoard
            state={tttState}
            mySlotIndex={mySlotIndex ?? -1}
            players={game.players}
            disabled={phase === 'completed'}
            onPlace={handlePlace}
        />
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
