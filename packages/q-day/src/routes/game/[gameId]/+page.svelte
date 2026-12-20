<script lang="ts">
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { onDestroy, untrack } from 'svelte';
    import {
        playPath,
        LoadingState,
        Button,
        useWaitingRoomSync,
        AudioButton,
        CollapsibleSidePanel,
        ConfirmationModal,
        GameInstructionsModal,
        ConnectionLabelTracker,
        namedSeatSyncPollMode,
        LOBBY_HOME_PATH,
        type ConnectionLabel
    } from 'shared-ui';
    import QDayWaitingRoom from '#lib/components/waitingRoom/QDayWaitingRoom.svelte';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import CoopBoard from '#lib/components/coop/CoopBoard.svelte';
    import CoopGameInfoPanel from '#lib/components/coop/CoopGameInfoPanel.svelte';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { MIGRATE_TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { type CoopAction } from '#lib/core/coop/types.js';
    import type { GameRecord, QDayState } from '#lib/game/types.js';

    const storage = createClientStorage({ prefix: 'qd_' });
    /** Consecutive silent poll failures before the badge goes Offline (#458). */
    const POLL_OFFLINE_AFTER = 3;

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let qDayState = $state<QDayState | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let actionError = $state<string | null>(null);
    let wsConnected = $state(false);
    let connectionLabel = $state<ConnectionLabel>('connecting');
    let pollFailStreak = $state(0);
    let busy = $state(false);
    let sidePanelOpen = $state(false);
    let showInstructions = $state(false);
    let showQuitConfirm = $state(false);
    let timerLeft = $state(0);

    const connectionTracker = new ConnectionLabelTracker(label => {
        connectionLabel = label;
    });
    onDestroy(() => connectionTracker.destroy());

    const gameId = $derived(page.params.gameId as string);

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        return namedSeatSyncPollMode(phase);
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
        // Stay subscribed after completion so rematch links arrive and the badge can show Finished (#458).
        enabled: () => phase === 'playing' || phase === 'completed',
        pollMode: syncPollMode,
        fetchState: () => loadGame(gameId, { silent: true }),
        onGameUpdate: handleWsGameUpdate,
        onGameStarted: () => {
            void loadGame(gameId, { silent: true });
        },
        onConnectionChange: connected => {
            wsConnected = connected;
            connectionTracker.setConnected(connected);
            if (connected) pollFailStreak = 0;
        }
    });

    async function loadGame(targetGameId: string, opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (!silent) {
            phase = 'loading';
            error = null;
            actionError = null;
        }
        try {
            const creator = storage.loadGameCreator(targetGameId);
            const api = new GameApiClient(targetGameId);
            const data = await api.getGameState(creator?.playerSlotIndex ?? null);
            if (targetGameId !== gameId) return;
            mySlotIndex = creator?.playerSlotIndex ?? null;
            applyGameRecord(data);
            if (silent) {
                pollFailStreak = 0;
            }
        } catch (e) {
            if (silent && targetGameId === gameId) {
                pollFailStreak += 1;
                if (pollFailStreak >= POLL_OFFLINE_AFTER) {
                    connectionTracker.setFailed();
                } else if (pollFailStreak >= 1 && connectionLabel === 'live') {
                    connectionTracker.setConnected(false);
                }
                return;
            }
            if (!silent && targetGameId === gameId) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                phase = 'error';
            }
        }
    }

    async function onAction(action: CoopAction) {
        if (mySlotIndex === null) return;
        busy = true;
        actionError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.action(action, mySlotIndex);
            applyGameRecord(result.game);
        } catch (e) {
            actionError = e instanceof Error ? e.message : 'Action failed';
        } finally {
            busy = false;
        }
    }

    async function onRematch() {
        if (mySlotIndex === null || busy) return;
        busy = true;
        actionError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.rematch(mySlotIndex);
            const seat = result.game.players.find(player => player.slotIndex === mySlotIndex);
            const original = game?.players.find(player => player.slotIndex === mySlotIndex);
            if (!seat || seat.isAI || seat.name !== original?.name) {
                actionError = 'Your seat was filled before you returned. Start a new game from Home.';
                return;
            }
            storage.saveGameCreator(result.rematchGameId, {
                playerId: String(mySlotIndex),
                playerSlotIndex: mySlotIndex,
                playerName: seat.name
            });
            await goto(playPath(result.rematchGameId));
        } catch (e) {
            actionError = e instanceof Error ? e.message : 'Rematch failed';
        } finally {
            busy = false;
        }
    }

    function leaveGame() {
        showQuitConfirm = false;
        void goto('/');
    }

    // Re-load whenever gameId changes (including rematch navigation to /game/<newId>).
    $effect(() => {
        const currentId = gameId;
        if (!currentId) return;
        // untrack: loadGame reads joinName synchronously, which would otherwise re-run this
        // effect on every keystroke, flip phase to 'loading', and unmount the name input.
        untrack(() => void loadGame(currentId));
    });

    const isSpectator = $derived(mySlotIndex === null && (phase === 'playing' || phase === 'completed'));
    const isGameOver = $derived(
        phase === 'completed' || (qDayState != null && (qDayState.phase === 'won' || qDayState.phase === 'lost'))
    );
    const localPlayerName = $derived(
        mySlotIndex !== null
            ? (game?.players.find(player => player.slotIndex === mySlotIndex)?.name ?? undefined)
            : undefined
    );
    const connConnecting = $derived(connectionLabel === 'connecting');
    const connReconnecting = $derived(
        !isGameOver &&
            (connectionLabel === 'reconnecting' || (pollFailStreak > 0 && pollFailStreak < POLL_OFFLINE_AFTER))
    );
    const connLive = $derived(connectionLabel === 'live' && pollFailStreak === 0);
