<script lang="ts">
    import { onMount, onDestroy, untrack } from 'svelte';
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
        GameInstructionsModal
    } from 'shared-ui';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import { VERSION } from '$lib/version';
    import { WebSocketClient } from 'multiplayer-framework/client';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { GameRecord, Submission } from '$lib/game/types';
    import LogEstimateSliders from '$lib/components/LogEstimateSliders.svelte';
    import SharedNumberLine from '$lib/components/SharedNumberLine.svelte';
    import TruthLaneStrip from '$lib/components/TruthLaneStrip.svelte';
    import FermiPointsLeaderboard from '$lib/components/FermiPointsLeaderboard.svelte';
    import GlossaryText from '$lib/components/GlossaryText.svelte';
    import ImageHoverPreview from '$lib/components/ImageHoverPreview.svelte';
    import { describeFermiNumber, formatFermiNumber } from '$lib/game/formatNumber';
    import { shouldShowQuestionUnit } from '$lib/game/shouldShowQuestionUnit';
    import { countOccupiedPendingSubmissions, countReadyToRevealUnacked, countRevealDwellUnacked, isFermiCountdownArmed } from '$lib/game/phases';
    import { audioSystem, SOUNDS, playSoundSafe } from '$lib/client/audio';

    const storage = createClientStorage({ prefix: 'fermi_' });
    const WAITING_POLL_MS = 2000;
    const PLAY_POLL_MS = 2500;

    type Phase = 'loading' | 'waiting' | 'playing' | 'completed' | 'error';

    let uiPhase = $state<Phase>('loading');
    let game = $state<GameRecord | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let tick = $state(0);

    let guess = $state(1000);
    let low = $state(100);
    let high = $state(10000);
    let reasoning = $state('');

    let wsClient: WebSocketClient<GameRecord> | null = null;
    let waitingPollId: ReturnType<typeof setInterval> | null = null;
    let playingPollId: ReturnType<typeof setInterval> | null = null;
    let tickId: ReturnType<typeof setInterval> | null = null;
    let countdownSoundSessionKey = '';
    let countdownSoundLastTick = -1;
    let countdownSoundPrevSecs: number | null = null;
    let showQuitConfirm = $state(false);
    let showInstructionsModal = $state(false);
    let joining = $state(false);
    let joinError = $state<string | null>(null);
    /** Guards against re-applying axis defaults on every poll while answering (would reset sliders). */
    let lastAnsweringDraftKey: string | null = null;

    const gameId = $derived($page.params.gameId as string);

    const isHost = $derived(game != null && mySlotIndex !== null && mySlotIndex === game.hostSlotIndex);
    const joinedCount = $derived(game?.players.filter((p) => p.name).length ?? 0);

    type FermiWinnerRow = { name: string; color: string; slotIndex: number; score: number };

    function getFermiWinners(g: GameRecord): FermiWinnerRow[] {
        const rows = g.players
            .filter((p) => p.name)
            .map((p) => ({
                name: p.name,
                color: p.color,
                slotIndex: p.slotIndex,
                score: g.fermi.scores[String(p.slotIndex)] ?? 0
            }));
        if (rows.length === 0) return [];
        const maxScore = Math.max(...rows.map((r) => r.score));
        return rows.filter((r) => r.score === maxScore);
    }

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        const p = game.players.find((x) => x.slotIndex === slotIndex);
        if (!p?.name)
            return {
                type: 'open' as const,
                name: 'Empty',
                canJoin: false,
                color: '#10b981',
                isCurrentPlayer: false
            };
        return {
            type: slotIndex === 0 ? ('creator' as const) : ('taken' as const),
            name: p.name,
            canJoin: false,
            color: p.color,
            isCurrentPlayer: mySlotIndex === slotIndex
        };
    }

    function syncDefaultsFromQuestion() {
        const q = game?.fermi.currentQuestion;
        if (!q) return;
        const lo = q.axisMin;
        const hi = q.axisMax;
        const mid = Math.sqrt(lo * hi);
        guess = mid;
        low = lo;
        high = hi;
        reasoning = '';
    }

    function answeringDraftKey(data: GameRecord): string | null {
        if (data.fermi.phase !== 'ANSWERING' || !data.fermi.currentQuestion?.id) return null;
        return `${data.fermi.roundIndex}:${data.fermi.currentQuestion.id}`;
    }

    async function loadGame(opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (!silent) {
            uiPhase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(gameId);
            const slot = creator?.playerSlotIndex;
            const api = new GameApiClient(gameId);
            const data = await api.getGameState(slot ?? 0);

            if (data.status === 'PENDING') {
                game = data;
                mySlotIndex = slot ?? null;
                lastAnsweringDraftKey = null;
                uiPhase = 'waiting';
                connectWebSocket();
                startWaitingPoll();
                return;
            }
            if (data.status === 'ACTIVE') {
                stopWaitingPoll();
                game = data;
                mySlotIndex = slot ?? null;
                uiPhase = 'playing';
                connectWebSocket();
                startPlayingPoll();
                const draftKey = answeringDraftKey(data);
                if (data.fermi.phase === 'ANSWERING' && data.fermi.currentQuestion) {
                    const mine = data.fermi.submissions[String(slot ?? -1)];
                    if (mine && 'guess' in mine) {
                        const m = mine as Submission;
                        guess = m.guess;
                        low = m.low;
                        high = m.high;
                        reasoning = m.reasoning ?? '';
                        lastAnsweringDraftKey = draftKey;
                    } else if (draftKey != null && draftKey !== lastAnsweringDraftKey) {
                        syncDefaultsFromQuestion();
                        lastAnsweringDraftKey = draftKey;
                    }
                } else {
                    lastAnsweringDraftKey = null;
                }
                return;
            }
            if (data.status === 'COMPLETED') {
                stopWaitingPoll();
                stopPlayingPoll();
                game = data;
                mySlotIndex = slot ?? null;
                lastAnsweringDraftKey = null;
                uiPhase = 'completed';
                return;
            }
            if (!silent) {
                error = `Unexpected status: ${data.status}`;
                uiPhase = 'error';
            }
        } catch (e) {
            if (!silent) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                uiPhase = 'error';
            }
        }
    }

    function connectWebSocket() {
        if (typeof window === 'undefined' || wsClient) return;
        wsClient = new WebSocketClient<GameRecord>(WEBSOCKET_CONFIG);
        wsClient.onConnectionChange((c) => (wsConnected = c));
        wsClient.onGameUpdate(() => {
            loadGame({ silent: true }).catch(() => {});
        });
        wsClient.onGameStarted(() => {
            loadGame({ silent: true }).catch(() => {});
        });
        wsClient.connect(gameId).catch(() => {});
    }

    function startWaitingPoll() {
        stopWaitingPoll();
        if (typeof window === 'undefined') return;
        waitingPollId = setInterval(() => loadGame({ silent: true }), WAITING_POLL_MS);
    }

    function stopWaitingPoll() {
        if (waitingPollId !== null) {
            clearInterval(waitingPollId);
            waitingPollId = null;
        }
    }

    function startPlayingPoll() {
        stopPlayingPoll();
        if (typeof window === 'undefined') return;
        playingPollId = setInterval(() => loadGame({ silent: true }), PLAY_POLL_MS);
    }

    function stopPlayingPoll() {
        if (playingPollId !== null) {
            clearInterval(playingPollId);
            playingPollId = null;
        }
    }

    async function handleSubmit() {
        if (mySlotIndex === null || !game) return;
        try {
            const api = new GameApiClient(gameId);
            await api.submit({
                playerSlotIndex: mySlotIndex,
                guess,
                low,
                high,
                reasoning: reasoning.trim() || undefined
            });
            await loadGame({ silent: true });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Submit failed';
        }
    }

    async function handleHostAdvance() {
        if (!isHost || mySlotIndex === null) return;
        try {
            const api = new GameApiClient(gameId);
            await api.hostAdvance(mySlotIndex);
            await loadGame({ silent: true });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Advance failed';
        }
    }

    function secsLeft(): number {
        if (!game) return 0;
        return Math.max(0, Math.ceil((game.fermi.phaseEndsAt - Date.now()) / 1000));
    }

    /** Reacts to `tick` so the countdown updates every second. */
    function phaseMetaTimerLabel(): string {
        void tick;
        if (!game) return '';
        if (!isFermiCountdownArmed(game)) {
            if (game.fermi.phase === 'ANSWERING' && countOccupiedPendingSubmissions(game) > 1) {
                return 'no time limit until one player is left';
            }
            if (game.fermi.phase === 'DISCUSSION' && countReadyToRevealUnacked(game) > 1) {
                return 'no countdown until one player is left';
            }
            if (game.fermi.phase === 'REVEAL' && countRevealDwellUnacked(game) > 1) {
                return 'no countdown until one player is left';
            }
            return '';
        }
        return `${secsLeft()}s`;
    }

    function fermiCountdownSessionKey(g: GameRecord): string {
        return `${g.fermi.phase}:${g.fermi.roundIndex}:${g.fermi.phaseEndsAt}`;
    }

    function fermiCountdownSecsLeft(g: GameRecord): number {
        return Math.max(0, Math.ceil((g.fermi.phaseEndsAt - Date.now()) / 1000));
    }

    $effect(() => {
        const currentTick = tick;
        const g = game;
        if (typeof window === 'undefined' || uiPhase !== 'playing' || !g || g.status !== 'ACTIVE') {
            countdownSoundSessionKey = '';
            countdownSoundLastTick = -1;
            countdownSoundPrevSecs = null;
            return;
        }
        if (!isFermiCountdownArmed(g)) {
            countdownSoundSessionKey = '';
            countdownSoundLastTick = -1;
            countdownSoundPrevSecs = null;
            return;
        }

        const sessionKey = fermiCountdownSessionKey(g);
        const sessionChanged = sessionKey !== countdownSoundSessionKey;
        if (sessionChanged) {
            countdownSoundSessionKey = sessionKey;
            countdownSoundPrevSecs = null;
        }
        if (!sessionChanged && currentTick === countdownSoundLastTick) return;

        countdownSoundLastTick = currentTick;
        const secs = fermiCountdownSecsLeft(g);
        if (secs > 0) {
            playSoundSafe(audioSystem, SOUNDS.COUNTDOWN_TICK);
            countdownSoundPrevSecs = secs;
            return;
        }
        if (countdownSoundPrevSecs !== null && countdownSoundPrevSecs > 0) {
            playSoundSafe(audioSystem, SOUNDS.TIME_UP);
        }
        countdownSoundPrevSecs = 0;
    });

    async function handleRevealDwellDone() {
        if (mySlotIndex === null || !game) return;
        try {
            const api = new GameApiClient(gameId);
            await api.revealDwellDone(mySlotIndex);
            await loadGame({ silent: true });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Could not acknowledge dwelling';
        }
    }

    async function handleReadyToReveal() {
        if (mySlotIndex === null || !game) return;
        try {
            const api = new GameApiClient(gameId);
            await api.readyToReveal(mySlotIndex);
            await loadGame({ silent: true });
        } catch (e) {
            error = e instanceof Error ? e.message : 'Could not mark ready to reveal';
        }
    }

    /** Lets a deep-linked visitor (no localStorage for this game) join directly from the waiting room. */
    async function handleJoinFromDeepLink(name: string) {
        if (joining) return;
        joining = true;
        joinError = null;
        try {
            const result = await GameApiClient.joinGame(gameId, name);
            storage.savePlayerName(name);
            storage.saveGameCreator(gameId, {
                playerId: String(result.player.slotIndex),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            await loadGame({ silent: true });
        } catch (e) {
            joinError = e instanceof Error ? e.message : 'Failed to join game';
        } finally {
            joining = false;
        }
    }

    function leaveToHome() {
        showQuitConfirm = false;
        stopWaitingPoll();
        stopPlayingPoll();
        wsClient?.disconnect();
        wsClient = null;
        goto('/');
    }

    const mySubmission = $derived.by(() => {
        if (game == null || mySlotIndex === null) return undefined;
        return game.fermi.submissions[String(mySlotIndex)] as Submission | { submitted?: boolean } | undefined;
    });

    const guessLocked = $derived.by(() => {
        const m = mySubmission;
        return !!(m && 'guess' in m);
    });

    const revealDwellDoneByMe = $derived.by(() => {
        if (game == null || mySlotIndex === null) return false;
        return game.fermi.revealDwellAck?.[String(mySlotIndex)] === true;
    });

    const readyToRevealDoneByMe = $derived.by(() => {
        if (game == null || mySlotIndex === null) return false;
        return game.fermi.readyToRevealAck?.[String(mySlotIndex)] === true;
    });

    let questionLayoutEl = $state<HTMLDivElement | null>(null);
    let questionImgEl = $state<HTMLImageElement | null>(null);
    /** Side-by-side when container is wide enough vs intrinsic image width at stacked max-height. */
    let questionLayoutWide = $state(false);

    const currentQuestionImageKey = $derived(
        game?.fermi.currentQuestion?.image
            ? `${game.fermi.currentQuestion.id}:${game.fermi.currentQuestion.image}`
            : ''
    );

    function stackedImageMaxHeightPx(): number {
        if (typeof document === 'undefined') return 14 * 16;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        return 14 * rem;
    }

    function intrinsicDisplayWidthForMaxHeight(nw: number, nh: number, maxH: number): number {
        if (nh <= 0 || nw <= 0) return 0;
        if (nh <= maxH) return nw;
        return (nw * maxH) / nh;
    }

    function measureQuestionLayoutWide() {
        const layout = questionLayoutEl;
        const img = questionImgEl;
        if (!layout || !img?.naturalWidth) {
            questionLayoutWide = false;
            return;
        }
        const maxH = stackedImageMaxHeightPx();
        const needed = intrinsicDisplayWidthForMaxHeight(img.naturalWidth, img.naturalHeight, maxH);
        if (needed <= 0) {
            questionLayoutWide = false;
            return;
        }
        const cw = layout.getBoundingClientRect().width;
        questionLayoutWide = cw > 2 * needed;
    }

    $effect(() => {
        void currentQuestionImageKey;
        untrack(() => {
            questionLayoutWide = false;
        });
    });

    $effect(() => {
        void currentQuestionImageKey;
        const img = questionImgEl;
        if (img?.complete && img.naturalWidth) {
            queueMicrotask(() => measureQuestionLayoutWide());
        }
    });

    $effect(() => {
        const el = questionLayoutEl;
        if (!el || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => measureQuestionLayoutWide());
        ro.observe(el);
        return () => ro.disconnect();
    });

    const myDisplayName = $derived.by(() => {
        if (game == null || mySlotIndex === null) return undefined;
        return game.players.find((p) => p.slotIndex === mySlotIndex)?.name;
    });

    /** Quit is on the phase row except in these cases (footer Quit-only row). */
    const showStandaloneFooterQuit = $derived.by(() => {
        if (game == null || uiPhase !== 'playing') return false;
        if (game.status !== 'ACTIVE') return false;

        const phase = game.fermi.phase;
        const named =
            mySlotIndex !== null &&
            game.players.some((p) => p.slotIndex === mySlotIndex && p.name);

        if (phase === 'ANSWERING' && named) return false;
        if (phase === 'DISCUSSION' && named) return false;

        if (phase === 'REVEAL' && named) {
            const cq = game.fermi.currentQuestion;
            if (cq && 'truth' in cq) return false;
        }

        if (phase === 'BETWEEN_ROUNDS' && isHost) return false;

        return true;
    });

    onMount(() => {
        audioSystem.initializeAudio();
        loadGame();
        tickId = setInterval(() => tick++, 1000);
    });

    onDestroy(() => {
        stopWaitingPoll();
        stopPlayingPoll();
        if (tickId) clearInterval(tickId);
        wsClient?.disconnect();
        wsClient = null;
    });
</script>

{#key tick}
    <!-- re-render countdown -->
{/key}

{#if uiPhase === 'loading'}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading game..." />
    </div>
{:else if uiPhase === 'error'}
    <div class="game-page">
        <p class="err">{error}</p>
        <Button variant="secondary" onclick={() => goto('/')}>Back</Button>
    </div>
{:else if uiPhase === 'waiting' && game}
    {@const g = game}
    <div class="game-page" data-testid="waiting-room">
        <GameInfoHeader
            {gameId}
            playerCount={joinedCount}
            maxPlayers={g.maxPlayers}
            isConnected={wsConnected}
        >
            {#snippet subtitle()}
                <FermiPointsLeaderboard
                    players={g.players}
                    scores={g.fermi.scores}
                    mySlotIndex={mySlotIndex}
                />
            {/snippet}
        </GameInfoHeader>
        <WaitingRoomStatusMessage
            openSlotsCount={g.maxPlayers - joinedCount}
            {gameId}
            waitingText="The game starts automatically when every seat is filled. Share the invite link to invite players."
        />
        {#if mySlotIndex === null && joinedCount < g.maxPlayers}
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
            {#each Array.from({ length: g.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
                <PlayerSlotCard {slotIndex} slotInfo={getSlotInfo(slotIndex)} />
            {/each}
        </div>
        <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
    </div>
{:else if (uiPhase === 'playing' || uiPhase === 'completed') && game}
    {@const g = game}
    <div class="game-page" data-testid="game-interface">
        {#snippet quitGameGhost()}
            <div class="help-quit-aside">
                <Button
                    variant="ghost"
                    size="sm"
                    title="How to play (tutorial)"
                    customClass="quit-inline-touch"
                    onclick={() => (showInstructionsModal = true)}>Help</Button>
                <Button
                    variant="ghost"
                    size="sm"
                    title="Leave game (asks for confirmation)"
                    customClass="quit-inline-touch"
                    onclick={() => (showQuitConfirm = true)}>Quit</Button>
            </div>
        {/snippet}
        <GameInfoHeader
            {gameId}
            playerCount={joinedCount}
            maxPlayers={g.maxPlayers}
            isConnected={wsConnected}
            headline={uiPhase === 'completed' ? 'Game over' : 'Fermi Showdown'}
        >
            {#snippet subtitle()}
                <FermiPointsLeaderboard
                    players={g.players}
                    scores={g.fermi.scores}
                    mySlotIndex={mySlotIndex}
                />
            {/snippet}
        </GameInfoHeader>

        {#if game.fermi.currentQuestion}
            {@const cq = game.fermi.currentQuestion}
            <section class="card">
                <p class="meta">
                    Round {game.fermi.roundIndex + 1} / {game.fermi.totalRounds} ·
                    {game.fermi.phase} ·
                    {phaseMetaTimerLabel()}
                </p>
                {#if cq.image}
                    <div
                        class="question-layout"
                        class:question-layout--wide={questionLayoutWide}
                        bind:this={questionLayoutEl}
                    >
                        <figure class="question-figure">
                            <ImageHoverPreview
                                imageUrl={cq.image}
                                alt={cq.imageAlt ?? cq.prompt}
                            >
                                <img
                                    bind:this={questionImgEl}
                                    src={cq.image}
                                    alt={cq.imageAlt ?? cq.prompt}
                                    loading="lazy"
                                    class="question-image"
                                    onload={() => measureQuestionLayoutWide()}
                                />
                            </ImageHoverPreview>
                        </figure>
                        <div class="question-text">
                            <h2 class="prompt"><GlossaryText text={cq.prompt} /></h2>
                            {#if cq.unit && shouldShowQuestionUnit(cq.unit)}
                                <p class="unit">Unit: <GlossaryText text={cq.unit} /></p>
                            {/if}
                        </div>
                    </div>
                {:else}
                    <h2 class="prompt"><GlossaryText text={cq.prompt} /></h2>
                    {#if cq.unit && shouldShowQuestionUnit(cq.unit)}
                        <p class="unit">Unit: <GlossaryText text={cq.unit} /></p>
                    {/if}
                {/if}
            </section>
        {/if}

        {#if game.status === 'ACTIVE' && game.fermi.phase === 'ANSWERING' && game.fermi.currentQuestion}
            {#if mySlotIndex !== null}
                <LogEstimateSliders
                    axisMin={game.fermi.currentQuestion.axisMin}
                    axisMax={game.fermi.currentQuestion.axisMax}
                    syncKey={`${game.fermi.roundIndex}:${game.fermi.currentQuestion.id}`}
                    bind:guess
                    bind:low
                    bind:high
                    disabled={guessLocked}
                />
                <label class="reason">
                    <span class="reason-label">Reasoning (optional)</span>
                    <textarea bind:value={reasoning} rows="3" disabled={guessLocked}></textarea>
                </label>
                <div class="primary-quit-row">
                    <div class="primary-quit-leader" aria-hidden="true"></div>
                    <div class="primary-quit-main">
                        {#if guessLocked}
                            <p class="ok primary-quit-main-text">You are locked in for this round.</p>
                        {:else}
                            <Button variant="primary" onclick={handleSubmit}>Submit estimate</Button>
                        {/if}
                    </div>
                    <div class="primary-quit-aside">
                        {@render quitGameGhost()}
                    </div>
                </div>
            {/if}
        {:else if game.status === 'ACTIVE' && game.fermi.phase === 'DISCUSSION' && game.fermi.currentQuestion}
            <SharedNumberLine
                axisMin={game.fermi.currentQuestion.axisMin}
                axisMax={game.fermi.currentQuestion.axisMax}
                truth={null}
                players={game.players}
                submissions={game.fermi.submissions}
                showTruth={false}
                unit={game.fermi.currentQuestion.unit}
            />
            {#if mySlotIndex !== null && game.players.some((p) => p.slotIndex === mySlotIndex && p.name)}
                <div class="primary-quit-row">
                    <div class="primary-quit-leader" aria-hidden="true"></div>
                    <div class="primary-quit-main">
                        {#if readyToRevealDoneByMe}
                            <p class="dwell-wait meta primary-quit-main-text">
                                You're ready to reveal — proceeding when everyone agrees or when the last player's timer
                                ends.
                            </p>
                        {:else}
                            <Button variant="secondary" onclick={handleReadyToReveal}>Ready to Reveal</Button>
                        {/if}
                    </div>
                    <div class="primary-quit-aside">
                        {@render quitGameGhost()}
                    </div>
                </div>
            {/if}
        {:else if game.status === 'ACTIVE' && game.fermi.phase === 'REVEAL' && game.fermi.currentQuestion && 'truth' in game.fermi.currentQuestion}
            <SharedNumberLine
                axisMin={game.fermi.currentQuestion.axisMin}
                axisMax={game.fermi.currentQuestion.axisMax}
                truth={game.fermi.currentQuestion.truth}
                players={game.players}
                submissions={game.fermi.submissions}
                showTruth={true}
                unit={game.fermi.currentQuestion.unit}
                roundBreakdown={game.fermi.lastRoundBreakdown?.bySlot ?? null}
                cumulativeScores={game.fermi.scores}
            />
            <section class="answer-section" aria-labelledby="answer-heading">
                <h3 id="answer-heading" class="answer-section-title">Answer</h3>
                <p class="answer-value">
                    <strong title={describeFermiNumber(game.fermi.currentQuestion.truth)}
                        >{formatFermiNumber(game.fermi.currentQuestion.truth)}</strong
                    >
                    {#if game.fermi.currentQuestion.unit}
                        <span class="answer-unit">{game.fermi.currentQuestion.unit}</span>
                    {/if}
                </p>
                <TruthLaneStrip
                    axisMin={game.fermi.currentQuestion.axisMin}
                    axisMax={game.fermi.currentQuestion.axisMax}
                    truth={game.fermi.currentQuestion.truth}
                    unit={game.fermi.currentQuestion.unit}
                />
                {#if game.fermi.currentQuestion.answerExplanation?.trim()}
                    <p class="answer-explanation">
                        <GlossaryText text={game.fermi.currentQuestion.answerExplanation} />
                    </p>
                {/if}
            </section>
            {#if mySlotIndex !== null && game.players.some((p) => p.slotIndex === mySlotIndex && p.name)}
                <div class="primary-quit-row">
                    <div class="primary-quit-leader" aria-hidden="true"></div>
                    <div class="primary-quit-main">
                        {#if revealDwellDoneByMe}
                            <p class="dwell-wait meta primary-quit-main-text">
                                You're done dwelling — advance when everyone finishes or when the last player's timer
                                runs out.
                            </p>
                        {:else}
                            <Button variant="secondary" onclick={handleRevealDwellDone}>Done dwelling</Button>
                        {/if}
                    </div>
                    <div class="primary-quit-aside">
                        {@render quitGameGhost()}
                    </div>
                </div>
            {/if}
        {:else if game.status === 'ACTIVE' && game.fermi.phase === 'BETWEEN_ROUNDS'}
            <p class="meta">
                {#if secsLeft() > 0}
                    Next round in {secsLeft()}s
                {:else}
                    Starting next round…
                {/if}
            </p>
            {#if isHost}
                <div class="primary-quit-row">
                    <div class="primary-quit-leader" aria-hidden="true"></div>
                    <div class="primary-quit-main">
                        <Button variant="secondary" onclick={handleHostAdvance}>Skip</Button>
                    </div>
                    <div class="primary-quit-aside">
                        {@render quitGameGhost()}
                    </div>
                </div>
            {/if}
        {/if}

        {#if game.status === 'COMPLETED'}
            {@const winners = getFermiWinners(game)}
            {#if winners.length === 1}
                <p class="game-over-winner" role="status">
                    <span style:color={winners[0].color}>{winners[0].name}</span>
                    <span class="game-over-trophy" aria-hidden="true">🏆</span>
                    <span class="game-over-winner-suffix"> wins!</span>
                </p>
            {:else if winners.length > 1}
                <p class="game-over-winner" role="status">
                    {#each winners as w, i (w.slotIndex)}
                        {#if i > 0}
                            {#if i === winners.length - 1}
                                {#if winners.length === 2}
                                    <span class="game-over-winner-suffix"> and </span>
                                {:else}
                                    <span class="game-over-winner-suffix">, and </span>
                                {/if}
                            {:else}
                                <span class="game-over-winner-suffix">, </span>
                            {/if}
                        {/if}
                        <span style:color={w.color}>{w.name}</span>
                        <span class="game-over-trophy" aria-hidden="true">🏆</span>
                    {/each}
                    <span class="game-over-winner-suffix"> tie for the win!</span>
                </p>
            {/if}
        {/if}

        {#if error}
            <p class="err">{error}</p>
        {/if}
        {#if uiPhase === 'completed'}
            <div class="quit-row quit-row--play-again">
                <div class="help-quit-aside help-quit-aside--centered">
                    <Button
                        variant="ghost"
                        size="sm"
                        title="How to play (tutorial)"
                        customClass="quit-inline-touch"
                        onclick={() => (showInstructionsModal = true)}>Help</Button>
                    <Button variant="primary" size="sm" onclick={leaveToHome}>Play again</Button>
                </div>
            </div>
        {:else if showStandaloneFooterQuit}
            <div class="quit-row">
                <div class="primary-quit-row">
                    <div class="primary-quit-leader" aria-hidden="true"></div>
                    <div class="primary-quit-main" aria-hidden="true"></div>
                    <div class="primary-quit-aside">
                        {@render quitGameGhost()}
                    </div>
                </div>
            </div>
        {/if}
        {#if showInstructionsModal}
            <GameInstructionsModal
                tutorialCards={TUTORIAL_CARDS}
                gameTitle="Fermi Estimate Showdown"
                subtitle="Calibration party game"
                userName={myDisplayName ?? undefined}
                version={VERSION}
                oncomplete={() => (showInstructionsModal = false)}
                onclose={() => (showInstructionsModal = false)}
            />
        {/if}
        {#if uiPhase !== 'completed'}
            <ConfirmationModal
                isOpen={showQuitConfirm}
                title="Leave game?"
                message="You will return to the home page. The game continues for other players."
                confirmText="Quit"
                cancelText="Cancel"
                variant="danger"
                onconfirm={leaveToHome}
                oncancel={() => (showQuitConfirm = false)}
            />
        {/if}
    </div>
{:else}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading..." />
    </div>
{/if}

<style>
    .game-page {
        min-height: 100vh;
        padding: 1rem;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        width: 100%;
        max-width: min(2000px, 100%);
        margin: 0 auto;
    }
    .err {
        color: #f87171;
        margin: 0;
    }
    .slots {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
        justify-content: center;
    }
    .card {
        width: 100%;
        background: #18181b;
        border: 1px solid #3f3f46;
        border-radius: 0.75rem;
        padding: 1rem;
    }
    .card {
        font-size: 0.8rem;
        color: #a1a1aa;
        margin: 0 0 0.5rem;
    }
    .prompt {
        margin: 0;
        font-size: 1.15rem;
        line-height: 1.4;
    }
    .unit {
        margin: 0.5rem 0 0;
        font-size: 0.85rem;
        color: #d4d4d8;
    }
    .question-figure {
        margin: 0 0 0.75rem;
        padding: 0;
        border-radius: 0.5rem;
        overflow: hidden;
        border: 1px solid #3f3f46;
        background: #0a0a0b;
    }
    .question-layout .question-figure {
        margin-bottom: 0;
    }
    .question-layout {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .question-layout--wide {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
        gap: 1rem;
        align-items: start;
    }
    .question-layout--wide .question-figure {
        grid-column: 2;
        grid-row: 1;
        margin: 0;
        height: 14rem;
        max-height: 14rem;
        align-self: start;
    }
    .question-layout--wide .question-text {
        grid-column: 1;
        grid-row: 1;
        min-width: 0;
    }
    .question-image {
        display: block;
        width: 100%;
        max-height: 14rem;
        object-fit: cover;
    }
    .question-layout--wide .question-image {
        height: 100%;
        max-height: none;
        object-fit: cover;
        object-position: center;
    }
    .reason {
        box-sizing: border-box;
        width: 100%;
        max-width: min(2000px, 100%);
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        font-size: 0.85rem;
        color: #a1a1aa;
    }
    .reason-label {
        display: block;
        line-height: 1.35;
    }
    .reason textarea {
        border-radius: 0.5rem;
        border: 1px solid #52525b;
        background: #27272a;
        color: #fafafa;
        padding: 0.5rem;
        width: 100%;
        box-sizing: border-box;
        resize: vertical;
    }
    @media (min-width: 52rem) {
        .reason {
            flex-direction: row;
            align-items: flex-start;
            gap: 1rem 1.25rem;
        }
        .reason-label {
            flex: 0 1 11.5rem;
            padding-top: 0.45rem;
        }
        .reason textarea {
            flex: 1 1 0;
            width: auto;
            min-width: 0;
            min-height: 5rem;
        }
    }
    .ok {
        color: #4ade80;
        margin: 0;
    }
    .answer-section {
        box-sizing: border-box;
        width: 100%;
        max-width: min(60rem, 100%);
        align-self: stretch;
        margin: 1.25rem auto 1rem;
        padding: 1rem 1.1rem;
        background: #18181b;
        border: 1px solid #3f3f46;
        border-radius: 0.5rem;
    }

    .answer-section-title {
        margin: 0 0 0.5rem;
        font-size: 0.72rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #a1a1aa;
    }

    .answer-value {
        margin: 0 0 0.65rem;
        font-size: 1.25rem;
        line-height: 1.3;
        color: #fafafa;
    }

    .answer-value strong {
        font-weight: 700;
    }

    .answer-unit {
        margin-left: 0.35rem;
        font-size: 0.85rem;
        font-weight: 500;
        color: #a1a1aa;
    }

    .answer-explanation {
        margin: 0.75rem 0 0;
        font-size: 0.9rem;
        line-height: 1.5;
        color: #d4d4d8;
    }

    .game-over-winner {
        margin: 1rem 0 0;
        font-size: 1.1rem;
        font-weight: 600;
        text-align: center;
        color: #fafafa;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.35rem;
    }
    .game-over-trophy {
        font-size: 1.15rem;
        line-height: 1;
    }
    .game-over-winner-suffix {
        font-weight: 600;
        color: #e4e4e7;
    }
    .quit-row {
        margin-top: 0.5rem;
        box-sizing: border-box;
        width: 100%;
        max-width: min(2000px, 100%);
        align-self: stretch;
    }
    .quit-row--play-again {
        display: flex;
        justify-content: center;
    }
    .primary-quit-row {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 0.75rem;
        width: 100%;
        max-width: min(2000px, 100%);
    }
    @media (max-width: 36rem) {
        .primary-quit-row {
            grid-template-columns: 1fr auto;
        }
        .primary-quit-leader {
            display: none;
        }
    }
    .primary-quit-leader {
        min-width: 0;
    }
    .primary-quit-main {
        justify-self: center;
        min-width: 0;
        max-width: 100%;
        text-align: center;
    }
    .primary-quit-main-text {
        margin: 0;
    }
    .primary-quit-aside {
        justify-self: end;
    }
    .help-quit-aside {
        display: flex;
        flex-wrap: nowrap;
        align-items: center;
        justify-content: flex-end;
        gap: 0.35rem;
    }
    .help-quit-aside--centered {
        justify-content: center;
    }
    :global(.quit-inline-touch) {
        min-height: 44px;
    }
</style>
