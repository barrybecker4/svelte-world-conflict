<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        GameInfoHeader,
        NameInput,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        ConfirmationModal,
        GameInstructionsModal,
        useWaitingRoomSync
    } from 'shared-ui';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import { VERSION } from '$lib/version';
    import { GAME_INSTRUCTIONS_SUBTITLE, GAME_TITLE } from '$lib/config/gameBranding';
    import LegalFooter from '$lib/components/shared/LegalFooter.svelte';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { GameRecord } from '$lib/game/types';
    import MatchwiseBoard from '$lib/components/MatchwiseBoard.svelte';
    import Scoreboard from '$lib/components/Scoreboard.svelte';
    import { getWaitingRoomSlotInfo } from '$lib/client/waitingRoomSlotInfo';
    import { resolveGameLoad, type GameUiPhase } from '$lib/client/resolveGameLoad';
    import { findPlayerSlotByName } from 'multiplayer-framework/shared';
    import {
        canClaimMatches,
        joinMatchwiseGame
    } from '$lib/client/playerSession';
    import { getErrorMessage } from '$lib/errorMessage';
    import { getVisibleCards, isPracticeGame } from '$lib/game/logic';

    const storage = createClientStorage({ prefix: 'matchwise_' });

    type Phase = GameUiPhase;

    let uiPhase = $state<Phase>('loading');
    let game = $state<GameRecord | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let myPlayerName = $state<string | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let claimError = $state<string | null>(null);
    let selectedIds = $state<string[]>([]);
    let claiming = $state(false);
    let starting = $state(false);

    let showQuitConfirm = $state(false);
    let showInstructionsModal = $state(false);
    let joining = $state(false);
    let joinError = $state<string | null>(null);

    const gameId = $derived($page.params.gameId as string);
    const isHost = $derived(game != null && mySlotIndex !== null && mySlotIndex === game.hostSlotIndex);
    const joinedCount = $derived(game?.players.filter(p => p.name).length ?? 0);
    const visibleCards = $derived(game ? getVisibleCards(game.matchwise) : []);
    const canClaim = $derived(game && mySlotIndex !== null ? canClaimMatches(game, mySlotIndex) : false);
    const practice = $derived(game ? isPracticeGame(game) : false);
    const deckRemaining = $derived(game?.matchwise.deckCardIds.length ?? 0);

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (uiPhase === 'waiting') return 'waiting';
        if (uiPhase === 'playing') return 'playing';
        return 'none';
    }

    useWaitingRoomSync({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => uiPhase === 'waiting' || uiPhase === 'playing',
        pollMode: syncPollMode,
        fetchState: () => loadGame({ silent: true }),
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

    async function handleJoinFromDeepLink(name: string) {
        storage.savePlayerName(name);
        joining = true;
        joinError = null;
        try {
            const result = await joinMatchwiseGame(storage, gameId, name.trim());
            mySlotIndex = result.player.slotIndex;
            myPlayerName = result.player.name;
            await loadGame({ silent: true });
        } catch (e) {
            joinError = getErrorMessage(e) || 'Failed to join';
        } finally {
            joining = false;
        }
    }

    async function loadGame(opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (!silent) {
            uiPhase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(gameId);
            const playerName = creator?.playerName ?? storage.loadPlayerName();
            myPlayerName = playerName;
            let slot = creator?.playerSlotIndex ?? null;
            const api = new GameApiClient(gameId);
            const data = await api.getGameState(slot ?? 0);
            const resolved = resolveGameLoad({
                data,
                slotIndex: slot,
                currentUiPhase: uiPhase,
                silent
            });

            if (resolved.kind === 'skip') return;
            if (resolved.kind === 'error') {
                error = resolved.message;
                uiPhase = 'error';
                return;
            }

            if (resolved.game.status === 'PENDING' && playerName) {
                const slotByName = findPlayerSlotByName(resolved.game.players, playerName);
                if (slotByName !== null) slot = slotByName;
            }

            game = resolved.game;
            mySlotIndex = slot;
            uiPhase = resolved.uiPhase;
            if (resolved.game.status === 'COMPLETED') {
                selectedIds = [];
            }
        } catch (e) {
            if (!silent) {
                error = getErrorMessage(e) || 'Failed to load game';
                uiPhase = 'error';
            }
        }
    }

    async function handleHostStart() {
        if (!game || mySlotIndex === null) return;
        starting = true;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.start(mySlotIndex);
            game = result.game;
            uiPhase = 'playing';
        } catch (e) {
            error = getErrorMessage(e) || 'Failed to start';
        } finally {
            starting = false;
        }
    }

    function toggleCard(cardId: string) {
        if (!canClaim || claiming) return;
        claimError = null;
        if (selectedIds.includes(cardId)) {
            selectedIds = selectedIds.filter(id => id !== cardId);
            return;
        }
        if (selectedIds.length >= 3) return;
        selectedIds = [...selectedIds, cardId];
        if (selectedIds.length === 3) {
            void submitClaim([...selectedIds]);
        }
    }

    async function submitClaim(cardIds: string[]) {
        if (!game || mySlotIndex === null || claiming) return;
        claiming = true;
        claimError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.claim({ playerSlotIndex: mySlotIndex, cardIds });
            if (result.game) game = result.game;
            if (!result.ok) {
                claimError = result.reason ?? 'Not a match';
            }
            selectedIds = [];
            if (game?.status === 'COMPLETED') {
                uiPhase = 'completed';
            }
        } catch (e) {
            claimError = getErrorMessage(e) || 'Claim failed';
            selectedIds = [];
            await loadGame({ silent: true });
        } finally {
            claiming = false;
        }
    }

    onMount(() => {
        loadGame();
    });
