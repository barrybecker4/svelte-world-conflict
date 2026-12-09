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
        useWaitingRoomSync,
        AudioButton,
        CollapsibleSidePanel,
        ConfirmationModal,
        GameInstructionsModal
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import CoopBoard from '#lib/components/coop/CoopBoard.svelte';
    import CoopGameInfoPanel from '#lib/components/coop/CoopGameInfoPanel.svelte';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { MIGRATE_TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import type { CoopAction } from '#lib/core/coop/types.js';
    import type { GameRecord, QDayState } from '#lib/game/types.js';

    const storage = createClientStorage({ prefix: 'qd_' });

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let qDayState = $state<QDayState | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let busy = $state(false);
    let sidePanelOpen = $state(true);
    let showInstructions = $state(false);
    let showQuitConfirm = $state(false);
    let timerLeft = $state(0);

    const gameId = $derived(page.params.gameId as string);

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (phase === 'waiting') return 'waiting';
        if (phase === 'playing') return 'playing';
        return 'none';
    }

    function applyGameRecord(data: GameRecord) {
        game = data;
        qDayState = data.qDayState;
        if (data.status === 'PENDING') {
            phase = 'waiting';
            return;
        }
        if (data.status === 'ACTIVE') {
            phase = 'playing';
            return;
        }
        if (data.status === 'COMPLETED') {
            phase = 'completed';
        }
    }

    function handleWsGameUpdate(state: QDayState & { status?: string }) {
        if (!state || typeof state !== 'object' || !('epoch' in state)) return;
        qDayState = state as QDayState;
        if (game) {
            game = {
                ...game,
                qDayState: state as QDayState,
                status: (state.status as GameRecord['status']) ?? game.status
            };
        }
        if (state.status === 'COMPLETED') {
            phase = 'completed';
        } else if (state.status === 'ACTIVE') {
            phase = 'playing';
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
            const data = await api.getGameState(creator?.playerSlotIndex ?? null);
            mySlotIndex = creator?.playerSlotIndex ?? null;
            applyGameRecord(data);
        } catch (e) {
            if (!silent) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                phase = 'error';
            }
        }
    }

    async function startAnyway() {
        if (mySlotIndex === null) return;
        busy = true;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.start(mySlotIndex, { startAnyway: true });
            applyGameRecord(result.game);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to start';
        } finally {
            busy = false;
        }
    }

    async function onAction(action: CoopAction) {
        if (mySlotIndex === null) return;
        busy = true;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.action(action, mySlotIndex);
            applyGameRecord(result.game);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Action failed';
        } finally {
            busy = false;
        }
    }

    async function onRematch() {
        if (mySlotIndex === null) return;
        busy = true;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.rematch(mySlotIndex);
            storage.saveGameCreator(result.rematchGameId, {
                playerId: String(mySlotIndex),
                playerSlotIndex: mySlotIndex,
                playerName: game?.players.find(player => player.slotIndex === mySlotIndex)?.name ?? 'Player'
            });
            await goto(`/game/${result.rematchGameId}`);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Rematch failed';
        } finally {
            busy = false;
        }
    }

    function leaveGame() {
        showQuitConfirm = false;
        void goto('/');
    }

    onMount(() => {
        loadGame();
    });

    const isHost = $derived(mySlotIndex !== null && mySlotIndex === (game?.hostSlotIndex ?? 0));
    const hasOpen = $derived(Boolean(game?.players.some(player => !player.name)));
    const isGameOver = $derived(
        phase === 'completed' || (qDayState != null && (qDayState.phase === 'won' || qDayState.phase === 'lost'))
    );
    const localPlayerName = $derived(
        mySlotIndex !== null
            ? (game?.players.find(player => player.slotIndex === mySlotIndex)?.name ?? undefined)
            : undefined
    );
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
        <div class="chrome">
            <GameInfoHeader {gameId} playerCount={filledCount} {maxPlayers} isConnected={wsConnected} />
            <AudioButton {audioSystem} testSound={SOUNDS.READY} />
        </div>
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
        {#if isHost && hasOpen}
            <Button variant="primary" onclick={startAnyway} disabled={busy} data-testid="start-anyway-btn">
                Start with AI teammates
            </Button>
        {/if}
        <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
    </div>
{:else if (phase === 'playing' || phase === 'completed') && game && qDayState}
    {@const active = qDayState}
    <div class="game-page game-page--play">
        {#if error}
            <p class="error">{error}</p>
        {/if}
        <div class="play-shell">
            <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="qday-migrate-main">
                {#snippet panel()}
                    <CoopGameInfoPanel
                        coop={active}
                        {gameId}
                        {timerLeft}
                        {isGameOver}
                        isConnected={wsConnected}
                        showConnection={true}
                        playerName={localPlayerName}
                        onShowInstructions={() => {
                            sidePanelOpen = false;
                            showInstructions = true;
                        }}
                        onResign={isGameOver
                            ? undefined
                            : () => {
                                  sidePanelOpen = false;
                                  showQuitConfirm = true;
                              }}
                    />
                {/snippet}
                {#snippet main()}
                    <CoopBoard
                        coop={active}
                        {mySlotIndex}
                        {onAction}
                        {onRematch}
                        {busy}
                        planningSeconds={0}
                        bind:timerLeft
                    />
                {/snippet}
            </CollapsibleSidePanel>
        </div>
        {#if isGameOver}
            <div class="post-game-actions">
                <Button variant="secondary" onclick={() => goto('/')}>Back to lobby</Button>
            </div>
        {/if}
    </div>
{:else}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading..." />
    </div>
{/if}

{#if showInstructions}
    <GameInstructionsModal
        tutorialCards={MIGRATE_TUTORIAL_CARDS}
        gameTitle="Migrate Before Q-Day"
        subtitle="Toy co-op signatures"
        userName={localPlayerName}
        version={VERSION}
        oncomplete={() => (showInstructions = false)}
        onclose={() => (showInstructions = false)}
    />
{/if}

{#if showQuitConfirm}
    <ConfirmationModal
        isOpen={showQuitConfirm}
        title="Leave game?"
        message="Return to the home screen? Teammates may keep playing."
        confirmText="Leave"
        onconfirm={leaveGame}
        oncancel={() => (showQuitConfirm = false)}
    />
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
    .game-page--play {
        align-items: stretch;
    }
    .post-game-actions {
        display: flex;
        justify-content: center;
    }
    .play-shell {
        width: min(72rem, 100%);
        margin: 0 auto;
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
    .chrome {
        width: min(64rem, 100%);
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 0.75rem;
        flex-wrap: wrap;
    }
</style>
