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
        useNamedSeatGameRoom,
        useWaitingRoomSync
    } from 'shared-ui';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import { VERSION } from '$lib/version';
    import { GAME_INSTRUCTIONS_SUBTITLE, GAME_TITLE } from '$lib/config/gameBranding';
    import LegalFooter from '$lib/components/shared/LegalFooter.svelte';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { GameRecord, MatchwiseCard, MatchwiseClaimEvent } from '$lib/game/types';
    import MatchwiseBoard from '$lib/components/MatchwiseBoard.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';
    import TriadsModal from '$lib/components/TriadsModal.svelte';
    import TriplesCountBadge from '$lib/components/TriplesCountBadge.svelte';
    import ClaimFlyLayer from '$lib/components/ClaimFlyLayer.svelte';
    import { getWaitingRoomSlotInfo } from 'shared-ui';
    import { canClaimMatches, joinMatchwiseGame } from '$lib/client/playerSession';
    import { getErrorMessage } from '$lib/errorMessage';
    import { isPracticeGame, findAllMatches, normalizeMatchwiseState, describeInvalidMatch } from '$lib/game/logic';
    import { audioSystem, SOUNDS, playSoundSafe } from '$lib/client/audio';
    import {
        buildClaimSnapshot,
        createIdleAnimationState,
        getDisplaySlots,
        runClaimAnimation,
        type ClaimAnimationState
    } from '$lib/client/claimAnimation';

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
    let sidePanelOpen = $state(false);
    let triadPulseKey = $state(0);
    let lastTriadCount = $state<number | null>(null);
    let trackedLastScorerSlot = $state<number | null>(null);
    let scorerTrackingInitialized = $state(false);
    /** Scoreboard scores; held at pre-claim values until exit/shake reveal. */
    let displayScores = $state<Record<string, number>>({});
    let holdingScoreReveal = $state(false);
    let gameOverSoundPlayed = $state(false);
    let lastSeenClaimSeq = $state(0);
    let claimAnimation = $state<ClaimAnimationState>(createIdleAnimationState());
    let animatingClaim = $state(false);
    let showFlyLayer = $state(false);
    let flyTargetRect = $state<DOMRect | null>(null);
    let flyCards = $state<Array<{ card: MatchwiseCard; from: DOMRect }>>([]);
    let flyTargetEls = $state<Record<number, HTMLElement | undefined>>({});
    let slotEls = $state<Record<number, HTMLElement | undefined>>({});

    const gameId = $derived($page.params.gameId as string);

    const room = useNamedSeatGameRoom<GameRecord>({
        gameId: () => gameId,
        storage,
        fetchGame: slot => new GameApiClient(gameId).getGameState(slot ?? 0),
        joinGame: (id, name) => joinMatchwiseGame(storage, id, name).then(r => ({ player: r.player })),
        getErrorMessage,
        onAfterLoad: ({ game, uiPhase, previousUiPhase }) => {
            game.matchwise = normalizeMatchwiseState(game.matchwise);
            if (previousUiPhase === 'waiting' && uiPhase === 'playing') {
                trackedLastScorerSlot = game.matchwise.lastScorerSlot;
                scorerTrackingInitialized = true;
                lastSeenClaimSeq = game.matchwise.claimSeq;
                syncDisplayScores(game.matchwise.scores);
                playSoundSafe(audioSystem, SOUNDS.GAME_STARTED);
            } else if (uiPhase === 'playing') {
                if (!scorerTrackingInitialized) {
                    trackedLastScorerSlot = game.matchwise.lastScorerSlot;
                    lastSeenClaimSeq = game.matchwise.claimSeq;
                    scorerTrackingInitialized = true;
                    syncDisplayScores(game.matchwise.scores);
                } else {
                    const pendingClaim =
                        game.matchwise.lastClaim && game.matchwise.lastClaim.seq > lastSeenClaimSeq;
                    if (!pendingClaim && !animatingClaim && !holdingScoreReveal) {
                        syncScorerTracking(game.matchwise.lastScorerSlot);
                        syncDisplayScores(game.matchwise.scores);
                    }
                    void maybePlayRemoteClaimAnimation(game);
                }
            }
            if (previousUiPhase === 'playing' && uiPhase === 'completed') {
                playGameOverSound();
            }
            if (game.status === 'COMPLETED') {
                selectedIds = [];
                if (!animatingClaim && !holdingScoreReveal) {
                    syncDisplayScores(game.matchwise.scores);
                }
            }
        }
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
        return findAllMatches(room.game.matchwise).map(ids => {
            const cards = ids.map(id => cardsById[id]).filter((card): card is MatchwiseCard => !!card);
            return cards as [MatchwiseCard, MatchwiseCard, MatchwiseCard];
        }).filter(triad => triad.length === 3);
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
            // Triples list is stale once the board count changes after a match.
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

    function syncScorerTracking(newScorer: number | null) {
        if (!scorerTrackingInitialized) {
            trackedLastScorerSlot = newScorer;
            scorerTrackingInitialized = true;
            return;
        }
        trackedLastScorerSlot = newScorer;
    }

    function syncDisplayScores(scores: Record<string, number>) {
        displayScores = { ...scores };
        holdingScoreReveal = false;
    }

    function holdDisplayScores(scoresBefore: Record<string, number>) {
        displayScores = { ...scoresBefore };
        holdingScoreReveal = true;
    }

    function revealClaimScores(game: GameRecord, claim: MatchwiseClaimEvent) {
        const key = String(claim.slotIndex);
        displayScores = {
            ...displayScores,
            [key]: game.matchwise.scores[key] ?? 0
        };
        if (claim.valid) {
            syncScorerTracking(claim.slotIndex);
        }
        const newerPending =
            room.game?.matchwise.lastClaim != null && room.game.matchwise.lastClaim.seq > claim.seq;
        if (newerPending) {
            // Keep holding so a queued claim does not flash its score early.
            holdingScoreReveal = true;
            return;
        }
        syncDisplayScores(room.game?.matchwise.scores ?? game.matchwise.scores);
    }

    function registerFlyTarget(slotIndex: number, el: HTMLElement | null) {
        if (el) flyTargetEls[slotIndex] = el;
        else delete flyTargetEls[slotIndex];
    }

    function registerSlotElement(slotIndex: number, el: HTMLElement | null) {
        if (el) slotEls[slotIndex] = el;
        else delete slotEls[slotIndex];
    }

    function resolveFlyTargetRect(slotIndex: number): DOMRect | null {
        const row = flyTargetEls[slotIndex];
        if (row) return row.getBoundingClientRect();
        const toggle = document.querySelector('[data-testid="side-panel-toggle"]');
        return toggle?.getBoundingClientRect() ?? null;
    }

    function collectFlyCards(claim: MatchwiseClaimEvent): Array<{ card: MatchwiseCard; from: DOMRect }> {
        if (!room.game) return [];
        const { cardsById } = room.game.matchwise;
        const cards: Array<{ card: MatchwiseCard; from: DOMRect }> = [];
        for (let i = 0; i < claim.slotsBefore.length; i++) {
            const id = claim.slotsBefore[i];
            if (id === null || !claim.cardIds.includes(id)) continue;
            const card = cardsById[id];
            const el = slotEls[i];
            if (card && el) {
                cards.push({ card, from: el.getBoundingClientRect() });
            }
        }
        return cards;
    }

    async function playClaimAnimation(game: GameRecord, claim: MatchwiseClaimEvent) {
        if (claim.seq <= lastSeenClaimSeq) return;
        if (animatingClaim) return;
        const snapshot = buildClaimSnapshot(claim, game.matchwise);
        if (!snapshot) {
            lastSeenClaimSeq = claim.seq;
            revealClaimScores(game, claim);
            void flushPendingClaimAnimation();
            return;
        }
        lastSeenClaimSeq = claim.seq;
        animatingClaim = true;
        holdingScoreReveal = true;
        showFlyLayer = false;

        let playedExitSound = false;
        let playedShakeSound = false;
        let revealedScores = false;
        let sawExitPhase = false;

        const revealScoresOnce = () => {
            if (revealedScores) return;
            revealedScores = true;
            revealClaimScores(game, claim);
        };

        try {
            await runClaimAnimation(
                snapshot,
                state => {
                    claimAnimation = state;
                    if (state.phase === 'exit') {
                        sawExitPhase = true;
                        if (!playedExitSound) {
                            playedExitSound = true;
                            flyTargetRect = resolveFlyTargetRect(claim.slotIndex);
                            showFlyLayer = true;
                            playSoundSafe(audioSystem, SOUNDS.MATCH_FOUND);
                        }
                    }
                    // Valid: bump score only after cards have flown off the board.
                    if (
                        claim.valid &&
                        sawExitPhase &&
                        (state.phase === 'deal' || state.phase === 'idle')
                    ) {
                        revealScoresOnce();
                    }
                    // Invalid: bump (down) with the invalid sound.
                    if (state.phase === 'shake' && !playedShakeSound) {
                        playedShakeSound = true;
                        playSoundSafe(audioSystem, SOUNDS.INVALID_MATCH);
                        revealScoresOnce();
                    }
                    if (state.phase === 'idle') {
                        showFlyLayer = false;
                    }
                },
                {
                    onBeforeExit: () => {
                        flyCards = collectFlyCards(claim);
                    }
                }
            );
        } finally {
            revealScoresOnce();
            animatingClaim = false;
            claimAnimation = createIdleAnimationState();
            showFlyLayer = false;
            void flushPendingClaimAnimation();
        }
    }

    async function flushPendingClaimAnimation() {
        if (!room.game || animatingClaim) return;
        const claim = room.game.matchwise.lastClaim;
        if (!claim || claim.seq <= lastSeenClaimSeq) return;
        await playClaimAnimation(room.game, claim);
    }

    async function maybePlayRemoteClaimAnimation(game: GameRecord) {
        const claim = game.matchwise.lastClaim;
        if (!claim || claim.seq <= lastSeenClaimSeq) return;
        await playClaimAnimation(game, claim);
    }

    function playGameOverSound() {
        if (gameOverSoundPlayed) return;
        gameOverSoundPlayed = true;
        playSoundSafe(audioSystem, SOUNDS.GAME_OVER);
    }

    function applyRemoteGameUpdate(data: GameRecord) {
        const game = { ...data, matchwise: normalizeMatchwiseState(data.matchwise) };
        const scoresBefore = room.game ? { ...room.game.matchwise.scores } : { ...game.matchwise.scores };
        const pendingClaim = game.matchwise.lastClaim && game.matchwise.lastClaim.seq > lastSeenClaimSeq;
        room.game = game;

        if (pendingClaim) {
            if (!animatingClaim && !holdingScoreReveal) {
                holdDisplayScores(scoresBefore);
            } else {
                // Keep the currently displayed scores; a later reveal will catch up.
                holdingScoreReveal = true;
            }
        } else if (!animatingClaim && !holdingScoreReveal) {
            syncDisplayScores(game.matchwise.scores);
        }

        if (game.status === 'COMPLETED') {
            room.uiPhase = 'completed';
            selectedIds = [];
            playGameOverSound();
            const claim = game.matchwise.lastClaim;
            if (claim && claim.seq > lastSeenClaimSeq) {
                void playClaimAnimation(game, claim);
            } else if (!holdingScoreReveal) {
                syncDisplayScores(game.matchwise.scores);
            }
            return;
        }

        void maybePlayRemoteClaimAnimation(game);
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
            trackedLastScorerSlot = null;
            scorerTrackingInitialized = true;
            lastSeenClaimSeq = result.game.matchwise.claimSeq;
            syncDisplayScores(result.game.matchwise.scores);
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
        // Hold scores before the network round-trip so a faster WS update cannot
        // flash the new score before the claim animation reveals it.
        const scoresBefore = { ...room.game.matchwise.scores };
        holdDisplayScores(scoresBefore);
        try {
            const api = new GameApiClient(gameId);
            const result = await api.claim({ playerSlotIndex: room.mySlotIndex, cardIds });
            if (result.game) {
                result.game.matchwise = normalizeMatchwiseState(result.game.matchwise);
                room.game = result.game;
            }
            const lastClaim = room.game?.matchwise.lastClaim;
            if (lastClaim && lastClaim.seq > lastSeenClaimSeq) {
                await playClaimAnimation(room.game!, lastClaim);
            } else if (!animatingClaim && room.game) {
                // No animation for this response (e.g. already taken). WS may still
                // be animating a claim — only release the hold if we own it.
                syncDisplayScores(room.game.matchwise.scores);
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
            }
        } catch (e) {
            claimError = getErrorMessage(e) || 'Claim failed';
            selectedIds = [];
            await room.loadGame({ silent: true });
            if (room.game && !animatingClaim) {
                syncDisplayScores(room.game.matchwise.scores);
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
                    scores={displayScores}
                    lastScorerSlot={trackedLastScorerSlot}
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
                    <div class="play-content">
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
            <div data-testid="waiting-room">
                <GameInfoHeader
                    gameId={room.game.gameId}
                    playerCount={joinedCount}
                    maxPlayers={room.game.maxPlayers}
                    isConnected={wsConnected}
                />
                <WaitingRoomStatusMessage
                    openSlotsCount={room.game.maxPlayers - joinedCount}
                    gameId={room.game.gameId}
                    waitingText="The game starts when all seats are filled, or the host can start early."
                />
                {#if room.mySlotIndex === null && joinedCount < room.game.maxPlayers}
                    <NameInput
                        title="Join this game"
                        buttonText="Join game"
                        initialName={storage.loadPlayerName() ?? ''}
                        loading={room.joining}
                        error={room.joinError}
                        onsubmit={({ name }) => room.handleJoinFromDeepLink(name)}
                    />
                {/if}
                <div class="slots">
                    {#each Array.from({ length: room.game.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
                        <PlayerSlotCard
                            {slotIndex}
                            slotInfo={getWaitingRoomSlotInfo(
                                room.game,
                                slotIndex,
                                room.mySlotIndex,
                                room.myPlayerName
                            )}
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

    .play-content {
        width: 100%;
        max-width: min(100%, 64rem, calc((100dvh - 8.5rem) * 16 / 15));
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
