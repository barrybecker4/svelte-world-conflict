<script lang="ts">
    import { onMount } from 'svelte';
    import {
        Button,
        GameInfoHeader,
        LoadingState,
        NameInput,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        countOpenSlots,
        countActivePlayers,
        countTotalActiveSlots,
        useWaitingRoomSync
    } from 'shared-ui';
    import type { PendingGameData } from '$lib/game/entities/gameTypes';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import {
        loadGameCreator,
        clearGameCreator,
        loadPlayerName,
        saveGameCreator,
        savePlayerName
    } from '$lib/client/stores/clientStorage';
    import { buildWaitingRoomSlotInfo } from '$lib/client/waitingRoom/slotInfo';
    import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { getPlayerColor } from '$lib/game/constants/playerConfigs';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

    interface Props {
        gameId: string;
        initialGame: PendingGameData | null;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    let game = $state<PendingGameData | null>(null);
    let loading = $state(true);
    let isConnected = $state(false);
    let currentPlayerId = $state<number | null>(null);
    let currentPlayerName = $state<string | null>(null);
    let isCreator = $state(false);
    let starting = $state(false);
    let loadError = $state<string | null>(null);
    let hasStarted = $state(false);
    let playerName = $state('');
    let joinLoading = $state(false);
    let joinError = $state<string | null>(null);

    const cfg = SPACE_WAR_CONSTANTS.CONFIG;

    function triggerGameStartedOnce() {
        if (hasStarted) return;
        hasStarted = true;
        onGameStarted?.({ gameId });
    }

    const settingsSummary = $derived(() => {
        const s = game?.pendingConfiguration?.settings;
        if (!s) return 'Default world';
        return `${s.planetCount ?? cfg.PLANET_COUNT.default} planets · ${s.worldWidth ?? cfg.WORLD_WIDTH.default}×${s.worldHeight ?? cfg.WORLD_HEIGHT.default} · ${s.matchMinutes ?? cfg.MATCH_MINUTES.default} min`;
    });

    const openSlotsCount = $derived(game ? countOpenSlots(game) : 0);
    const activePlayersCount = $derived(game ? countActivePlayers(game) : 0);
    const totalActiveSlots = $derived(game ? countTotalActiveSlots(game) : SPACE_WAR_CONSTANTS.MAX_PLAYERS);

    const configuredSlots = $derived(
        [...(game?.pendingConfiguration?.playerSlots ?? [])].sort((a, b) => a.slotIndex - b.slotIndex)
    );

    function slotInfoFor(slotIndex: number) {
        return buildWaitingRoomSlotInfo(game, slotIndex, {
            currentPlayerId,
            currentPlayerName,
            getPlayerColor,
            maxPlayers: SPACE_WAR_CONSTANTS.MAX_PLAYERS
        });
    }

    onMount(async () => {
        if (initialGame) {
            game = initialGame;
        }

        const creatorInfo = loadGameCreator(gameId);
        const storedName = loadPlayerName();
        currentPlayerName = creatorInfo?.playerName ?? storedName;
        playerName = creatorInfo?.playerName ?? storedName ?? '';
        if (creatorInfo) {
            currentPlayerId = creatorInfo.playerSlotIndex;
            isCreator = creatorInfo.isCreator;
        }

        await refreshGame();

        // Invite / deep-link visitors land here without a stored seat — claim an open slot.
        if (currentPlayerId === null && playerName) {
            await attemptJoin(playerName);
        }
    });

    useWaitingRoomSync({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (currentPlayerId !== null ? String(currentPlayerId) : undefined),
        enabled: () => true,
        pollMode: () => 'waiting',
        waitingPollMs: SPACE_WAR_CONSTANTS.WAITING_ROOM_POLL_INTERVAL_MS,
        fetchState: () => refreshGame(),
        onGameStarted: () => triggerGameStartedOnce(),
        onConnectionChange: connected => {
            isConnected = connected;
        }
    });

    async function refreshGame() {
        try {
            const data = (await GameApiClient.getGame(gameId)) as { status: string } & PendingGameData;
            if (data.status !== 'PENDING') {
                triggerGameStartedOnce();
                return;
            }
            game = data;
            loadError = null;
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

            const result = (await GameApiClient.joinGame(gameId, name)) as {
                success?: boolean;
                player?: { slotIndex: number; name: string };
                gameStarted?: boolean;
                error?: string;
            };

            if (!result.success || !result.player) {
                joinError = result.error || 'Failed to join game';
                return;
            }

            currentPlayerId = result.player.slotIndex;
            currentPlayerName = result.player.name;
            playerName = result.player.name;
            isCreator = false;
            saveGameCreator(gameId, {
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
        savePlayerName(name);
        void attemptJoin(name);
    }

    async function startGame() {
        starting = true;
        try {
            await GameApiClient.startGame(gameId);
            triggerGameStartedOnce();
        } finally {
            starting = false;
        }
    }

    async function leaveGame() {
        if (currentPlayerId !== null) {
            await GameApiClient.leaveGame(gameId, currentPlayerId);
        }
        clearGameCreator();
        onGameLeft?.();
    }
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room-container" data-testid="waiting-room">
        <LoadingState {loading} loadingText="Loading arena...">
            {#if loadError}
                <p class="load-error" role="alert">{loadError}</p>
            {/if}
            {#if currentPlayerId === null}
                <div class="join-container">
                    <NameInput
                        value={playerName}
                        title="Join this game"
                        placeholder="Pilot name..."
                        buttonText={joinLoading ? 'Joining...' : 'Join'}
                        loading={joinLoading}
                        error={joinError}
                        autofocus={true}
                        onsubmit={handleNameSubmit}
                    />
                </div>
            {/if}

            {#if game}
                <GameInfoHeader {gameId} playerCount={activePlayersCount} maxPlayers={totalActiveSlots} {isConnected} />

                <p class="map-info">World: {settingsSummary()}</p>

                <div class="players-section">
                    <h2>Players</h2>
                    <div class="player-slots">
                        {#each configuredSlots as slot (slot.slotIndex)}
                            <PlayerSlotCard slotIndex={slot.slotIndex} slotInfo={slotInfoFor(slot.slotIndex)} />
                        {/each}
                    </div>
                </div>

                <WaitingRoomStatusMessage {openSlotsCount} {gameId} />

                <div class="action-buttons">
                    {#if isCreator && openSlotsCount === 0}
                        <Button variant="primary" size="lg" disabled={starting} loading={starting} onclick={startGame}>
                            Start Battle
                        </Button>
                    {/if}
                    {#if isCreator && openSlotsCount > 0}
                        <div class="start-anyway-wrapper">
                            <Button
                                variant="success"
                                size="lg"
                                disabled={starting}
                                loading={starting}
                                onclick={startGame}
                                data-testid="start-game-btn"
                            >
                                Start Anyway
                            </Button>
                            <p class="start-anyway-hint">Empty slots will be filled with medium AI</p>
                        </div>
                    {/if}
                    <Button variant="danger" size="lg" onclick={leaveGame}>Leave</Button>
                </div>
            {/if}
        </LoadingState>
    </div>
</div>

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

    .load-error {
        color: var(--text-error);
        font-size: 0.875rem;
        margin: 0 0 1rem 0;
    }

    .join-container {
        margin-bottom: 1rem;
        padding: 0.75rem;
        border: 1px solid rgba(148, 163, 184, 0.25);
        border-radius: 12px;
        background: rgba(2, 6, 23, 0.35);
    }

    .map-info {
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
