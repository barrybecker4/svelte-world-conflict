<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        CollapsibleSidePanel,
        ConfirmationModal,
        useNamedSeatGameRoom,
        useWaitingRoomSync
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { GameRecord, MatchwiseCard, MatchwiseClaimEvent } from '$lib/game/types';
    import MatchwiseBoard from '$lib/components/MatchwiseBoard.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';
    import TriadsModal from '$lib/components/TriadsModal.svelte';
    import TriplesCountBadge from '$lib/components/TriplesCountBadge.svelte';
    import ClaimFlyLayer from '$lib/components/ClaimFlyLayer.svelte';
    import MatchwiseWaitingRoom from '$lib/components/MatchwiseWaitingRoom.svelte';
    import MatchwiseInstructionsModal from '$lib/components/MatchwiseInstructionsModal.svelte';
    import GameSummaryDialog from '$lib/components/GameSummaryDialog.svelte';
    import { canClaimMatches, joinMatchwiseGame } from '$lib/client/playerSession';
    import { getErrorMessage } from '$lib/errorMessage';
    import { isPracticeGame, findAllMatches, normalizeMatchwiseState, describeInvalidMatch } from '$lib/game/logic';
    import { audioSystem, SOUNDS, playSoundSafe } from '$lib/client/audio';
    import {
        createIdleAnimationState,
        getDisplaySlots,
        type ClaimAnimationState
    } from '$lib/client/claimAnimation';
    import { hasPendingClaimAnimation } from '$lib/client/claimsToAnimate';
    import {
        applyPendingClaimScoreHold,
        createClaimScoreSyncState,
        revealClaimScores,
        shouldSyncScoresNow,
        syncDisplayScores,
        syncScorerTracking,
        type ClaimScoreSyncState
    } from '$lib/client/claimScoreSync';
    import {
        collectFlyCardsFromSlots,
        createClaimPlayback,
        resolveRegisteredFlyTargetRect
    } from '$lib/client/claimPlayback';

    const storage = createClientStorage({ prefix: 'matchwise_' });

    let wsConnected = $state(false);
    let claimError = $state<string | null>(null);
    let invalidMatchExplanation = $state<string | null>(null);
    let selectedIds = $state<string[]>([]);
    let claiming = $state(false);
    let starting = $state(false);

    let showQuitConfirm = $state(false);
    let showInstructionsModal = $state(false);
    let showTriadsModal = $state(false);
    let showGameSummary = $state(false);
    let sidePanelOpen = $state(false);
    let triadPulseKey = $state(0);
    let lastTriadCount = $state<number | null>(null);
    let scoreSync = $state<ClaimScoreSyncState>(createClaimScoreSyncState());
    let gameOverSoundPlayed = $state(false);
    let claimAnimation = $state<ClaimAnimationState>(createIdleAnimationState());
    let animatingClaim = $state(false);
    let showFlyLayer = $state(false);
    let flyTargetRect = $state<DOMRect | null>(null);
    let flyCards = $state<Array<{ card: MatchwiseCard; from: DOMRect }>>([]);
    let flyTargetEls = $state<Record<number, HTMLElement | undefined>>({});
    let slotEls = $state<Record<number, HTMLElement | undefined>>({});

    const gameId = $derived($page.params.gameId as string);

    let playback!: ReturnType<typeof createClaimPlayback>;

    function applyReveal(game: GameRecord, claim: MatchwiseClaimEvent) {
        const recent = game.matchwise.recentClaims ?? [];
        const hasNewerPending = recent.some(c => c.seq > claim.seq);
        const key = String(claim.slotIndex);
        scoreSync = revealClaimScores(scoreSync, {
            claim,
            claimerScore: game.matchwise.scores[key] ?? 0,
            authoritativeScores: room.game?.matchwise.scores ?? game.matchwise.scores,
            hasNewerPending
        });
    }

    const room = useNamedSeatGameRoom<GameRecord>({
        gameId: () => gameId,
        storage,
        fetchGame: slot => new GameApiClient(gameId).getGameState(slot ?? 0),
        joinGame: (id, name) => joinMatchwiseGame(storage, id, name).then(r => ({ player: r.player })),
        getErrorMessage,
        onAfterLoad: ({ game, uiPhase, previousUiPhase }) => {
            game.matchwise = normalizeMatchwiseState(game.matchwise);
            if (previousUiPhase === 'waiting' && uiPhase === 'playing') {
                scoreSync = syncScorerTracking(
                    syncDisplayScores(scoreSync, game.matchwise.scores),
                    game.matchwise.lastScorerSlot
                );
                playback.resetTracking(game.matchwise.claimSeq);
                playSoundSafe(audioSystem, SOUNDS.GAME_STARTED);
            } else if (uiPhase === 'playing') {
                if (!scoreSync.scorerTrackingInitialized) {
                    scoreSync = syncScorerTracking(
                        syncDisplayScores(scoreSync, game.matchwise.scores),
                        game.matchwise.lastScorerSlot
                    );
                    playback.resetTracking(game.matchwise.claimSeq);
                } else {
                    const pending = hasPendingClaimAnimation(
                        game.matchwise.recentClaims ?? [],
                        playback.getLastSeenClaimSeq()
                    );
                    if (
                        shouldSyncScoresNow({
                            hasPendingClaim: pending,
                            animatingClaim,
                            holdingScoreReveal: scoreSync.holdingScoreReveal
                        })
                    ) {
                        scoreSync = syncScorerTracking(
                            syncDisplayScores(scoreSync, game.matchwise.scores),
                            game.matchwise.lastScorerSlot
                        );
                    }
                    void playback.maybePlayRemoteClaimAnimation(game);
                }
            }
            if (previousUiPhase === 'playing' && uiPhase === 'completed') {
                playGameOverSound();
                showGameSummary = true;
            }
            if (game.status === 'COMPLETED') {
                selectedIds = [];
                if (previousUiPhase !== 'playing' && previousUiPhase !== 'completed') {
                    showGameSummary = true;
                }
                if (!animatingClaim && !scoreSync.holdingScoreReveal) {
                    scoreSync = syncDisplayScores(scoreSync, game.matchwise.scores);
                }
            }
        }
    });

    playback = createClaimPlayback({
        setAnimationState: state => {
            claimAnimation = state;
        },
        setAnimating: value => {
            animatingClaim = value;
        },
        setFlyLayer: ({ show, cards, targetRect }) => {
            showFlyLayer = show;
            if (cards !== undefined) flyCards = cards;
            if (targetRect !== undefined) flyTargetRect = targetRect;
        },
        resolveFlyTargetRect: slotIndex => resolveRegisteredFlyTargetRect(flyTargetEls, slotIndex),
        collectFlyCards: claim =>
            room.game
                ? collectFlyCardsFromSlots(claim, room.game.matchwise.cardsById, slotEls)
                : [],
        onRevealScores: (game, claim) => {
            applyReveal(game, claim);
        },
        onMatchFoundSound: () => playSoundSafe(audioSystem, SOUNDS.MATCH_FOUND),
        onInvalidMatchSound: () => playSoundSafe(audioSystem, SOUNDS.INVALID_MATCH)
    });

    const isHost = $derived(
        room.game != null && room.mySlotIndex !== null && room.mySlotIndex === room.game.hostSlotIndex
    );
    const joinedCount = $derived(room.game?.players.filter(p => p.name).length ?? 0);
    const boardLocked = $derived(claiming || animatingClaim || claimAnimation.phase !== 'idle');
    const canClaim = $derived(
        room.game && room.mySlotIndex !== null && !boardLocked
            ? canClaimMatches(room.game, room.mySlotIndex)
            : false
    );
    const practice = $derived(room.game ? isPracticeGame(room.game) : false);
    const deckRemaining = $derived(room.game?.matchwise.deckCardIds.length ?? 0);
    const showTriads = $derived(room.game?.matchwise.settings?.showTriads === true);
    const triadCount = $derived(room.game ? findAllMatches(room.game.matchwise).length : 0);
    const triadsForModal = $derived.by(() => {
        if (!room.game || !showTriads) return [] as Array<[MatchwiseCard, MatchwiseCard, MatchwiseCard]>;
        const { cardsById } = room.game.matchwise;
        return findAllMatches(room.game.matchwise)
            .map(ids => {
                const cards = ids.map(id => cardsById[id]).filter((card): card is MatchwiseCard => !!card);
                return cards as [MatchwiseCard, MatchwiseCard, MatchwiseCard];
            })
            .filter(triad => triad.length === 3);
    });

    $effect(() => {
        if (!room.game || room.uiPhase !== 'playing') {
            lastTriadCount = null;
            return;
        }
        const next = triadCount;
        if (lastTriadCount === null) {
            lastTriadCount = next;
            return;
        }
        if (next !== lastTriadCount) {
            lastTriadCount = next;
            triadPulseKey += 1;
            showTriadsModal = false;
        }
    });

    const displaySlotIds = $derived.by(() => {
        if (!room.game) return [] as (string | null)[];
        if (claimAnimation.phase !== 'idle' && claimAnimation.snapshot) {
            return getDisplaySlots(
                claimAnimation.snapshot,
                claimAnimation.phase,
                claimAnimation.dealtSlotIndices
            );
        }
        return room.game.matchwise.visibleCardIds;
    });

    const boardSlots = $derived.by(() => {
        if (!room.game) return [] as (MatchwiseCard | null)[];
        const { cardsById } = room.game.matchwise;
        return displaySlotIds.map(id => (id !== null ? (cardsById[id] ?? null) : null));
    });

    const claimedIds = $derived(
        (claimAnimation.phase === 'glow' || claimAnimation.phase === 'highlight') &&
            claimAnimation.snapshot
            ? [...claimAnimation.snapshot.claim.cardIds]
            : []
    );

    const glowingClaim = $derived(claimAnimation.phase === 'glow');

    const highlightedClaimerSlot = $derived(
        claimAnimation.phase !== 'idle' && claimAnimation.snapshot
            ? claimAnimation.snapshot.claim.slotIndex
            : null
    );

    const boardShaking = $derived(claimAnimation.phase === 'shake');

    const enteringSlotIndices = $derived(
        claimAnimation.phase === 'deal' && claimAnimation.dealingSlotIndex !== null
            ? [claimAnimation.dealingSlotIndex]
            : []
    );

    function registerFlyTarget(slotIndex: number, el: HTMLElement | null) {
        if (el) flyTargetEls[slotIndex] = el;
        else delete flyTargetEls[slotIndex];
    }

    function registerSlotElement(slotIndex: number, el: HTMLElement | null) {
        if (el) slotEls[slotIndex] = el;
        else delete slotEls[slotIndex];
    }

    function playGameOverSound() {
        if (gameOverSoundPlayed) return;
        gameOverSoundPlayed = true;
        playSoundSafe(audioSystem, SOUNDS.GAME_OVER);
    }

    function applyRemoteGameUpdate(data: GameRecord) {
        const game = { ...data, matchwise: normalizeMatchwiseState(data.matchwise) };
        const scoresBefore = room.game ? { ...room.game.matchwise.scores } : { ...game.matchwise.scores };
        const pending = hasPendingClaimAnimation(
            game.matchwise.recentClaims ?? [],
            playback.getLastSeenClaimSeq()
        );
        room.game = game;

        if (pending) {
            scoreSync = applyPendingClaimScoreHold(scoreSync, scoresBefore, {
                animatingClaim,
                holdingScoreReveal: scoreSync.holdingScoreReveal
            });
        } else if (
            shouldSyncScoresNow({
                hasPendingClaim: false,
                animatingClaim,
                holdingScoreReveal: scoreSync.holdingScoreReveal
            })
        ) {
            scoreSync = syncDisplayScores(scoreSync, game.matchwise.scores);
        }

        if (game.status === 'COMPLETED') {
            room.uiPhase = 'completed';
            selectedIds = [];
            playGameOverSound();
            showGameSummary = true;
            if (pending) {
                void playback.maybePlayRemoteClaimAnimation(game);
            } else if (!scoreSync.holdingScoreReveal) {
                scoreSync = syncDisplayScores(scoreSync, game.matchwise.scores);
            }
            return;
        }

        void playback.maybePlayRemoteClaimAnimation(game);
    }

    function handleWsGameUpdate(data: GameRecord) {
        if (room.uiPhase !== 'playing') return;
        applyRemoteGameUpdate(data);
    }

    useWaitingRoomSync({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (room.mySlotIndex !== null ? String(room.mySlotIndex) : undefined),
        enabled: () => room.uiPhase === 'waiting' || room.uiPhase === 'playing',
        pollMode: () => room.syncPollMode(),
        fetchState: () => {
            void room.loadGame({ silent: true });
        },
        onGameUpdate: handleWsGameUpdate,
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

    async function handleHostStart() {
        if (!room.game || room.mySlotIndex === null) return;
        starting = true;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.start(room.mySlotIndex);
            room.game = result.game;
            room.uiPhase = 'playing';
            scoreSync = syncScorerTracking(syncDisplayScores(scoreSync, result.game.matchwise.scores), null);
            playback.resetTracking(result.game.matchwise.claimSeq);
            playSoundSafe(audioSystem, SOUNDS.GAME_STARTED);
        } catch (e) {
            room.error = getErrorMessage(e) || 'Failed to start';
        } finally {
            starting = false;
        }
    }

    function toggleCard(cardId: string) {
        if (!canClaim || claiming || boardLocked) return;
        claimError = null;
        invalidMatchExplanation = null;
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
        if (!room.game || room.mySlotIndex === null || claiming || boardLocked) return;
        claiming = true;
        claimError = null;
        invalidMatchExplanation = null;
        const scoresBefore = { ...room.game.matchwise.scores };
        scoreSync = {
            ...scoreSync,
            displayScores: { ...scoresBefore },
            holdingScoreReveal: true
        };
        try {
            const api = new GameApiClient(gameId);
            const result = await api.claim({ playerSlotIndex: room.mySlotIndex, cardIds });
            if (result.game) {
                result.game.matchwise = normalizeMatchwiseState(result.game.matchwise);
                room.game = result.game;
            }
            const pending = hasPendingClaimAnimation(
                room.game?.matchwise.recentClaims ?? [],
                playback.getLastSeenClaimSeq()
            );
            if (pending && room.game) {
                await playback.flushPending(room.game);
            } else if (!animatingClaim && room.game) {
                scoreSync = syncDisplayScores(scoreSync, room.game.matchwise.scores);
            }
            if (!result.ok) {
                if (result.reason === 'Not a match') {
                    const cards = cardIds
                        .map(id => room.game!.matchwise.cardsById[id])
                        .filter((card): card is MatchwiseCard => !!card);
                    if (cards.length === 3) {
                        invalidMatchExplanation = describeInvalidMatch(
                            cards as [MatchwiseCard, MatchwiseCard, MatchwiseCard]
                        );
                    } else {
                        claimError = result.reason;
                    }
                } else {
                    claimError = result.reason ?? 'Not a match';
                }
            }
            selectedIds = [];
            if (room.game?.status === 'COMPLETED') {
                room.uiPhase = 'completed';
                playGameOverSound();
                showGameSummary = true;
            }
        } catch (e) {
            claimError = getErrorMessage(e) || 'Claim failed';
            selectedIds = [];
            await room.loadGame({ silent: true });
            if (room.game && !animatingClaim) {
                scoreSync = syncDisplayScores(scoreSync, room.game.matchwise.scores);
            }
        } finally {
            claiming = false;
        }
    }

    onMount(() => {
        void room.loadGame();
    });
</script>

{#if showTriadsModal && room.game}
    <TriadsModal
        isOpen={showTriadsModal}
        triads={triadsForModal}
        onclose={() => (showTriadsModal = false)}
    />
{/if}

<MatchwiseInstructionsModal
    open={showInstructionsModal}
    onclose={() => (showInstructionsModal = false)}
/>

{#if showGameSummary && room.game}
    <GameSummaryDialog
        open={showGameSummary}
        game={room.game}
        onclose={() => (showGameSummary = false)}
        onPlayAgain={() => goto('/')}
    />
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

{#if (room.uiPhase === 'playing' || room.uiPhase === 'completed') && room.game}
    {@const g = room.game}
    {@const isGameOver = room.uiPhase === 'completed'}
    <div class="game-interface" data-testid="game-interface">
        <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="matchwise-game-main">
            {#snippet panel()}
                <GameInfoPanel
                    game={g}
                    mySlotIndex={room.mySlotIndex}
                    {deckRemaining}
                    scores={scoreSync.displayScores}
                    lastScorerSlot={scoreSync.trackedLastScorerSlot}
                    {practice}
                    isConnected={wsConnected}
                    {isGameOver}
                    highlightedSlot={highlightedClaimerSlot}
                    {triadPulseKey}
                    registerFlyTarget={registerFlyTarget}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                    onShowTriads={() => {
                        sidePanelOpen = false;
                        showTriadsModal = true;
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
                <div class="play-area">
                    {#if !isGameOver}
                        <div class="triples-hud" data-testid="triples-hud">
                            <TriplesCountBadge
                                count={triadCount}
                                pulseKey={triadPulseKey}
                                size="sm"
                                testId="triad-count-badge-hud"
                                onclick={
                                    showTriads
                                        ? () => {
                                              sidePanelOpen = false;
                                              showTriadsModal = true;
                                          }
                                        : undefined
                                }
                            />
                        </div>
                    {/if}
                    <div
                        class="play-content"
                        style="--board-rows: {Math.max(3, Math.ceil(boardSlots.length / 4))}"
                    >
                        <MatchwiseBoard
                            slots={boardSlots}
                            {selectedIds}
                            {claimedIds}
                            {glowingClaim}
                            shaking={boardShaking}
                            {enteringSlotIndices}
                            disabled={!canClaim || isGameOver}
                            boardLocked={boardLocked}
                            ontoggle={toggleCard}
                            registerSlotElement={registerSlotElement}
                        />
                        <ClaimFlyLayer cards={flyCards} targetRect={flyTargetRect} active={showFlyLayer} />
                        {#if invalidMatchExplanation}
                            <p class="claim-error" role="alert" data-testid="invalid-claim-explanation">
                                {invalidMatchExplanation}
                            </p>
                        {:else if claimError}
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
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onclick={() => (showGameSummary = true)}
                                    data-testid="view-game-summary"
                                >
                                    View summary
                                </Button>
                            </div>
                        {/if}
                    </div>
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    </div>
{:else}
    <div class="game-page">
        {#if room.uiPhase === 'loading'}
            <LoadingState loading={true} loadingText="Loading game..." />
        {:else if room.uiPhase === 'error'}
            <div class="error-panel">
                <p>{room.error}</p>
                <Button variant="primary" onclick={() => goto('/')}>Home</Button>
            </div>
        {:else if room.uiPhase === 'waiting' && room.game}
            <MatchwiseWaitingRoom
                game={room.game}
                mySlotIndex={room.mySlotIndex}
                myPlayerName={room.myPlayerName}
                {joinedCount}
                {isHost}
                {wsConnected}
                {starting}
                joining={room.joining}
                joinError={room.joinError}
                initialJoinName={storage.loadPlayerName() ?? ''}
                onJoin={name => room.handleJoinFromDeepLink(name)}
                onHostStart={handleHostStart}
                onHelp={() => (showInstructionsModal = true)}
                onQuit={() => (showQuitConfirm = true)}
            />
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
        position: relative;
        padding: max(3rem, calc(0.5rem + env(safe-area-inset-top, 0px))) max(0.5rem, env(safe-area-inset-right, 0px))
            max(0.5rem, env(safe-area-inset-bottom, 0px)) max(0.5rem, env(safe-area-inset-left, 0px));
        box-sizing: border-box;
    }

    .triples-hud {
        position: absolute;
        top: max(0.75rem, env(safe-area-inset-top, 0px));
        left: max(0.75rem, env(safe-area-inset-left, 0px));
        z-index: 5;
        pointer-events: auto;
    }

    @media (max-width: 1024px) {
        .triples-hud {
            position: fixed;
            top: 1rem;
            left: 3.75rem;
            z-index: 1001;
        }
    }

    /*
     * The board grows until either the width or the height of the play area runs out.
     * --board-height-fit is the board width whose 4 columns of 4:5 cards exactly fill
     * the remaining height: 4 cards wide is 3.2x one card's height, plus the gaps.
     * Rows grow when the board expands to 20 cards.
     */
    .play-content {
        --board-gap: 0.65rem;
        --board-height-fit: calc(
            (100dvh - 8.5rem - (var(--board-rows, 3) - 1) * var(--board-gap)) * 3.2 / var(--board-rows, 3) + 3 *
                var(--board-gap)
        );
        width: 100%;
        max-width: min(100%, 100rem, var(--board-height-fit));
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
        box-sizing: border-box;
    }

    @media (max-width: 640px) {
        .play-content {
            --board-gap: 0.45rem;
        }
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
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
    }

    .game-over p {
        margin: 0;
        color: #d4d4d8;
    }

    .error-panel {
        color: #f87171;
        text-align: center;
    }
</style>
