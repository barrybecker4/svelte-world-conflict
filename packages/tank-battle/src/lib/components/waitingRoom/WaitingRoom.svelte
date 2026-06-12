<script lang="ts">
    import { onMount, onDestroy, createEventDispatcher } from 'svelte';
    import {
        Button,
        GameInfoHeader,
        LoadingState,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        countOpenSlots,
        countActivePlayers,
        countTotalActiveSlots,
        getSlotInfoFromGame
    } from 'shared-ui';
    import type { PendingGameData } from '$lib/game/entities/gameTypes';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { getWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
    import { loadGameCreator, clearGameCreator } from '$lib/client/stores/clientStorage';
    import { MAP_DEFINITIONS } from '$lib/game/maps';
    import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { getPlayerColor } from '$lib/game/constants/playerConfigs';

    const dispatch = createEventDispatcher();

    interface Props {
        gameId: string;
        initialGame: PendingGameData | null;
    }

    let { gameId, initialGame = null }: Props = $props();

    let game = $state<PendingGameData | null>(null);
    let loading = $state(true);
    let isConnected = $state(false);
    let currentPlayerId = $state<number | null>(null);
    let isCreator = $state(false);
    let pollInterval: ReturnType<typeof setInterval> | null = null;
    let starting = $state(false);

    const wsClient = getWebSocketClient();

    const mapName = $derived(
        MAP_DEFINITIONS.find(m => m.id === game?.pendingConfiguration?.settings?.mapId)?.name ?? 'Arena'
    );

    const openSlotsCount = $derived(game ? countOpenSlots(game) : 0);
    const activePlayersCount = $derived(game ? countActivePlayers(game) : 0);
    const totalActiveSlots = $derived(
        game ? countTotalActiveSlots(game) : TANK_BATTLE_CONSTANTS.MAX_PLAYERS
    );

    const configuredSlots = $derived(
        [...(game?.pendingConfiguration?.playerSlots ?? [])].sort((a, b) => a.slotIndex - b.slotIndex)
    );

    function buildSlotInfo(slotIndex: number) {
        const slotInfo = getSlotInfoFromGame(game, slotIndex, {
            currentPlayerId,
            getPlayerColor,
            maxPlayers: TANK_BATTLE_CONSTANTS.MAX_PLAYERS
        });

        if (slotInfo.type === 'open') {
            slotInfo.name = 'Waiting...';
        }

        return {
            ...slotInfo,
            color: slotInfo.color ?? getPlayerColor(slotIndex)
        };
    }

    onMount(async () => {
        if (initialGame) {
            game = initialGame;
        }

        const creatorInfo = loadGameCreator(gameId);
        if (creatorInfo) {
            currentPlayerId = creatorInfo.playerSlotIndex;
            isCreator = creatorInfo.isCreator;
        }

        try {
            await wsClient.connect(gameId);
            isConnected = true;
            wsClient.on('gameStarted', () => dispatch('gameStarted', { gameId }));
            wsClient.on('playerJoined', () => refreshGame());
            wsClient.on('playerLeft', () => refreshGame());
        } catch {
            // polling fallback
        }

        await refreshGame();
        pollInterval = setInterval(refreshGame, 2000);
    });

    onDestroy(() => {
        if (pollInterval) clearInterval(pollInterval);
        wsClient.disconnect();
    });

    async function refreshGame() {
        const data = (await GameApiClient.getGame(gameId)) as { status: string } & PendingGameData;
        if (data.status !== 'PENDING') {
            dispatch('gameStarted', { gameId });
            return;
        }
        game = data;
        loading = false;
    }

    async function startGame() {
        starting = true;
        try {
            await GameApiClient.startGame(gameId);
            dispatch('gameStarted', { gameId });
        } finally {
            starting = false;
        }
    }

    async function leaveGame() {
        if (currentPlayerId !== null) {
            await GameApiClient.leaveGame(gameId, currentPlayerId);
        }
        clearGameCreator(gameId);
        dispatch('gameLeft');
    }
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room-container" data-testid="waiting-room">
        <LoadingState {loading} loadingText="Loading arena...">
            {#if game}
                <GameInfoHeader
                    {gameId}
                    playerCount={activePlayersCount}
                    maxPlayers={totalActiveSlots}
                    {isConnected}
                />

                <p class="map-info">Map: {mapName}</p>

                <div class="players-section">
                    <h2>Players</h2>
                    <div class="player-slots">
                        {#each configuredSlots as slot (slot.slotIndex)}
                            <PlayerSlotCard slotIndex={slot.slotIndex} slotInfo={buildSlotInfo(slot.slotIndex)} />
                        {/each}
                    </div>
                </div>

                <WaitingRoomStatusMessage {openSlotsCount} {gameId} />

                <div class="action-buttons">
                    {#if isCreator}
                        <Button
                            variant="primary"
                            size="lg"
                            disabled={starting}
                            loading={starting}
                            onclick={startGame}
                        >
                            Start Battle
                        </Button>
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
        gap: 1rem;
    }

    .action-buttons {
        display: flex;
        justify-content: center;
        gap: 1rem;
        flex-wrap: wrap;
        margin-top: 1rem;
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
