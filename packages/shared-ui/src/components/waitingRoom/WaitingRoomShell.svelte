<script lang="ts" generics="TPending extends PendingGameLike">
    import { onMount } from 'svelte';
    import {
        findDuplicatePlayerName,
        getHostSlotIndex,
        type PlayWindowSchedule
    } from 'multiplayer-framework/shared';
    import Button from '../ui/Button.svelte';
    import LoadingState from '../ui/LoadingState.svelte';
    import NameInput from '../ui/NameInput.svelte';
    import GameInfoHeader from './GameInfoHeader.svelte';
    import PlayerSlotCard from './PlayerSlotCard.svelte';
    import WaitingRoomStatusMessage from './WaitingRoomStatusMessage.svelte';
    import RoomInvitePanel from './RoomInvitePanel.svelte';
    import PlayWindowBanner from '../playWindows/PlayWindowBanner.svelte';
    import ConfirmationModal from '../modals/ConfirmationModal.svelte';
    import { countOpenSlots, countActivePlayers, countTotalActiveSlots } from '../../utils/slotUtils';
    import { useWaitingRoomSync } from '../../composables/useWaitingRoomSync';
    import { useLoadSeqGuard } from '../../composables/useLoadSeqGuard.svelte';
    import type { PendingGameLike, WaitingRoomAdapter, WaitingRoomCreatorRecord } from '../../waitingRoom/types';
    import { REMATCH_WAITING_TEXT } from '../../composables/useRematchNavigation.svelte';
    import { decideRefreshActions } from './waitingRoomRefreshLogic';
    import { formatStartGameError } from './startGameError';

    interface Props {
        gameId: string;
        adapter: WaitingRoomAdapter<TPending>;
        initialGame?: TPending | null;
        /** `autoStarted` is true unless this client pressed Start (e.g. the lobby filled and the server began). */
        onGameStarted?: (detail: { gameId: string; autoStarted: boolean }) => void;
        onGameLeft?: () => void;
        /** Shown only while one player is in the waiting room. */
        playWindowSchedule?: PlayWindowSchedule;
        // Game packages and shared-ui can resolve different Svelte copies of Snippet.
        chrome?: any;
        details?: any;
        slotFooter?: any;
    }

    let {
        gameId,
        adapter,
        initialGame = null,
        onGameStarted,
        onGameLeft,
        playWindowSchedule,
        chrome,
        details,
        slotFooter
    }: Props = $props();

    const hostCanStartWithOpenSlots = $derived(adapter.hostCanStartWithOpenSlots !== false);
    const startWithCurrentPlayers = $derived(adapter.startWithCurrentPlayers === true);
    const canEarlyStart = $derived(hostCanStartWithOpenSlots || startWithCurrentPlayers);
    const earlyStartLabel = $derived(
        startWithCurrentPlayers ? 'Start now with current players' : 'Start with AIs for empty seats'
    );
    const joinMode = $derived(adapter.joinMode ?? 'single');

    let game = $state<TPending | null>(null);
    let loading = $state(true);
    let isConnected = $state(false);
    let seat = $state<WaitingRoomCreatorRecord | null>(null);
    const currentPlayerId = $derived(seat?.playerSlotIndex ?? null);
    const hostSlot = $derived.by(() => {
        if (!game) return undefined;
        const stored = game.hostSlotIndex ?? game.pendingConfiguration?.hostSlotIndex;
        return getHostSlotIndex(game.players ?? [], stored) ?? undefined;
    });
    const canStart = $derived(
        currentPlayerId !== null &&
            (adapter.canStartGame?.(game, currentPlayerId) ??
                (hostSlot !== undefined ? currentPlayerId === hostSlot : seat?.isCreator))
    );
    let starting = $state(false);
    let startError = $state<string | null>(null);
    let loadError = $state<string | null>(null);
    let connectionError = $state<string | null>(null);
    let unavailable = $state<string | null>(null);
    const { beginLoad, isCurrentLoad } = useLoadSeqGuard();
    let hasStarted = $state(false);
    let playerName = $state('');
    let nameConfirmed = $state(false);
    let joinLoading = $state(false);
    let joinError = $state<string | null>(null);
    let confirmStartAnyway = $state(false);
    let startedDuringJoin = $state(false);

    function triggerGameStartedOnce(autoStarted = true) {
        if (hasStarted) return;
        if (!seat) {
            // The final join can publish gameStarted before its HTTP response arrives.
            if (joinLoading) startedDuringJoin = true;
            else unavailable = 'This game has already started.';
            return;
        }
        hasStarted = true;
        onGameStarted?.({ gameId, autoStarted });
    }

    const settingsLine = $derived(adapter.settingsLine(game));
    const openSlotsCount = $derived(game ? countOpenSlots(game) : 0);
    const activePlayersCount = $derived(game ? countActivePlayers(game) : 0);
    const totalActiveSlots = $derived(game ? countTotalActiveSlots(game) : adapter.maxPlayers);
    const isVisitor = $derived(currentPlayerId === null);

    const configuredSlots = $derived(
        [...(game?.pendingConfiguration?.playerSlots ?? [])].sort((a, b) => a.slotIndex - b.slotIndex)
    );

    function slotInfoFor(slotIndex: number) {
        const info = adapter.buildSlotInfo(game, slotIndex, {
            currentPlayerId,
            currentPlayerName: seat?.playerName ?? null
        });
        return { ...info, isCurrentPlayer: currentPlayerId === slotIndex, isHost: hostSlot === slotIndex };
    }

    function restoreSeat(snapshot: TPending) {
        const stored = adapter.storage.loadGameCreator(gameId);
        if (!stored) return;
        const player = snapshot.players?.find(p => p.slotIndex === stored.playerSlotIndex);
        if (player && !player.isAI && player.name?.trim() && player.name.trim() === stored.playerName?.trim()) {
            seat = stored;
        }
    }

    function rosterNames(snapshot: TPending | null) {
        return (snapshot?.players ?? [])
            .filter(p => !p.isAI && p.name?.trim())
            .map(p => ({ name: (p.name ?? '').trim() }));
    }

    /** When a visitor's remembered name is already seated, force the name form before join. */
    function applyVisitorNameGate(snapshot: TPending | null) {
        if (seat || !playerName.trim()) return;
        const duplicate = findDuplicatePlayerName(playerName, rosterNames(snapshot));
        if (!duplicate) return;
        nameConfirmed = false;
        joinError = `Player name "${playerName.trim()}" is already taken`;
    }

    onMount(() => {
        playerName = adapter.storage.loadPlayerName() ?? '';
        nameConfirmed = !!playerName.trim();
        if (initialGame) {
            game = initialGame;
            restoreSeat(initialGame);
            applyVisitorNameGate(initialGame);
            loading = false;
        } else {
            void refreshGame();
        }
        return () => {
            beginLoad();
        };
    });

    // Adapter is stable for a waiting-room mount; sync options capture it once.
    // svelte-ignore state_referenced_locally
    const syncWsConfig = adapter.wsConfig;

    const sync = useWaitingRoomSync<{ status?: string }>({
        gameId: () => gameId,
        wsConfig: syncWsConfig,
        // If joining started play, the next screen owns the participant socket.
        playerId: () => (startedDuringJoin || currentPlayerId === null ? undefined : String(currentPlayerId)),
        enabled: () => !loading && !unavailable,
        pollMode: () => 'waiting',
        fetchState: () => refreshGame(),
        onGameUpdate: data => {
            if (data?.status === 'CLOSED') unavailable = 'This room has closed.';
        },
        onGameStarted: () => triggerGameStartedOnce(),
        onConnectionChange: connected => {
            isConnected = connected;
            if (connected) connectionError = null;
        },
        onError: error => {
            connectionError = error.message;
        }
    });

    async function refreshGame() {
        if (unavailable) return;
        const seq = beginLoad();
        try {
            const data = await adapter.game.getGame(gameId);
            if (!isCurrentLoad(seq) || unavailable) return;
            if (data.status === 'CLOSED') {
                unavailable = 'This room has closed.';
                return;
            }
            if (!seat && !joinLoading) restoreSeat(data);
            const decision = decideRefreshActions(data.status, hasStarted);

            if (decision.shouldTriggerStart) {
                triggerGameStartedOnce();
                return;
            }

            if (decision.shouldUpdateGame) {
                game = data;
                loadError = null;
                if (isConnected) connectionError = null;
                if (!seat && !joinLoading) applyVisitorNameGate(data);
            }

            if (decision.shouldResetLatch) {
                hasStarted = false;
            }
        } catch (err) {
            if (isCurrentLoad(seq)) loadError = err instanceof Error ? err.message : 'Failed to load game';
        } finally {
            if (isCurrentLoad(seq)) loading = false;
        }
    }

    function firstOpenSlot(): number | null {
        const slots = game?.pendingConfiguration?.playerSlots ?? [];
        const openSlot = slots.find(s => {
            if (s.type !== 'Open') return false;
            return !game?.players?.some(p => p.slotIndex === s.slotIndex);
        });
        return openSlot?.slotIndex ?? null;
    }

    async function attemptJoin(name: string, slotIndex?: number) {
        if (joinLoading) return;
        joinError = null;
        joinLoading = true;
        startedDuringJoin = false;

        try {
            const targetSlot = slotIndex ?? firstOpenSlot();
            if (targetSlot === null || targetSlot === undefined) {
                joinError = joinMode === 'slots' ? 'Choose an open seat to join.' : 'This game has no open slots.';
                return;
            }

            const result = await adapter.game.joinGame(gameId, name, targetSlot);

            if (!result.success || !result.player) {
                joinError = result.error || 'Failed to join game';
                if (/already taken/i.test(joinError)) nameConfirmed = false;
                return;
            }

            const assigned = {
                playerId: result.player.slotIndex.toString(),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name,
                isCreator: false
            };
            adapter.storage.saveGameCreator(gameId, assigned);
            seat = assigned;
            playerName = assigned.playerName;
            nameConfirmed = true;

            if (result.gameStarted === true || startedDuringJoin) {
                startedDuringJoin = true;
                triggerGameStartedOnce();
                return;
            }

            await refreshGame();
        } catch (err) {
            joinError = err instanceof Error ? err.message : 'Failed to join game';
            if (/already taken/i.test(joinError)) nameConfirmed = false;
        } finally {
            joinLoading = false;
        }
    }

    function handleNameSubmit({ name }: { name: string }) {
        playerName = name;
        adapter.storage.savePlayerName(name);
        joinError = null;
        const duplicate = findDuplicatePlayerName(name, rosterNames(game));
        if (duplicate) {
            nameConfirmed = false;
            joinError = `Player name "${name.trim()}" is already taken`;
            return;
        }
        nameConfirmed = true;
    }

    function requestJoin() {
        const name = playerName.trim();
        if (!name) {
            joinError = 'Enter your name to join.';
            nameConfirmed = false;
            return;
        }
        const duplicate = findDuplicatePlayerName(name, rosterNames(game));
        if (duplicate) {
            joinError = `Player name "${name}" is already taken`;
            nameConfirmed = false;
            return;
        }
        void attemptJoin(name);
    }

    async function startGame() {
        if (starting) return;
        starting = true;
        startError = null;
        try {
            await adapter.game.startGame(gameId);
            triggerGameStartedOnce(false);
        } catch (err) {
            startError = formatStartGameError(err);
        } finally {
            starting = false;
        }
    }

    function requestStartAnyway() {
        if (adapter.copy.startAnywayConfirm) {
            confirmStartAnyway = true;
            return;
        }
        void startGame();
    }

    async function leaveGame() {
        try {
            if (currentPlayerId !== null) {
                await adapter.game.leaveGame(gameId, currentPlayerId);
            }
            adapter.storage.clearGameCreator();
            onGameLeft?.();
        } catch (error) {
            loadError = error instanceof Error ? error.message : 'Failed to leave game';
        }
    }

    async function switchSeat(slotIndex: number) {
        if (currentPlayerId === null || !adapter.game.moveSeat) return;
        joinError = null;
        try {
            await adapter.game.moveSeat(gameId, currentPlayerId, slotIndex);
            const stored = adapter.storage.loadGameCreator(gameId);
            if (stored) {
                const next = { ...stored, playerId: String(slotIndex), playerSlotIndex: slotIndex };
                adapter.storage.saveGameCreator(gameId, next);
                seat = next;
            }
            await refreshGame();
        } catch (error) {
            loadError = error instanceof Error ? error.message : 'Failed to switch seat';
        }
    }

    function seatAction(slotIndex: number): { label: string; disabled: boolean; run: () => void } | null {
        const info = slotInfoFor(slotIndex);
        if (!info.canJoin || info.type !== 'open') return null;
        if (isVisitor) {
            if (joinMode !== 'slots') return null;
            const role = adapter.slotLabel?.(slotIndex, game) ?? `Player ${slotIndex + 1}`;
            return {
                label: `Join as ${role}`,
                disabled: joinLoading || !nameConfirmed,
                run: () => {
                    const name = playerName.trim();
                    if (!name) {
                        joinError = 'Enter your name to join.';
                        nameConfirmed = false;
                        return;
                    }
                    const duplicate = findDuplicatePlayerName(name, rosterNames(game));
                    if (duplicate) {
                        joinError = `Player name "${name}" is already taken`;
                        nameConfirmed = false;
                        return;
                    }
                    void attemptJoin(name, slotIndex);
                }
            };
        }
        if (adapter.game.moveSeat) {
            return {
                label: 'Switch seat',
                disabled: joinLoading,
                run: () => void switchSeat(slotIndex)
            };
        }
        return null;
    }

    const joinButtonLabel = $derived(joinLoading ? 'Joining…' : 'Join game');
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room-container" data-testid="waiting-room">
        <LoadingState {loading} loadingText={adapter.copy.loadingText}>
            {#if unavailable}
                <p class="load-error" role="alert">{unavailable}</p>
                <Button variant="secondary" onclick={() => onGameLeft?.()}>Back to lobby</Button>
            {:else if loadError || connectionError}
                <p class="load-error" role="alert">
                    {loadError ?? connectionError}
                    <Button
                        variant="secondary"
                        size="sm"
                        onclick={() => (isConnected ? refreshGame() : sync.reconnect())}>Retry</Button
                    >
                </p>
            {/if}
            {#if !unavailable && isVisitor}
                <div class="join-container">
                    {#if !nameConfirmed}
                        <NameInput
                            value={playerName}
                            title={adapter.copy.joinTitle}
                            placeholder={adapter.copy.namePlaceholder}
                            buttonText="Continue"
                            loading={joinLoading}
                            error={joinError}
                            autofocus={true}
                            onsubmit={handleNameSubmit}
                        />
                    {:else}
                        <p class="join-as">Joining as <strong>{playerName}</strong></p>
                        <Button
                            variant="ghost"
                            size="sm"
                            onclick={() => {
                                nameConfirmed = false;
                                joinError = null;
                            }}
                            data-testid="change-join-name"
                        >
                            Change name
                        </Button>
                        {#if joinMode === 'slots'}
                            <p class="join-hint">Choose a seat to join.</p>
                        {/if}
                        {#if joinError}
                            <p class="load-error" role="alert">{joinError}</p>
                        {/if}
                        {#if joinMode === 'single'}
                            <Button
                                variant="primary"
                                size="lg"
                                disabled={joinLoading}
                                loading={joinLoading}
                                onclick={requestJoin}
                                data-testid="join-game-btn"
                            >
                                {joinButtonLabel}
                            </Button>
                        {/if}
                    {/if}
                </div>
            {/if}

            {#if chrome}
                <div class="waiting-chrome">{@render chrome()}</div>
            {/if}

            {#if game && !unavailable}
                <GameInfoHeader
                    {gameId}
                    roomCode={game.roomCode}
                    playerCount={activePlayersCount}
                    maxPlayers={totalActiveSlots}
                    {isConnected}
                    showGameId={false}
                />

                <p class="settings-line">{settingsLine.prefix}: {settingsLine.text}</p>

                {#if details}
                    {@render details(game)}
                {/if}

                {#if game.roomCode && currentPlayerId !== null}
                    <RoomInvitePanel
                        {gameId}
                        roomCode={game.roomCode}
                        shareTitle={adapter.copy.inviteShareTitle ?? 'Join my game'}
                    />
                {/if}

                <div class="players-section">
                    <h2>Players</h2>
                    <div class="player-slots">
                        {#each configuredSlots as slot (slot.slotIndex)}
                            {@const action = seatAction(slot.slotIndex)}
                            <div class="slot-col">
                                <PlayerSlotCard
                                    slotIndex={slot.slotIndex}
                                    slotInfo={slotInfoFor(slot.slotIndex)}
                                    slotLabel={index => adapter.slotLabel?.(index, game) ?? `Player ${index + 1}`}
                                    actionLabel={action?.label}
                                    actionDisabled={action?.disabled}
                                    onAction={action?.run}
                                />
                                {#if slotFooter}
                                    {@render slotFooter(slot.slotIndex, game)}
                                {/if}
                            </div>
                        {/each}
                    </div>
                </div>

                <WaitingRoomStatusMessage
                    {openSlotsCount}
                    {gameId}
                    waitingText={game?.rematchArrivedSlots !== undefined
                        ? (adapter.rematchWaitingText?.(game) ?? REMATCH_WAITING_TEXT)
                        : undefined}
                    autoStartHint={adapter.copy.autoStartHint}
                    waitingForHostText={adapter.copy.waitingForHostText}
                    {canStart}
                    showInviteLinkRow={false}
                />

                {#if playWindowSchedule && activePlayersCount === 1}
                    <PlayWindowBanner schedule={playWindowSchedule} variant="waiting" />
                {/if}

                {#if startError}
                    <p class="start-error" role="alert" data-testid="start-game-error">{startError}</p>
                {/if}

                <div class="action-buttons">
                    {#if canStart && openSlotsCount === 0}
                        <Button
                            variant="primary"
                            size="lg"
                            disabled={starting}
                            loading={starting}
                            onclick={startGame}
                            data-testid="start-game-btn"
                        >
                            {startError ? 'Retry start' : 'Start game'}
                        </Button>
                    {/if}
                    {#if canStart && openSlotsCount > 0 && canEarlyStart}
                        <div class="start-anyway-wrapper">
                            <Button
                                variant="success"
                                size="lg"
                                disabled={starting}
                                loading={starting}
                                onclick={requestStartAnyway}
                                data-testid="start-game-btn"
                            >
                                {startError ? 'Retry start' : earlyStartLabel}
                            </Button>
                            <p class="start-anyway-hint">{adapter.copy.startAnywayHint}</p>
                        </div>
                    {/if}
                    {#if currentPlayerId !== null}
                        <Button variant="danger" size="lg" onclick={leaveGame} data-testid="leave-game-btn"
                            >Leave game</Button
                        >
                    {:else}
                        <Button variant="secondary" size="lg" onclick={() => onGameLeft?.()}>Back to lobby</Button>
                    {/if}
                </div>
            {/if}
        </LoadingState>
    </div>
</div>

{#if adapter.copy.startAnywayConfirm}
    <ConfirmationModal
        isOpen={confirmStartAnyway}
        title={earlyStartLabel}
        message={adapter.copy.startAnywayConfirm}
        confirmText={earlyStartLabel}
        cancelText="Keep waiting"
        onconfirm={() => {
            confirmStartAnyway = false;
            void startGame();
        }}
        oncancel={() => (confirmStartAnyway = false)}
    />
{/if}

<style>
    .waiting-room-overlay {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        height: 100dvh;
        background: linear-gradient(135deg, rgba(0, 0, 0, 0.9), rgba(15, 23, 42, 0.95));
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        backdrop-filter: blur(5px);
        padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px)
            env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
        box-sizing: border-box;
    }

    .waiting-room-container {
        background: linear-gradient(145deg, var(--color-gray-800, #1e293b), var(--color-gray-700, #334155));
        border: 2px solid var(--border-medium);
        border-radius: 16px;
        padding: 1.5rem;
        width: 90%;
        max-width: 600px;
        max-height: min(90dvh, 100%);
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        color: var(--text-primary);
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
        box-sizing: border-box;
    }

    .load-error,
    .start-error {
        color: var(--text-error);
        font-size: 0.875rem;
        margin: 0 0 1rem 0;
        text-align: center;
    }

    .join-container {
        margin-bottom: 1rem;
        padding: 0.75rem;
        border: 1px solid rgba(148, 163, 184, 0.25);
        border-radius: 12px;
        background: rgba(2, 6, 23, 0.35);
        text-align: center;
    }

    .join-as,
    .join-hint {
        margin: 0 0 0.75rem;
        color: var(--text-secondary);
    }

    .settings-line {
        color: var(--text-tertiary);
        font-size: 0.875rem;
        margin: 0 0 1rem 0;
    }

    .players-section {
        margin-bottom: 1.25rem;
    }

    .players-section h2 {
        margin: 0 0 0.75rem 0;
        font-size: 1.3rem;
        color: var(--text-primary);
    }

    .player-slots {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 0.5rem;
    }

    .action-buttons {
        display: flex;
        justify-content: center;
        align-items: flex-start;
        gap: 1rem;
        flex-wrap: wrap;
        margin-top: 1rem;
    }

    .start-anyway-wrapper {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.375rem;
    }

    .start-anyway-hint {
        margin: 0;
        font-size: 0.75rem;
        color: var(--text-tertiary);
        text-align: center;
    }

    .waiting-chrome {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
    }

    .slot-col {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        min-width: 0;
    }

    @media (max-width: 640px) {
        .waiting-room-container {
            width: 95%;
            padding: 1.25rem;
        }

        .player-slots {
            grid-template-columns: 1fr;
        }

        .action-buttons {
            flex-direction: column;
            align-items: center;
        }

        .action-buttons :global(button) {
            width: 100%;
            max-width: 200px;
        }
    }
</style>