</script>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={GAME_TITLE}
        subtitle={GAME_INSTRUCTIONS_SUBTITLE}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    >
        {#snippet legalFooter()}
            <LegalFooter />
        {/snippet}
    </GameInstructionsModal>
{/if}

{#if showQuitConfirm}
    <ConfirmationModal
        isOpen={showQuitConfirm}
        title="Leave game?"
        message="Return to the home page?"
        confirmText="Leave"
        onconfirm={() => goto('/')}
        oncancel={() => (showQuitConfirm = false)}
    />
{/if}

{#if (uiPhase === 'playing' || uiPhase === 'completed') && game}
    <div class="game-interface" data-testid="game-interface">
        <header class="play-header">
            <GameInfoHeader
                gameId={game.gameId}
                playerCount={joinedCount}
                maxPlayers={game.maxPlayers}
                isConnected={wsConnected}
            />
            <p class="deck-count">{deckRemaining} cards left in deck</p>
        </header>

        <div class="play-layout">
            <aside class="sidebar">
                <Scoreboard
                    players={game.players}
                    scores={game.matchwise.scores}
                    lastScorerSlot={game.matchwise.lastScorerSlot}
                    {practice}
                />
            </aside>

            <main class="board-area">
                <MatchwiseBoard
                    cards={visibleCards}
                    {selectedIds}
                    disabled={!canClaim || claiming || uiPhase === 'completed'}
                    ontoggle={toggleCard}
                />
                {#if claimError}
                    <p class="claim-error" role="alert">{claimError}</p>
                {/if}
                {#if uiPhase === 'completed'}
                    <div class="game-over" data-testid="game-over">
                        <h2>Game over</h2>
                        {#if game.matchwise.winnerSlots && game.matchwise.winnerSlots.length > 0}
                            <p>
                                Winner{game.matchwise.winnerSlots.length > 1 ? 's' : ''}:
                                {game.matchwise.winnerSlots
                                    .map(s => game!.players.find(p => p.slotIndex === s)?.name)
                                    .filter(Boolean)
                                    .join(', ')}
                            </p>
                        {:else}
                            <p>No matches left on the board.</p>
                        {/if}
                    </div>
                {/if}
            </main>
        </div>

        <footer class="footer-actions">
            <Button variant="ghost" onclick={() => (showInstructionsModal = true)}>Help</Button>
            <Button variant="ghost" onclick={() => (showQuitConfirm = true)}>Quit</Button>
        </footer>
    </div>
{:else}
    <div class="game-page">
        {#if uiPhase === 'loading'}
            <LoadingState loading={true} loadingText="Loading game..." />
        {:else if uiPhase === 'error'}
            <div class="error-panel">
                <p>{error}</p>
                <Button variant="primary" onclick={() => goto('/')}>Home</Button>
            </div>
        {:else if uiPhase === 'waiting' && game}
            <div data-testid="waiting-room">
                <GameInfoHeader
                    gameId={game.gameId}
                    playerCount={joinedCount}
                    maxPlayers={game.maxPlayers}
                    isConnected={wsConnected}
                />
                <WaitingRoomStatusMessage
                    openSlotsCount={game.maxPlayers - joinedCount}
                    gameId={game.gameId}
                    waitingText="The game starts when all seats are filled, or the host can start early."
                />
                {#if mySlotIndex === null && joinedCount < game.maxPlayers}
                    <NameInput
                        title="Join this game"
                        buttonText="Join game"
                        initialName={storage.loadPlayerName() ?? ''}
                        loading={joining}
                        error={joinError}
                        onsubmit={({ name }) => handleJoinFromDeepLink(name)}
                    />
                {/if}
                <div class="slots">
                    {#each Array.from({ length: game.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
                        <PlayerSlotCard
                            {slotIndex}
                            slotInfo={getWaitingRoomSlotInfo(game, slotIndex, mySlotIndex, myPlayerName)}
                        />
                    {/each}
                </div>
                {#if isHost}
                    <div class="host-actions">
                        <Button variant="primary" onclick={handleHostStart} disabled={starting || joinedCount < 1}>
                            {starting ? 'Starting…' : 'Start game'}
                        </Button>
                    </div>
                {/if}
                <div class="footer-actions">
                    <Button variant="ghost" onclick={() => (showInstructionsModal = true)}>Help</Button>
                    <Button variant="ghost" onclick={() => (showQuitConfirm = true)}>Quit</Button>
                </div>
            </div>
        {/if}
    </div>
{/if}

<style>
    .game-page {
        max-width: min(100%, 40rem);
        margin: 0 auto;
        padding: clamp(0.5rem, 2vw, 1rem);
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .game-interface {
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        padding: clamp(0.5rem, 2vw, 1rem);
        gap: 0.75rem;
        max-width: 56rem;
        margin: 0 auto;
        width: 100%;
        box-sizing: border-box;
    }

    .play-header {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }

    .deck-count {
        margin: 0;
        font-size: 0.85rem;
        color: #a1a1aa;
        text-align: center;
    }

    .play-layout {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        flex: 1;
    }

    @media (min-width: 768px) {
        .play-layout {
            flex-direction: row;
            align-items: flex-start;
        }

        .sidebar {
            flex: 0 0 12rem;
        }

        .board-area {
            flex: 1;
            min-width: 0;
        }
    }

    .claim-error {
        margin: 0.5rem 0 0;
        text-align: center;
        color: #f87171;
        font-size: 0.9rem;
    }

    .game-over {
        margin-top: 1rem;
        text-align: center;
        padding: 1rem;
        border-radius: 0.75rem;
        background: #18181b;
        border: 1px solid #3f3f46;
    }

    .game-over h2 {
        margin: 0 0 0.35rem;
        font-size: 1.1rem;
    }

    .game-over p {
        margin: 0;
        color: #d4d4d8;
    }

    .slots {
        display: grid;
        gap: 0.5rem;
        margin: 1rem 0;
    }

    .host-actions {
        display: flex;
        justify-content: center;
        margin: 1rem 0;
    }

    .footer-actions {
        display: flex;
        gap: 0.5rem;
        justify-content: center;
        margin-top: auto;
        padding-top: 1rem;
    }

    .error-panel {
        color: #f87171;
        text-align: center;
    }
</style>
