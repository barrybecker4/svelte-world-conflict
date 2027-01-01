<script lang="ts">
    import { Button, GameInfoHeader, ConfirmationModal, GameInstructionsModal, RematchActions } from 'shared-ui';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import LogEstimateSliders from '#lib/components/LogEstimateSliders.svelte';
    import SharedNumberLine from '#lib/components/SharedNumberLine.svelte';
    import TruthLaneStrip from '#lib/components/TruthLaneStrip.svelte';
    import FermiPointsLeaderboard from '#lib/components/FermiPointsLeaderboard.svelte';
    import GlossaryText from '#lib/components/GlossaryText.svelte';
    import ImageHoverPreview from '#lib/components/ImageHoverPreview.svelte';
    import { describeFermiNumber, formatFermiNumber } from '#lib/game/formatNumber.js';
    import { shouldShowQuestionUnit } from '#lib/game/shouldShowQuestionUnit.js';
    import { phaseMetaTimerLabel, getFermiWinners } from '#lib/client/fermi/fermiPhaseUi.js';
    import type { FermiGameSession } from '#lib/client/fermi/useFermiGameSession.svelte';

    let {
        session,
        gameId
    }: {
        session: FermiGameSession;
        gameId: string;
    } = $props();

    const game = $derived(session.game!);
</script>

