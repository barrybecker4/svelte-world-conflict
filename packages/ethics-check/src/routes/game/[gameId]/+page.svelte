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
    import GameSummaryDialog from '#lib/components/GameSummaryDialog.svelte';
    import MobilePlayStatus from '#lib/components/MobilePlayStatus.svelte';
    import { audioSystem, playSoundSafe } from '#lib/client/audio/index.js';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { gameOverFanfare } from '#lib/game/gameSummary.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import type { GameRecord } from '#lib/game/types.js';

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
    let showGameSummary = $state(false);
    let announcedGameOverId = $state<string | null>(null);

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
        } else if (data.status === 'ACTIVE') {
            phase = 'playing';
        } else if (data.status === 'COMPLETED') {
            phase = 'completed';
        }
        announceGameOver(data);
    }

    function announceGameOver(data: GameRecord) {
        const over = data.status === 'COMPLETED' || data.ethicsState.phase === 'GAME_OVER';
        if (!over) {
            showGameSummary = false;
            announcedGameOverId = null;
            return;
        }
        if (announcedGameOverId === data.gameId) return;
        announcedGameOverId = data.gameId;
        showGameSummary = true;
        const fanfare = gameOverFanfare(data, mySlotIndex);
        if (!fanfare) return;
        void audioSystem.initializeAudio().then(() => playSoundSafe(audioSystem, fanfare));
    }

    function handleWsGameUpdate() {
        if (!game) return;
        void loadGame({ silent: true });
    }

    useWaitingRoomSync({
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

    $effect(() => {
        if (phase !== 'playing' || !game || game.status !== 'ACTIVE') return;
        const endsAt = game.ethicsState.phaseEndsAt;
        if (!Number.isFinite(endsAt) || endsAt <= 0) return;
        let cancelled = false;
        const remaining = endsAt - Date.now();
        const delay = remaining > 0 ? remaining + 80 : 300;
        const timer = setTimeout(() => {
            if (!cancelled) void loadGame({ silent: true });
        }, delay);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    });

    async function loadGame(opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (!silent) {
            phase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(gameId);
            const slotHint =
                mySlotIndex ??
                (creator && typeof creator.playerSlotIndex === 'number' ? creator.playerSlotIndex : null);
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
            if (rematchError) showGameSummary = true;
        }
    }

    async function leaveGame() {
        showQuitConfirm = false;
        if (mySlotIndex !== null && game?.status === 'ACTIVE') {
            try {
                await new GameApiClient(gameId).leave(mySlotIndex);
            } catch {
                /* still leave locally if the server reject; seat may already be empty */
            }
        }
        await goto('/');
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
                    onShowSummary={() => {
                        sidePanelOpen = false;
                        showGameSummary = true;
                    }}
                    onResign={() => {
                        sidePanelOpen = false;
                        showQuitConfirm = true;
                    }}
                    onLeave={() => goto('/')}
                />
            {/snippet}
            {#snippet main()}
                <div class="play-shell">
                    <MobilePlayStatus game={g} {isGameOver} />
                    <div class="play-main">
                        <ActiveGameView
                            game={g}
                            mySlot={slot}
                            onUpdated={updated => {
                                applyGame(updated);
                            }}
                            onShowSummary={() => (showGameSummary = true)}
                        >
                            {#snippet footer()}
                                {#if phase === 'completed'}
                                    <div class="rematch">
                                        <RematchActions
                                            hasRematch={!!g.rematchGameId}
                                            {rematchBusy}
                                            {rematchError}
                                            onRematch={handleRematch}
                                        />
                                        <Button variant="secondary" onclick={() => goto(LOBBY_HOME_PATH)}
                                            >Back to lobby</Button
                                        >
                                    </div>
                                {/if}
                            {/snippet}
                        </ActiveGameView>
                    </div>
                </div>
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
        subtitle="Moral dilemmas · bluffing · jury votes or AI judge"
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
        message="Leave the match? Remaining players keep playing. If only one player would remain, the game ends."
        confirmText="Leave"
        onconfirm={leaveGame}
        oncancel={() => (showQuitConfirm = false)}
    />
{/if}

{#if showGameSummary && game && mySlotIndex !== null}
    <GameSummaryDialog
        open={showGameSummary}
        {game}
        mySlot={mySlotIndex}
        {rematchBusy}
        {rematchError}
        onclose={() => (showGameSummary = false)}
        onRematch={handleRematch}
        onJoinRematch={handleRematch}
        onHome={() => goto('/')}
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
        display: flex;
        flex-direction: column;
        overflow: hidden;
        padding: 0;
        min-height: 0;
    }

    .play-shell {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        height: 100%;
        width: 100%;
    }

    .play-main {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }

    @media (max-width: 1024px) {
        .game-interface :global(.echeck-game-main) {
            /* Persistent hamburger clearance — does not scroll away */
            padding-top: calc(1rem + 44px + 0.5rem + env(safe-area-inset-top, 0px));
        }
    }

    @media (min-width: 1025px) {
        .game-interface :global(.echeck-game-main) {
            overflow: auto;
        }

        .play-main {
            overflow: visible;
            flex: none;
            min-height: 100%;
        }

        .play-shell {
            height: auto;
            min-height: 100%;
            flex: none;
        }
    }
</style>
