<script lang="ts">
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { onDestroy, untrack } from 'svelte';
    import {
        playPath,
        LoadingState,
        Button,
        GameInfoHeader,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        useWaitingRoomSync,
        AudioButton,
        CollapsibleSidePanel,
        ConfirmationModal,
        GameInstructionsModal,
        IconButton,
        ConnectionLabelTracker,
        namedSeatSyncPollMode,
        type ConnectionLabel
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import CoopBoard from '#lib/components/coop/CoopBoard.svelte';
    import CoopGameInfoPanel from '#lib/components/coop/CoopGameInfoPanel.svelte';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { MIGRATE_TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { getDifficultyPreset } from '#lib/core/coop/difficulty.js';
    import { COOP_ROLES, type CoopAction, type CoopRole } from '#lib/core/coop/types.js';
    import type { GameRecord, QDayState } from '#lib/game/types.js';

    const storage = createClientStorage({ prefix: 'qd_' });
    /** Consecutive silent poll failures before the badge goes Offline (#458). */
    const POLL_OFFLINE_AFTER = 3;

    const ROLE_PREVIEW: Record<CoopRole, { title: string; focus: string }> = {
        'hardware-lead': { title: 'Hardware Lead', focus: '20% cheaper cold & hardware migrations' },
        'node-operator': { title: 'Node Operator', focus: 'Once/epoch +2,000 B relay boost' },
        'security-researcher': { title: 'Security Researcher', focus: 'Only role that can Research' },
        'wallet-owner': { title: 'Wallet Owner', focus: 'Once/epoch Shor shield' }
    };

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
    let joinName = $state('');
    let joinBusy = $state(false);
    let joinError = $state<string | null>(null);
    let seatBusy = $state(false);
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
        enabled: () => phase === 'waiting' || phase === 'playing' || phase === 'completed',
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

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        const player = game.players.find(entry => entry.slotIndex === slotIndex);
        const canClaim =
            phase === 'waiting' &&
            !joinBusy &&
            !seatBusy &&
            Boolean(player && !player.name?.trim()) &&
            (mySlotIndex !== null || joinName.trim().length > 0);
        if (!player?.name) {
            return {
                type: 'open' as const,
                name: canClaim ? 'Claim seat' : 'Empty',
                canJoin: canClaim,
                color: '#10b981',
                isCurrentPlayer: false
            };
        }
        const hostSlot = game.hostSlotIndex ?? 0;
        return {
            type: slotIndex === hostSlot ? ('creator' as const) : ('taken' as const),
            name: player.name,
            canJoin: false,
            color: player.color,
            isCurrentPlayer: mySlotIndex === slotIndex
        };
    }

    async function loadGame(targetGameId: string, opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (!silent) {
            phase = 'loading';
            error = null;
            actionError = null;
            joinError = null;
        }
        try {
            const creator = storage.loadGameCreator(targetGameId);
            if (!joinName) {
                joinName = storage.loadPlayerName() ?? '';
            }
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

    async function joinDirectly(preferredSlot?: number) {
        const trimmed = joinName.trim();
        if (!trimmed || joinBusy) return;
        joinBusy = true;
        joinError = null;
        try {
            const result = await GameApiClient.joinGame(
                gameId,
                trimmed,
                typeof preferredSlot === 'number' ? { slotIndex: preferredSlot } : undefined
            );
            storage.savePlayerName(result.player.name);
            storage.saveGameCreator(gameId, {
                playerId: String(result.player.slotIndex),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            mySlotIndex = result.player.slotIndex;
            applyGameRecord(result.game);
        } catch (e) {
            joinError = e instanceof Error ? e.message : 'Failed to join room';
        } finally {
            joinBusy = false;
        }
    }

    async function claimOrMoveSeat(targetSlot: number) {
        if (seatBusy || joinBusy) return;
        joinError = null;
        actionError = null;
        if (mySlotIndex === null) {
            await joinDirectly(targetSlot);
            return;
        }
        if (mySlotIndex === targetSlot) return;
        seatBusy = true;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.moveSeat(mySlotIndex, targetSlot);
            storage.saveGameCreator(gameId, {
                playerId: String(targetSlot),
                playerSlotIndex: targetSlot,
                playerName: result.game.players.find(p => p.slotIndex === targetSlot)?.name ?? joinName
            });
            mySlotIndex = targetSlot;
            applyGameRecord(result.game);
        } catch (e) {
            actionError = e instanceof Error ? e.message : 'Failed to claim seat';
        } finally {
            seatBusy = false;
        }
    }

    async function startGame(options?: { startAnyway?: boolean }) {
        if (mySlotIndex === null) return;
        busy = true;
        actionError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.start(mySlotIndex, options);
            applyGameRecord(result.game);
        } catch (e) {
            actionError = e instanceof Error ? e.message : 'Failed to start';
        } finally {
            busy = false;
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

    const isHost = $derived(mySlotIndex !== null && mySlotIndex === (game?.hostSlotIndex ?? 0));
    const hasOpen = $derived(Boolean(game?.players.some(player => !player.name)));
    const isSpectator = $derived(mySlotIndex === null && (phase === 'playing' || phase === 'completed'));
    const isGameOver = $derived(
        phase === 'completed' || (qDayState != null && (qDayState.phase === 'won' || qDayState.phase === 'lost'))
    );
    const localPlayerName = $derived(
        mySlotIndex !== null
            ? (game?.players.find(player => player.slotIndex === mySlotIndex)?.name ?? undefined)
            : undefined
    );
    const roomPreset = $derived(getDifficultyPreset(qDayState?.difficulty));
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
        <Button variant="secondary" onclick={() => goto('/')}>Back to lobby</Button>
    </div>
{:else if phase === 'waiting' && game}
    {@const filledCount = game.players.filter(player => player.name).length}
    {@const maxPlayers = game.players.length}
    <div class="game-page" data-testid="waiting-room">
        <div class="waiting-shell">
            <header class="waiting-chrome">
                <div class="waiting-title">
                    <ToyBadge />
                    <GameInfoHeader
                        {gameId}
                        playerCount={filledCount}
                        {maxPlayers}
                        isConnected={connLive || wsConnected}
                        wsConnecting={connConnecting}
                    />
                </div>
                <div class="waiting-tools">
                    <IconButton
                        title="How to Play"
                        aria-label="How to Play"
                        onclick={() => (showInstructions = true)}
                        data-testid="waiting-how-to-play"
                    >
                        ❓
                    </IconButton>
                    <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
                </div>
            </header>

            {#if actionError}
                <p class="error" role="alert">{actionError}</p>
            {/if}

            <section class="mission-card" data-testid="waiting-mission-preview">
                <div class="mission-top">
                    <h2>Migrate Before Q-Day</h2>
                    <span class="diff-pill">{roomPreset.label}</span>
                </div>
                <p class="mission-blurb">
                    Save at least half the starting value across five Schnorr wallets before Q-Day. These TOY upgrades
                    are not active Bitcoin signature rules. AI teammates can fill empty seats.
                </p>
                <div class="mission-stats">
                    <span>
                        <strong
                            >{roomPreset.migrationsPerEpoch === null
                                ? 'Uncapped'
                                : `${roomPreset.migrationsPerEpoch}/epoch`}</strong
                        >
                        migrations
                    </span>
                    <span>
                        <strong>{roomPreset.blockBytesPerEpoch.toLocaleString()} B</strong> / epoch
                    </span>
                    <span>
                        Q-Day at <strong>Q={qDayState?.qDayThreshold ?? roomPreset.qDayThreshold}</strong>
                    </span>
                    <span>
                        <strong>{qDayState?.maxEpochs ?? roomPreset.maxEpochs}</strong> max epochs
                    </span>
                </div>
            </section>

            {#if mySlotIndex === null && hasOpen}
                <form
                    class="join-card"
                    data-testid="waiting-join-form"
                    onsubmit={event => {
                        event.preventDefault();
                        void joinDirectly();
                    }}
                >
                    <h3>You were invited to this co-op room</h3>
                    <p>Enter your name, then click an open seat below (or Join team for the next open seat).</p>
                    <div class="join-row">
                        <input
                            type="text"
                            name="player-name"
                            autocomplete="nickname"
                            maxlength="24"
                            placeholder="Your name"
                            aria-label="Your name"
                            data-testid="waiting-join-name"
                            bind:value={joinName}
                            disabled={joinBusy}
                        />
                        <Button
                            variant="primary"
                            type="submit"
                            disabled={joinBusy || !joinName.trim()}
                            data-testid="waiting-join-btn"
                        >
                            {joinBusy ? 'Joining…' : 'Join team'}
                        </Button>
                    </div>
                    {#if joinError}
                        <p class="error" role="alert">{joinError}</p>
                    {/if}
                </form>
            {:else}
                <WaitingRoomStatusMessage
                    openSlotsCount={maxPlayers - filledCount}
                    {gameId}
                    waitingText={isHost
                        ? 'The migration starts automatically when every seat is filled, or start now with AI teammates.'
                        : 'Waiting for the remaining seats to fill, or for the host to start...'}
                />
            {/if}

            <p class="role-flavor" data-testid="role-flavor-note">
                Every player can choose schemes and migrate wallets. Your seat gives you a special ability.
                {#if mySlotIndex !== null}
                    Click an empty seat to switch roles before the game starts.
                {/if}
            </p>

            <div class="slots">
                {#each game.players as player, index (player.slotIndex)}
                    {@const roleKey = COOP_ROLES[index % COOP_ROLES.length]!}
                    {@const roleMeta = ROLE_PREVIEW[roleKey]}
                    {@const slotInfo = getSlotInfo(player.slotIndex)}
                    <div class="slot-col">
                        {#if slotInfo.canJoin}
                            <button
                                type="button"
                                class="slot-claim"
                                data-testid={`claim-seat-${player.slotIndex}`}
                                disabled={joinBusy || seatBusy || (mySlotIndex === null && !joinName.trim())}
                                onclick={() => void claimOrMoveSeat(player.slotIndex)}
                            >
                                <PlayerSlotCard
                                    slotIndex={player.slotIndex}
                                    {slotInfo}
                                    slotLabel={() => roleMeta.title}
                                />
                            </button>
                        {:else}
                            <PlayerSlotCard slotIndex={player.slotIndex} {slotInfo} slotLabel={() => roleMeta.title} />
                        {/if}
                        <span class="slot-role">{roleMeta.focus}</span>
                    </div>
                {/each}
            </div>

            <div class="waiting-actions">
                {#if isHost && !hasOpen}
                    <Button variant="primary" onclick={() => startGame()} disabled={busy} data-testid="start-game-btn">
                        {busy ? 'Starting…' : 'Start migration'}
                    </Button>
                {/if}
                {#if isHost && hasOpen}
                    <Button
                        variant="primary"
                        onclick={() => startGame({ startAnyway: true })}
                        disabled={busy}
                        data-testid="start-anyway-btn"
                    >
                        Start with AI teammates
                    </Button>
                {/if}
                <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
            </div>
        </div>
    </div>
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
    .waiting-shell {
        width: min(52rem, 100%);
        display: flex;
        flex-direction: column;
        gap: 1.15rem;
        align-items: stretch;
    }
    .waiting-chrome {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
        flex-wrap: wrap;
    }
    .waiting-title {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        flex-wrap: wrap;
    }
    .waiting-tools {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
    }
    .mission-card {
        padding: 1rem 1.15rem;
        border-radius: 0.65rem;
        border: 1px solid #334155;
        background: color-mix(in srgb, #0f172a 88%, transparent);
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
    }
    .mission-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    .mission-top h2 {
        margin: 0;
        font-size: 1.1rem;
        color: #f8fafc;
    }
    .diff-pill {
        font-size: 0.75rem;
        font-weight: 700;
        padding: 0.18rem 0.55rem;
        border-radius: 999px;
        border: 1px solid var(--game-accent-500);
        background: color-mix(in srgb, var(--game-accent-900) 45%, #0f172a);
        color: var(--game-accent-200);
    }
    .mission-blurb {
        margin: 0;
        font-size: 0.86rem;
        line-height: 1.45;
        color: #cbd5e1;
    }
    .mission-stats {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem 1.1rem;
        font-size: 0.8rem;
        color: #94a3b8;
        padding-top: 0.35rem;
        border-top: 1px solid #1e293b;
    }
    .mission-stats strong {
        color: var(--game-accent-200);
    }
    .join-card {
        padding: 1rem 1.15rem;
        border-radius: 0.65rem;
        border: 1px solid color-mix(in srgb, var(--game-accent-400) 60%, #334155);
        background: color-mix(in srgb, var(--game-accent-900) 30%, #0f172a);
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .join-card h3 {
        margin: 0;
        font-size: 1rem;
        color: #ecfeff;
    }
    .join-card p {
        margin: 0;
        font-size: 0.84rem;
        color: #cbd5e1;
    }
    .join-row {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
        align-items: center;
    }
    .join-row input {
        flex: 1 1 12rem;
        min-height: 44px;
        padding: 0.4rem 0.7rem;
        border-radius: 0.4rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #f8fafc;
        font-size: 0.92rem;
    }
    .join-row input:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .slots {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.75rem;
    }
    .slot-col {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        align-items: stretch;
    }
    .role-flavor {
        margin: 0;
        font-size: 0.8rem;
        color: #94a3b8;
        text-align: center;
        line-height: 1.35;
    }
    .slot-claim {
        display: block;
        width: 100%;
        padding: 0;
        border: none;
        background: transparent;
        cursor: pointer;
        text-align: left;
        border-radius: 0.5rem;
    }
    .slot-claim:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .slot-claim:disabled {
        cursor: not-allowed;
        opacity: 0.7;
    }
    .slot-col :global(.player-slot) {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        grid-template-areas:
            'avatar label you'
            'avatar status you';
        align-items: center;
        column-gap: 0.5rem;
        row-gap: 0.12rem;
        min-width: 0;
    }
    .slot-col :global(.slot-avatar) {
        grid-area: avatar;
    }
    .slot-col :global(.slot-label) {
        grid-area: label;
        white-space: normal;
        overflow: visible;
        text-overflow: unset;
        line-height: 1.2;
    }
    .slot-col :global(.player-name),
    .slot-col :global(.waiting-indicator) {
        grid-area: status;
        min-width: 0;
        font-size: 0.82rem;
        line-height: 1.25;
    }
    .slot-col :global(.waiting-indicator) {
        flex-wrap: wrap;
    }
    .slot-col :global(.current-indicator) {
        grid-area: you;
        margin-left: 0;
        align-self: center;
    }
    @media (max-width: 640px) {
        .slots {
            grid-template-columns: 1fr;
        }
    }
    .slot-role {
        font-size: 0.74rem;
        color: #94a3b8;
        text-align: center;
    }
    .waiting-actions {
        display: flex;
        justify-content: center;
        gap: 0.65rem;
        flex-wrap: wrap;
        padding-top: 0.25rem;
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