<div class="game-page" data-testid="game-interface">
    {#snippet quitGameGhost()}
        <div class="help-quit-aside">
            <Button
                variant="ghost"
                size="sm"
                title="How to play (tutorial)"
                customClass="quit-inline-touch"
                onclick={() => (session.showInstructionsModal = true)}>Help</Button
            >
            <Button
                variant="ghost"
                size="sm"
                title="Leave game (asks for confirmation)"
                customClass="quit-inline-touch"
                onclick={() => (session.showQuitConfirm = true)}>Quit</Button
            >
        </div>
    {/snippet}
    <div class="scoreboard-header">
        <GameInfoHeader
            {gameId}
            playerCount={session.joinedCount}
            maxPlayers={game.maxPlayers}
            isConnected={session.wsConnected}
            headline={session.uiPhase === 'completed' ? 'Game over' : 'Fermi Showdown'}
        >
            {#snippet subtitle()}
                <FermiPointsLeaderboard
                    players={game.players}
                    scores={game.fermi.scores}
                    mySlotIndex={session.mySlotIndex}
                />
            {/snippet}
        </GameInfoHeader>
    </div>

    {#if game.fermi.currentQuestion}
        {@const cq = game.fermi.currentQuestion}
        <section class="card">
            <p class="meta">
                Round {game.fermi.roundIndex + 1} / {game.fermi.totalRounds} ·
                {game.fermi.phase} ·
                {phaseMetaTimerLabel(game, session.tick)}
            </p>
            {#if cq.image}
                <div
                    class="question-layout"
                    class:question-layout--wide={session.questionLayoutWide}
                    bind:this={session.questionLayoutEl}
                >
                    <figure class="question-figure">
                        <ImageHoverPreview imageUrl={cq.image} alt={cq.imageAlt ?? cq.prompt}>
                            <img
                                bind:this={session.questionImgEl}
                                src={cq.image}
                                alt={cq.imageAlt ?? cq.prompt}
                                loading="lazy"
                                class="question-image"
                                onload={() => session.remeasureQuestionLayout()}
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
        {#if session.mySlotIndex !== null}
            <LogEstimateSliders
                axisMin={game.fermi.currentQuestion.axisMin}
                axisMax={game.fermi.currentQuestion.axisMax}
                syncKey={`${game.fermi.roundIndex}:${game.fermi.currentQuestion.id}`}
                bind:guess={session.guess}
                bind:low={session.low}
                bind:high={session.high}
                disabled={session.guessLocked}
            />
            <label class="reason">
                <span class="reason-label">Reasoning (optional)</span>
                <textarea bind:value={session.reasoning} rows="3" disabled={session.guessLocked}></textarea>
            </label>
            <div class="primary-quit-row">
                <div class="primary-quit-leader" aria-hidden="true"></div>
                <div class="primary-quit-main">
                    {#if session.guessLocked}
                        <p class="ok primary-quit-main-text">You are locked in for this round.</p>
                    {:else}
                        <Button variant="primary" onclick={session.handleSubmit}>Submit estimate</Button>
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
        {#if session.mySlotIndex !== null && game.players.some(p => p.slotIndex === session.mySlotIndex && p.name)}
            <div class="primary-quit-row">
                <div class="primary-quit-leader" aria-hidden="true"></div>
                <div class="primary-quit-main">
                    {#if session.readyToRevealDoneByMe}
                        <p class="dwell-wait meta primary-quit-main-text">
                            You're ready to reveal — proceeding when everyone agrees or when the last player's timer
                            ends.
                        </p>
                    {:else}
                        <Button variant="secondary" onclick={session.handleReadyToReveal}>Ready to Reveal</Button>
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
            mySlotIndex={session.mySlotIndex}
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
        {#if session.mySlotIndex !== null && game.players.some(p => p.slotIndex === session.mySlotIndex && p.name)}
            <div class="primary-quit-row">
                <div class="primary-quit-leader" aria-hidden="true"></div>
                <div class="primary-quit-main">
                    {#if session.revealDwellDoneByMe}
                        <p class="dwell-wait meta primary-quit-main-text">
                            You're ready to continue — the game will advance when everyone is ready or when the last
                            player's timer runs out.
                        </p>
                    {:else}
                        <Button variant="secondary" onclick={session.handleRevealDwellDone}>Ready to Continue</Button>
                    {/if}
                </div>
                <div class="primary-quit-aside">
                    {@render quitGameGhost()}
                </div>
            </div>
        {/if}
    {:else if game.status === 'ACTIVE' && game.fermi.phase === 'BETWEEN_ROUNDS'}
        <p class="meta">
            {#if session.secsLeft() > 0}
                Next round in {session.secsLeft()}s
            {:else}
                Starting next round…
            {/if}
        </p>
        {#if session.isHost}
            <div class="primary-quit-row">
                <div class="primary-quit-leader" aria-hidden="true"></div>
                <div class="primary-quit-main">
                    <Button variant="secondary" onclick={session.handleHostAdvance}>Skip</Button>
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

    {#if session.error}
        <p class="err">{session.error}</p>
    {/if}
    {#if session.uiPhase === 'completed'}
        <div class="quit-row quit-row--play-again">
            <div class="help-quit-aside help-quit-aside--centered">
                <Button
                    variant="ghost"
                    size="sm"
                    title="How to play (tutorial)"
                    customClass="quit-inline-touch"
                    onclick={() => (session.showInstructionsModal = true)}>Help</Button
                >
                <RematchActions
                    hasRematch={!!game.rematchGameId}
                    rematchBusy={session.rematchBusy}
                    rematchError={session.rematchError}
                    onRematch={() => void session.handleRematch()}
                    onJoinRematch={game.rematchGameId ? () => void session.handleJoinRematch() : undefined}
                />
                <Button variant="secondary" size="sm" onclick={session.leaveToHome}>Home</Button>
            </div>
        </div>
    {:else if session.standaloneFooterQuit}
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
    {#if session.showInstructionsModal}
        <GameInstructionsModal
            tutorialCards={TUTORIAL_CARDS}
            gameTitle="Fermi Estimate Showdown"
            subtitle="Calibration party game"
            userName={session.myDisplayName ?? undefined}
            version={VERSION}
            oncomplete={() => (session.showInstructionsModal = false)}
            onclose={() => (session.showInstructionsModal = false)}
        />
    {/if}
    {#if session.uiPhase !== 'completed'}
        <ConfirmationModal
            isOpen={session.showQuitConfirm}
            title="Leave game?"
            message="You will return to the home page. The game continues for other players."
            confirmText="Quit"
            cancelText="Cancel"
            variant="danger"
            onconfirm={session.leaveToHome}
            oncancel={() => (session.showQuitConfirm = false)}
        />
    {/if}
</div>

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
    .scoreboard-header {
        width: 100%;
        max-width: 28rem;
    }
    .err {
        color: #f87171;
        margin: 0;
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
