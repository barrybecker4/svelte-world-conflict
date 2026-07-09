<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        CollapsibleSidePanel,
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
    import type { GameRecord, MatchwiseCard } from '$lib/game/types';
    import MatchwiseBoard from '$lib/components/MatchwiseBoard.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';
    import TriadsModal from '$lib/components/TriadsModal.svelte';
    import { getWaitingRoomSlotInfo } from '$lib/client/waitingRoomSlotInfo';
    import { resolveGameLoad, type GameUiPhase } from '$lib/client/resolveGameLoad';
    import { findPlayerSlotByName } from 'multiplayer-framework/shared';
    import {
        canClaimMatches,
        joinMatchwiseGame
    } from '$lib/client/playerSession';
    import { getErrorMessage } from '$lib/errorMessage';
    import { getVisibleCards, isPracticeGame, findAllMatches } from '$lib/game/logic';
    import { audioSystem, SOUNDS, playSoundSafe } from '$lib/client/audio';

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
    let showTriadsModal = $state(false);
    let sidePanelOpen = $state(false);
    let joining = $state(false);
    let joinError = $state<string | null>(null);
    let trackedLastScorerSlot = $state<number | null>(null);
    let scorerTrackingInitialized = $state(false);
    let gameOverSoundPlayed = $state(false);

    const gameId = $derived($page.params.gameId as string);
    const isHost = $derived(game != null && mySlotIndex !== null && mySlotIndex === game.hostSlotIndex);
    const joinedCount = $derived(game?.players.filter(p => p.name).length ?? 0);
    const visibleCards = $derived(game ? getVisibleCards(game.matchwise) : []);
    const canClaim = $derived(game && mySlotIndex !== null ? canClaimMatches(game, mySlotIndex) : false);
    const practice = $derived(game ? isPracticeGame(game) : false);
    const deckRemaining = $derived(game?.matchwise.deckCardIds.length ?? 0);
    const showTriads = $derived(game?.matchwise.settings?.showTriads === true);
    const triadsForModal = $derived.by(() => {
        if (!game || !showTriads) return [] as Array<[MatchwiseCard, MatchwiseCard, MatchwiseCard]>;
        const { cardsById } = game.matchwise;
        return findAllMatches(game.matchwise).map(ids => {
            const cards = ids.map(id => cardsById[id]).filter((card): card is MatchwiseCard => !!card);
            return cards as [MatchwiseCard, MatchwiseCard, MatchwiseCard];
        }).filter(triad => triad.length === 3);
    });

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (uiPhase === 'waiting') return 'waiting';
        if (uiPhase === 'playing') return 'playing';
        return 'none';
    }

    function notifyScorerChange(newScorer: number | null, playSound: boolean) {
        if (!scorerTrackingInitialized) {
            trackedLastScorerSlot = newScorer;
            scorerTrackingInitialized = true;
            return;
        }
        if (playSound && newScorer !== null && newScorer !== trackedLastScorerSlot) {
            playSoundSafe(audioSystem, SOUNDS.MATCH_FOUND);
        }
        trackedLastScorerSlot = newScorer;
    }

    function playGameOverSound() {
        if (gameOverSoundPlayed) return;
        gameOverSoundPlayed = true;
        playSoundSafe(audioSystem, SOUNDS.GAME_OVER);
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

            const wasWaiting = uiPhase === 'waiting';
            const wasPlaying = uiPhase === 'playing';
            game = resolved.game;
            mySlotIndex = slot;
            uiPhase = resolved.uiPhase;
            if (wasWaiting && resolved.uiPhase === 'playing') {
                trackedLastScorerSlot = null;
                scorerTrackingInitialized = true;
                playSoundSafe(audioSystem, SOUNDS.GAME_STARTED);
            } else if (resolved.uiPhase === 'playing') {
                notifyScorerChange(resolved.game.matchwise.lastScorerSlot, silent);
            }
            if (wasPlaying && resolved.uiPhase === 'completed') {
                playGameOverSound();
            }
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
            trackedLastScorerSlot = null;
            scorerTrackingInitialized = true;
            playSoundSafe(audioSystem, SOUNDS.GAME_STARTED);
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
            if (result.ok && game) {
                notifyScorerChange(game.matchwise.lastScorerSlot, true);
            } else if (!result.ok) {
                claimError = result.reason ?? 'Not a match';
            }
            selectedIds = [];
            if (game?.status === 'COMPLETED') {
                uiPhase = 'completed';
                playGameOverSound();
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

{#if showTriadsModal && game}
    <TriadsModal
        isOpen={showTriadsModal}
        triads={triadsForModal}
        onclose={() => (showTriadsModal = false)}
    />
{/if}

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
    {@const g = game}
    {@const isGameOver = uiPhase === 'completed'}
    <div class="game-interface" data-testid="game-interface">
        <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="matchwise-game-main">
            {#snippet panel()}
                <GameInfoPanel
                    game={g}
                    {mySlotIndex}
                    {deckRemaining}
                    {practice}
                    isConnected={wsConnected}
                    {isGameOver}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                    onShowTriads={() => {
                        sidePanelOpen = false;
                        showTriadsModal = true;
                    }}
                    onResign={() => {
                        sidePanelOpen = false;
                        showQuitConfirm = true;
                    }}
                    onLeave={() => goto('/')}
                />
            {/snippet}
            {#snippet main()}
                <div class="play-area">
                    <div class="play-content">
                        <MatchwiseBoard
                            cards={visibleCards}
                            {selectedIds}
                            disabled={!canClaim || claiming || isGameOver}
                            ontoggle={toggleCard}
                        />
                        {#if claimError}
                            <p class="claim-error" role="alert">{claimError}</p>
                        {/if}
                        {#if isGameOver}
                            <div class="game-over" data-testid="game-over">
                                {#if g.matchwise.winnerSlots && g.matchwise.winnerSlots.length > 0}
                                    <p>
                                        Winner{g.matchwise.winnerSlots.length > 1 ? 's' : ''}:
                                        {g.matchwise.winnerSlots
                                            .map(s => g.players.find(p => p.slotIndex === s)?.name)
                                            .filter(Boolean)
                                            .join(', ')}
                                    </p>
                                {:else}
                                    <p>No matches left on the board.</p>
                                {/if}
                            </div>
                        {/if}
                    </div>
                </div>
            {/snippet}
        </CollapsibleSidePanel>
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
        width: 100%;
        max-width: 100%;
        height: 100dvh;
        overflow: hidden;
        background: var(--bg-page, #1b222c);
    }

    .game-interface :global(.collapsible-root),
    .game-interface :global(.collapsible-layout),
    .game-interface :global(.matchwise-game-main) {
        width: 100%;
        max-width: 100%;
        min-width: 0;
        overflow-x: hidden;
    }

    .play-area {
        flex: 1;
        width: 100%;
        max-width: 100%;
        height: 100%;
        overflow-x: hidden;
        overflow-y: auto;
        scrollbar-gutter: stable;
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: max(3rem, calc(0.5rem + env(safe-area-inset-top, 0px))) max(0.5rem, env(safe-area-inset-right, 0px))
            max(0.5rem, env(safe-area-inset-bottom, 0px)) max(0.5rem, env(safe-area-inset-left, 0px));
        box-sizing: border-box;
    }

    .play-content {
        width: 100%;
        max-width: 42rem;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
        box-sizing: border-box;
    }

    .claim-error {
        margin: 0.5rem 0 0;
        text-align: center;
        color: #f87171;
        font-size: 0.9rem;
    }

    .game-over {
        width: 100%;
        text-align: center;
        padding: 1rem;
        border-radius: 0.75rem;
        background: var(--color-surface-raised, #252d3a);
        border: 1px solid var(--color-border, #3a4556);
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
