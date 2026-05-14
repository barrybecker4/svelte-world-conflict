<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import { LoadingState, Button, GameInfoHeader, PlayerSlotCard, WaitingRoomStatusMessage, ConfirmationModal } from 'shared-ui';
    import { WebSocketClient } from 'multiplayer-framework/client';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { GameRecord, Submission } from '$lib/game/types';
    import LogEstimateSliders from '$lib/components/LogEstimateSliders.svelte';
    import SharedNumberLine from '$lib/components/SharedNumberLine.svelte';
    import TruthLaneStrip from '$lib/components/TruthLaneStrip.svelte';
    import FermiPointsLeaderboard from '$lib/components/FermiPointsLeaderboard.svelte';
    import { describeFermiNumber, formatFermiNumber } from '$lib/game/formatNumber';
    import { countOccupiedPendingSubmissions, countReadyToRevealUnacked, countRevealDwellUnacked } from '$lib/game/phases';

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
    let showQuitConfirm = $state(false);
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
        if (game.fermi.phase === 'ANSWERING' && countOccupiedPendingSubmissions(game) > 1) {
            return 'no time limit until one player is left';
        }
        if (game.fermi.phase === 'DISCUSSION' && countReadyToRevealUnacked(game) > 1) {
            return 'no countdown until one player is left';
        }
        if (game.fermi.phase === 'REVEAL' && countRevealDwellUnacked(game) > 1) {
            return 'no countdown until one player is left';
        }
        return `${secsLeft()}s`;
    }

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

    /** Inline Quit beside "Done dwelling" to save a row and reduce mis-taps on the footer Quit. */
    const inlineQuitWithRevealDwell = $derived.by(() => {
        if (game == null || mySlotIndex === null) return false;
        if (game.status !== 'ACTIVE' || game.fermi.phase !== 'REVEAL') return false;
        const cq = game.fermi.currentQuestion;
        if (!cq || !('truth' in cq)) return false;
        if (!game.players.some((p) => p.slotIndex === mySlotIndex && p.name)) return false;
        return !revealDwellDoneByMe;
    });

    onMount(() => {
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
    <div class="game-page">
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
            waitingText="The game starts automatically when every seat is filled. Share the game ID to invite players."
        />
        <div class="slots">
            {#each Array.from({ length: g.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
                <PlayerSlotCard {slotIndex} slotInfo={getSlotInfo(slotIndex)} />
            {/each}
        </div>
        <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
    </div>
{:else if (uiPhase === 'playing' || uiPhase === 'completed') && game}
    {@const g = game}
    <div class="game-page">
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
                    <figure class="question-figure">
                        <img
                            src={cq.image}
                            alt={cq.imageAlt ?? cq.prompt}
                            loading="lazy"
                            class="question-image"
                        />
                    </figure>
                {/if}
                <h2 class="prompt">{cq.prompt}</h2>
                {#if cq.unit}
                    <p class="unit">Unit: {cq.unit}</p>
                {/if}
            </section>
        {/if}

        {#if game.status === 'ACTIVE' && game.fermi.phase === 'ANSWERING' && game.fermi.currentQuestion}
            {#if mySlotIndex !== null}
                <LogEstimateSliders
                    axisMin={game.fermi.currentQuestion.axisMin}
                    axisMax={game.fermi.currentQuestion.axisMax}
                    bind:guess
                    bind:low
                    bind:high
                    disabled={guessLocked}
                />
                <label class="reason">
                    Reasoning (optional, shown in discussion)
                    <textarea bind:value={reasoning} rows="3" disabled={guessLocked}></textarea>
                </label>
                {#if guessLocked}
                    <p class="ok">You are locked in for this round.</p>
                {:else}
                    <Button variant="primary" onclick={handleSubmit}>Submit estimate</Button>
                {/if}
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
                {#if readyToRevealDoneByMe}
                    <p class="dwell-wait meta">You're ready to reveal — proceeding when everyone agrees or when the last player's timer ends.</p>
                {:else}
                    <Button variant="secondary" onclick={handleReadyToReveal}>Ready to Reveal</Button>
                {/if}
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
                    <p class="answer-explanation">{game.fermi.currentQuestion.answerExplanation}</p>
                {/if}
            </section>
            {#if mySlotIndex !== null && game.players.some((p) => p.slotIndex === mySlotIndex && p.name)}
                {#if revealDwellDoneByMe}
                    <p class="dwell-wait meta">You're done dwelling — advance when everyone finishes or when the last player's timer runs out.</p>
                {:else}
                    <div class="primary-quit-row">
                        <div class="primary-quit-leader" aria-hidden="true"></div>
                        <div class="primary-quit-main">
                            <Button variant="secondary" onclick={handleRevealDwellDone}>Done dwelling</Button>
                        </div>
                        <div class="primary-quit-aside">
                            <Button
                                variant="ghost"
                                size="sm"
                                title="Leave game (asks for confirmation)"
                                customClass="quit-inline-touch"
                                onclick={() => (showQuitConfirm = true)}>Quit</Button>
                        </div>
                    </div>
                {/if}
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
                <Button variant="secondary" onclick={handleHostAdvance}>Skip</Button>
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
        {#if uiPhase === 'completed' || !inlineQuitWithRevealDwell}
            <div class="quit-row">
                {#if uiPhase === 'completed'}
                    <Button variant="primary" size="sm" onclick={leaveToHome}>Play again</Button>
                {:else}
                    <Button variant="danger" size="sm" onclick={() => (showQuitConfirm = true)}>Quit</Button>
                {/if}
            </div>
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
    .question-image {
        display: block;
        width: 100%;
        max-height: 14rem;
        object-fit: cover;
    }
    .reason {
        width: 100%;
        max-width: min(2000px, 100%);
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        font-size: 0.85rem;
        color: #a1a1aa;
    }
    .reason textarea {
        border-radius: 0.5rem;
        border: 1px solid #52525b;
        background: #27272a;
        color: #fafafa;
        padding: 0.5rem;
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
    }
    .primary-quit-row {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 0.75rem;
        width: 100%;
        max-width: min(2000px, 100%);
    }
    .primary-quit-leader {
        min-width: 0;
    }
    .primary-quit-main {
        justify-self: center;
    }
    .primary-quit-aside {
        justify-self: end;
    }
    :global(.quit-inline-touch) {
        min-height: 44px;
    }
</style>