</script>

{#if phase === 'loading'}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading game..." />
    </div>
{:else if phase === 'error'}
    <div class="game-page">
        <p class="error">{error}</p>
        <Button variant="secondary" onclick={() => goto(LOBBY_HOME_PATH)}>Back to lobby</Button>
    </div>
{:else if phase === 'waiting' && game}
    <QDayWaitingRoom
        {gameId}
        initialGame={game}
        onGameStarted={() => void loadGame(gameId, { silent: true })}
        onGameLeft={() => void goto(LOBBY_HOME_PATH)}
        onShowInstructions={() => (showInstructions = true)}
    />
{:else if (phase === 'playing' || phase === 'completed') && game && qDayState}
    {@const active = qDayState}
    <div class="coop-play-page">
        <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="qday-migrate-main">
            {#snippet panel()}
                <CoopGameInfoPanel
                    coop={active}
                    {gameId}
                    {timerLeft}
                    {isGameOver}
                    isConnected={connLive}
                    connecting={connConnecting}
                    reconnecting={connReconnecting}
                    showConnection={true}
                    playerName={localPlayerName}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructions = true;
                    }}
                    onResign={isGameOver || isSpectator
                        ? undefined
                        : () => {
                              sidePanelOpen = false;
                              showQuitConfirm = true;
                          }}
                />
            {/snippet}
            {#snippet main()}
                {#if isSpectator}
                    <div class="spectator-banner" data-testid="spectator-banner" role="status">
                        <span>You are spectating this co-op run — controls are read-only.</span>
                        <Button variant="secondary" onclick={() => goto('/')}>Back to lobby</Button>
                    </div>
                {/if}
                {#if actionError}
                    <div class="error-banner" role="alert">
                        <span>{actionError}</span>
                        <button type="button" class="dismiss-btn" onclick={() => (actionError = null)}>Dismiss</button>
                    </div>
                {/if}
                <CoopBoard
                    coop={active}
                    {mySlotIndex}
                    {onAction}
                    onRematch={isSpectator ? undefined : onRematch}
                    {busy}
                    readOnly={isSpectator}
                    planningSeconds={0}
                    bind:timerLeft
                />
                {#if isGameOver}
                    <div class="post-game-actions">
                        <Button variant="secondary" onclick={() => goto('/')}>Back to Home</Button>
                    </div>
                {/if}
            {/snippet}
        </CollapsibleSidePanel>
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
        padding: 1.25rem 1rem 2.5rem;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.25rem;
    }
    .coop-play-page {
        height: 100dvh;
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .coop-play-page :global(.qday-migrate-main) {
        overflow: auto;
        padding: 1rem 1.25rem 1.5rem;
        gap: 1rem;
    }
    @media (max-width: 1024px) {
        .coop-play-page :global(.qday-migrate-main) {
            padding-top: calc(1rem + 44px + 0.5rem + env(safe-area-inset-top, 0px));
        }
    }
    .spectator-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        flex-wrap: wrap;
        padding: 0.6rem 0.9rem;
        border-radius: 0.55rem;
        border: 1px solid #475569;
        background: color-mix(in srgb, #1e293b 70%, #0f172a);
        color: #cbd5e1;
        font-size: 0.86rem;
    }
    .error-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.55rem 0.85rem;
        border-radius: 0.5rem;
        border: 1px solid #b91c1c;
        background: color-mix(in srgb, #7f1d1d 35%, #0f172a);
        color: #fecaca;
        font-size: 0.85rem;
    }
    .dismiss-btn {
        min-height: 32px;
        padding: 0.2rem 0.55rem;
        border-radius: 0.3rem;
        border: 1px solid #fca5a5;
        background: transparent;
        color: #fecaca;
        font-size: 0.75rem;
        cursor: pointer;
    }
    .post-game-actions {
        display: flex;
        justify-content: center;
        padding-top: 0.5rem;
    }
    .error {
        color: #f87171;
        margin: 0;
    }
</style>
