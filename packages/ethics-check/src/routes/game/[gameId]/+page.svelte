<script lang="ts">
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import {
        playPath,
        LoadingState,
        Button,
        RematchActions,
        CollapsibleSidePanel,
        ConfirmationModal,
        GameInstructionsModal,
        useWaitingRoomSync,
        LOBBY_HOME_PATH
    } from 'shared-ui';
    import EthicsCheckWaitingRoom from '#lib/components/EthicsCheckWaitingRoom.svelte';
    import ActiveGameView from '#lib/components/ActiveGameView.svelte';
    import GameInfoPanel from '#lib/components/GameInfoPanel.svelte';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import type { EthicsGameState, GameRecord } from '#lib/game/types.js';

    const storage = createClientStorage({ prefix: 'echeck_' });

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);
    let loadedGameId: string | null = null;
    let wsConnected = $state(false);
    let sidePanelOpen = $state(false);
    let showInstructions = $state(false);
    let showQuitConfirm = $state(false);

    const gameId = $derived(page.params.gameId as string);
    const localPlayerName = $derived(
        mySlotIndex !== null ? (game?.players.find(p => p.slotIndex === mySlotIndex)?.name ?? undefined) : undefined
    );
    const isGameOver = $derived(phase === 'completed' || game?.ethicsState.phase === 'GAME_OVER');

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (phase === 'waiting') return 'waiting';
        if (phase === 'playing' || phase === 'completed') return 'playing';
        return 'none';
    }

    function applyGame(data: GameRecord) {
        game = data;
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

    function handleWsGameUpdate(
        raw: EthicsGameState & {
            status?: string;
            rematchGameId?: string;
            players?: GameRecord['players'];
            maxPlayers?: number;
            hostSlotIndex?: number;
        }
    ) {
        if (!raw || typeof raw !== 'object' || !('phase' in raw)) return;
        const { status, rematchGameId, players, maxPlayers, hostSlotIndex, ...ethicsState } = raw;
        if (!game) return;
        game = {
            ...game,
            ethicsState: ethicsState as EthicsGameState,
            status: (status as GameRecord['status']) ?? game.status,
            ...(players ? { players } : {}),
            ...(typeof maxPlayers === 'number' ? { maxPlayers } : {}),
            ...(typeof hostSlotIndex === 'number' ? { hostSlotIndex } : {}),
            ...(rematchGameId ? { rematchGameId } : {})
        };
        if (game.status === 'COMPLETED' || ethicsState.phase === 'GAME_OVER') {
            phase = 'completed';
        } else if (game.status === 'ACTIVE') {
            phase = 'playing';
        }
    }

    useWaitingRoomSync<
        EthicsGameState & {
            status?: string;
            rematchGameId?: string;
            players?: GameRecord['players'];
            maxPlayers?: number;
            hostSlotIndex?: number;
        }
    >({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => phase === 'playing' || phase === 'completed',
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

    async function loadGame(opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (!silent) {
            phase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(gameId);
            const slotHint = creator && typeof creator.playerSlotIndex === 'number' ? creator.playerSlotIndex : null;
            const api = new GameApiClient(gameId);
            const data = await api.getGameState(slotHint);

            if (creator && data.players.some(p => p.slotIndex === creator.playerSlotIndex && p.name)) {
                mySlotIndex = creator.playerSlotIndex;
            }

            applyGame(data);

            if (data.rematchGameId && mySlotIndex !== null && rematchArriveSentForGameId !== data.rematchGameId) {
                rematchArriveSentForGameId = data.rematchGameId;
                try {
                    const arrive = await new GameApiClient(data.gameId).arrive(mySlotIndex);
                    if (arrive.started) {
                        await goto(playPath(data.rematchGameId));
                    }
                } catch {
                    /* ignore */
                }
            }
        } catch (e) {
            if (!silent) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                phase = 'error';
            }
        }
    }

    $effect(() => {
        if (loadedGameId === gameId) return;
        loadedGameId = gameId;
        void loadGame();
    });

    async function handleRematch() {
        if (mySlotIndex === null || !game) return;
        rematchBusy = true;
        rematchError = null;
        try {
            const res = await new GameApiClient(game.gameId).rematch(mySlotIndex);
            storage.saveGameCreator(res.rematchGameId, {
                playerId: String(mySlotIndex),
                playerSlotIndex: mySlotIndex,
                playerName: game.players.find(p => p.slotIndex === mySlotIndex)?.name ?? ''
            });
            await goto(playPath(res.rematchGameId));
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Rematch failed';
        } finally {
            rematchBusy = false;
        }
    }

    function leaveGame() {
        showQuitConfirm = false;
        void goto(LOBBY_HOME_PATH);
    }
</script>

{#if phase === 'loading'}
    <LoadingState loading={true} loadingText="Loading Ethics Check…" />
{:else if phase === 'error'}
    <div class="error-wrap">
        <p>{error}</p>
        <Button variant="primary" onclick={() => goto(LOBBY_HOME_PATH)}>Back to lobby</Button>
    </div>
{:else if phase === 'waiting' && game}
    <EthicsCheckWaitingRoom
        {gameId}
        initialGame={game}
        onGameStarted={() => void loadGame({ silent: true })}
        onGameLeft={() => goto(LOBBY_HOME_PATH)}
    />
{:else if (phase === 'playing' || phase === 'completed') && game && mySlotIndex !== null}
    {@const g = game}
    {@const slot = mySlotIndex}
    <div class="game-interface" data-testid="game-interface">
        <CollapsibleSidePanel bind:open={sidePanelOpen} panelWidth="280px" mainClass="echeck-game-main">
            {#snippet panel()}
                <GameInfoPanel
                    game={g}
                    mySlotIndex={slot}
                    isConnected={wsConnected}
                    {isGameOver}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructions = true;
                    }}
                    onResign={() => {
                        sidePanelOpen = false;
                        showQuitConfirm = true;
                    }}
                    onLeave={() => goto(LOBBY_HOME_PATH)}
                />
            {/snippet}
            {#snippet main()}
                <ActiveGameView
                    game={g}
                    mySlot={slot}
                    onUpdated={updated => {
                        applyGame(updated);
                    }}
                />
                {#if phase === 'completed'}
                    <div class="rematch">
                        <RematchActions
                            hasRematch={!!g.rematchGameId}
                            {rematchBusy}
                            {rematchError}
                            onRematch={handleRematch}
                        />
                        <Button variant="secondary" onclick={() => goto(LOBBY_HOME_PATH)}>Back to lobby</Button>
                    </div>
                {/if}
            {/snippet}
        </CollapsibleSidePanel>
    </div>
{:else if (phase === 'playing' || phase === 'completed') && game}
    <div class="error-wrap">
        <p>Join this game from the lobby to play.</p>
        <Button variant="primary" onclick={() => goto(LOBBY_HOME_PATH)}>Back to lobby</Button>
    </div>
{/if}

{#if showInstructions}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Ethics Check"
        subtitle="Moral dilemmas · bluffing · jury votes"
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
        message="Return to the home page? The other players can keep playing."
        confirmText="Leave"
        onconfirm={leaveGame}
        oncancel={() => (showQuitConfirm = false)}
    />
{/if}

<style>
    .error-wrap,
    .rematch {
        max-width: 40rem;
        margin: 2rem auto;
        padding: 1rem;
        text-align: center;
    }

    .game-interface {
        width: 100%;
        height: 100dvh;
        overflow: hidden;
        background: var(--bg-page, #09090b);
    }

    .game-interface :global(.echeck-game-main) {
        overflow: auto;
        padding: 0;
    }

    @media (max-width: 1024px) {
        .game-interface :global(.echeck-game-main) {
            padding-top: calc(1rem + 44px + 0.5rem + env(safe-area-inset-top, 0px));
        }
    }
</style>
