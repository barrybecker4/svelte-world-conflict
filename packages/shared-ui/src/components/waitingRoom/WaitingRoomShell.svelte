<script lang="ts" generics="TPending extends PendingGameLike">
    import { onMount } from 'svelte';
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';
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
    import type { PendingGameLike, WaitingRoomAdapter } from '../../waitingRoom/types';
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
    }

    let { gameId, adapter, initialGame = null, onGameStarted, onGameLeft, playWindowSchedule }: Props = $props();

    const hostCanStartWithOpenSlots = $derived(adapter.hostCanStartWithOpenSlots !== false);

    let game = $state<TPending | null>(null);
    let loading = $state(true);
    let isConnected = $state(false);
    let currentPlayerId = $state<number | null>(null);
    let currentPlayerName = $state<string | null>(null);
    let isCreator = $state(false);
    const canStart = $derived(adapter.canStartGame ? adapter.canStartGame(game, currentPlayerId) : isCreator);
    let starting = $state(false);
    let startError = $state<string | null>(null);
    let loadError = $state<string | null>(null);
    let hasStarted = $state(false);
    let playerName = $state('');
    let joinLoading = $state(false);
    let joinError = $state<string | null>(null);
    let confirmStartAnyway = $state(false);

    function triggerGameStartedOnce(autoStarted = true) {
        if (hasStarted) return;
        hasStarted = true;
        onGameStarted?.({ gameId, autoStarted });
    }

    const settingsLine = $derived(adapter.settingsLine(game));
    const openSlotsCount = $derived(game ? countOpenSlots(game) : 0);
    const activePlayersCount = $derived(game ? countActivePlayers(game) : 0);
    const totalActiveSlots = $derived(game ? countTotalActiveSlots(game) : adapter.maxPlayers);

    const configuredSlots = $derived(
        [...(game?.pendingConfiguration?.playerSlots ?? [])].sort((a, b) => a.slotIndex - b.slotIndex)
    );

    function slotInfoFor(slotIndex: number) {
        return adapter.buildSlotInfo(game, slotIndex, {
            currentPlayerId,
            currentPlayerName
        });
    }

    onMount(async () => {
        if (initialGame) {
            game = initialGame;
        }

        const creatorInfo = adapter.storage.loadGameCreator(gameId);
        const storedName = adapter.storage.loadPlayerName();
        currentPlayerName = creatorInfo?.playerName ?? storedName;
        playerName = creatorInfo?.playerName ?? storedName ?? '';
        if (creatorInfo) {
            currentPlayerId = creatorInfo.playerSlotIndex;
            isCreator = creatorInfo.isCreator;
        }

        await refreshGame();

        if (currentPlayerId === null && playerName && (adapter.autoJoinWithStoredName ?? true)) {
            await attemptJoin(playerName);
        }
    });

    // Adapter is stable for a waiting-room mount; sync options capture it once.
    // svelte-ignore state_referenced_locally
    const syncWsConfig = adapter.wsConfig;

    useWaitingRoomSync({
        gameId: () => gameId,
        wsConfig: syncWsConfig,
        playerId: () => (currentPlayerId !== null ? String(currentPlayerId) : undefined),
        enabled: () => true,
        pollMode: () => 'waiting',
        fetchState: () => refreshGame(),
        onGameStarted: () => triggerGameStartedOnce(),
        onConnectionChange: connected => {
            isConnected = connected;
        }
    });

    async function refreshGame() {
        try {
            const data = await adapter.game.getGame(gameId);
            const decision = decideRefreshActions(data.status, hasStarted);

            if (decision.shouldTriggerStart) {
                triggerGameStartedOnce();
                return;
            }

            if (decision.shouldUpdateGame) {
                game = data;
                loadError = null;
            }

            if (decision.shouldResetLatch) {
                hasStarted = false;
            }
        } catch (err) {
            loadError = err instanceof Error ? err.message : 'Failed to load game';
        } finally {
            loading = false;
        }
    }

    async function attemptJoin(name: string) {
        if (joinLoading) return;
        joinError = null;
        joinLoading = true;

        try {
            const slots = game?.pendingConfiguration?.playerSlots ?? [];
            const openSlot = slots.find(s => {
                if (s.type !== 'Open') return false;
                return !game?.players?.some(p => p.slotIndex === s.slotIndex);
            });

            if (!openSlot) {
                joinError = 'This game has no open slots.';
                return;
            }

            const result = await adapter.game.joinGame(gameId, name);

            if (!result.success || !result.player) {
                joinError = result.error || 'Failed to join game';
                return;
            }

            currentPlayerId = result.player.slotIndex;
            currentPlayerName = result.player.name;
            playerName = result.player.name;
            isCreator = false;
            adapter.storage.saveGameCreator(gameId, {
                playerId: result.player.slotIndex.toString(),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name,
                isCreator: false
            });

            if (result.gameStarted === true) {
                triggerGameStartedOnce();
                return;
            }

            await refreshGame();
        } catch (err) {
            joinError = err instanceof Error ? err.message : 'Failed to join game';
        } finally {
            joinLoading = false;
        }
    }

    function handleNameSubmit({ name }: { name: string }) {
        playerName = name;
        adapter.storage.savePlayerName(name);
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
        if (currentPlayerId !== null) {
            await adapter.game.leaveGame(gameId, currentPlayerId);
        }
        adapter.storage.clearGameCreator();
        onGameLeft?.();
    }
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room-container" data-testid="waiting-room">
        <LoadingState {loading} loadingText={adapter.copy.loadingText}>
            {#if loadError}
                <p class="load-error" role="alert">{loadError}</p>
            {/if}
            {#if currentPlayerId === null}
                <div class="join-container">
                    <NameInput
                        value={playerName}
                        title={adapter.copy.joinTitle}
                        placeholder={adapter.copy.namePlaceholder}
                        buttonText={joinLoading ? 'Joining...' : 'Join'}
                        loading={joinLoading}
                        error={joinError}
                        autofocus={true}
                        onsubmit={handleNameSubmit}
                    />
                </div>
            {/if}

            {#if game}
                <GameInfoHeader
                    {gameId}
                    playerCount={activePlayersCount}
                    maxPlayers={totalActiveSlots}
                    {isConnected}
                    showGameId={!game.roomCode}
                />

                <p class="settings-line">{settingsLine.prefix}: {settingsLine.text}</p>

                {#if game.roomCode}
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
                            <PlayerSlotCard
                                slotIndex={slot.slotIndex}
                                slotInfo={slotInfoFor(slot.slotIndex)}
                                slotLabel={index => adapter.slotLabel?.(index, game) ?? `Player ${index + 1}`}
                            />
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
                    showInviteLinkRow={!game.roomCode}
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
                            {startError ? 'Retry start' : adapter.copy.startLabel}
                        </Button>
                    {/if}
                    {#if canStart && openSlotsCount > 0 && hostCanStartWithOpenSlots}
                        <div class="start-anyway-wrapper">
                            <Button
                                variant="success"
                                size="lg"
                                disabled={starting}
                                loading={starting}
                                onclick={requestStartAnyway}
                                data-testid="start-game-btn"
                            >
                                {startError ? 'Retry start' : adapter.copy.startAnywayLabel}
                            </Button>
                            <p class="start-anyway-hint">{adapter.copy.startAnywayHint}</p>
                        </div>
                    {/if}
                    {#if currentPlayerId !== null}
                        <Button variant="danger" size="lg" onclick={leaveGame}>{adapter.copy.leaveLabel}</Button>
                    {:else}
                        <Button variant="secondary" size="lg" onclick={() => onGameLeft?.()}>Back</Button>
                    {/if}
                </div>
            {/if}
        </LoadingState>
    </div>
</div>

{#if adapter.copy.startAnywayConfirm}
    <ConfirmationModal
        isOpen={confirmStartAnyway}
        title={adapter.copy.startAnywayLabel}
        message={adapter.copy.startAnywayConfirm}
        confirmText={adapter.copy.startAnywayLabel}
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
        background: linear-gradient(135deg, rgba(0, 0, 0, 0.9), rgba(15, 23, 42, 0.95));
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        backdrop-filter: blur(5px);
    }

    .waiting-room-container {
        background: linear-gradient(145deg, var(--color-gray-800, #1e293b), var(--color-gray-700, #334155));
        border: 2px solid var(--border-medium);
        border-radius: 16px;
        padding: 1.5rem;
        width: 90%;
        max-width: 600px;
        max-height: 90vh;
        overflow-y: auto;
        color: var(--text-primary);
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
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
