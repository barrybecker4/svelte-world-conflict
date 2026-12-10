<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { Button, CollapsibleSidePanel, ConfirmationModal, GameInstructionsModal } from 'shared-ui';
    import CoopBoard from '#lib/components/coop/CoopBoard.svelte';
    import CoopGameInfoPanel from '#lib/components/coop/CoopGameInfoPanel.svelte';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import ModeChrome from '#lib/components/ModeChrome.svelte';
    import { MIGRATE_TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import {
        createCoopState,
        reduce,
        playFullAiGame,
        DIFFICULTY_PRESETS,
        UI_DEFAULT_DIFFICULTY,
        isDifficulty,
        type CoopAction,
        type CoopState,
        type Difficulty
    } from '#lib/core/coop/index.js';

    let seedInput = $state('42');
    let difficulty = $state<Difficulty>(UI_DEFAULT_DIFFICULTY);
    let coop = $state<CoopState | null>(null);
    let runKey = $state(0);
    let busy = $state(false);
    let sidePanelOpen = $state(false);
    let showInstructions = $state(false);
    let showQuitConfirm = $state(false);
    let timerLeft = $state(0);

    const difficultyOptions = (['easy', 'standard', 'hard'] as Difficulty[]).map(id => DIFFICULTY_PRESETS[id]);

    function startPractice(seedOverride?: number) {
        const seed = seedOverride ?? Number.parseInt(seedInput, 10);
        const safeSeed = Number.isFinite(seed) ? seed : 42;
        seedInput = String(safeSeed);
        runKey += 1;
        coop = createCoopState({
            seed: safeSeed,
            difficulty,
            seats: [
                { slotIndex: 0, name: 'You', isAI: false },
                { slotIndex: 1, name: 'AI-1', isAI: true },
                { slotIndex: 2, name: 'AI-2', isAI: true },
                { slotIndex: 3, name: 'AI-3', isAI: true }
            ]
        });
    }

    onMount(() => {
        const diffParam = page.url.searchParams.get('difficulty');
        if (isDifficulty(diffParam)) difficulty = diffParam;
        const q = page.url.searchParams.get('seed');
        if (q !== null) {
            const parsed = Number.parseInt(q, 10);
            startPractice(Number.isFinite(parsed) ? parsed : 42);
        }
    });

    function apply(action: CoopAction) {
        if (!coop) return;
        busy = true;
        try {
            let next = reduce(coop, action);
            if (action.type === 'markReady') {
                next = reduce(next, { type: 'runAiTurn' });
                const humansReady = next.seats.filter(seat => !seat.isAI).every(seat => seat.ready);
                if (humansReady) {
                    next = reduce(next, { type: 'advanceEpoch' });
                }
            }
            coop = next;
        } finally {
            busy = false;
        }
    }

    function rematch() {
        startPractice();
    }

    function runAiOnlyDemo() {
        const seed = Number.parseInt(seedInput, 10);
        const safeSeed = Number.isFinite(seed) ? seed : 42;
        runKey += 1;
        coop = playFullAiGame(
            createCoopState({
                seed: safeSeed,
                difficulty,
                seats: [0, 1, 2, 3].map(slotIndex => ({
                    slotIndex,
                    name: `AI-${slotIndex}`,
                    isAI: true
                }))
            })
        );
    }

    function leavePractice() {
        showQuitConfirm = false;
        coop = null;
        void goto('/');
    }

    const isGameOver = $derived(coop != null && (coop.phase === 'won' || coop.phase === 'lost'));
</script>

<div class="practice-page" data-testid="practice-page">
    <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="qday-migrate-main">
        {#snippet panel()}
            {#if coop}
                {@const active = coop}
                <CoopGameInfoPanel
                    coop={active}
                    practice={true}
                    {timerLeft}
                    {isGameOver}
                    playerName="You"
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructions = true;
                    }}
                    onResign={() => {
                        sidePanelOpen = false;
                        showQuitConfirm = true;
                    }}
                />
            {:else}
                <div class="practice-nav" data-testid="practice-nav">
                    <div class="title-row">
                        <h1>Practice</h1>
                        <ToyBadge />
                    </div>
                    <p class="mode-label">Practice · offline</p>
                    <div class="icon-buttons">
                        <ModeChrome
                            gameTitle="Q-Day Practice"
                            tutorialCards={MIGRATE_TUTORIAL_CARDS}
                            testid="practice-mode-chrome"
                        />
                    </div>
                </div>
            {/if}
        {/snippet}
        {#snippet main()}
            <header class="top">
                {#if coop}
                    <div class="title-row">
                        <h1>Practice</h1>
                        <ToyBadge />
                    </div>
                {/if}
                <p>Offline Migrate Before Q-Day — same TOY reducer as multiplayer. No network. No real keys.</p>
                <div class="seed-row">
                    <label for="practice-seed">Seed</label>
                    <input
                        id="practice-seed"
                        data-testid="practice-seed"
                        bind:value={seedInput}
                        onkeydown={event => {
                            if (event.key === 'Enter') startPractice();
                        }}
                    />
                    <label for="practice-difficulty">Difficulty</label>
                    <select
                        id="practice-difficulty"
                        data-testid="practice-difficulty"
                        bind:value={difficulty}
                        disabled={coop != null && !isGameOver}
                    >
                        {#each difficultyOptions as preset (preset.id)}
                            <option value={preset.id}>{preset.label}</option>
                        {/each}
                    </select>
                    <button
                        type="button"
                        class="start-btn"
                        data-testid="practice-start"
                        onclick={() => startPractice()}
                    >
                        Start
                    </button>
                    <Button variant="secondary" onclick={runAiOnlyDemo} data-testid="practice-ai-demo">AI demo</Button>
                    <a class="back" href="/" data-testid="practice-home">Home</a>
                </div>
            </header>

            {#if coop}
                {@const active = coop}
                {#key runKey}
                    <CoopBoard
                        coop={active}
                        mySlotIndex={active.seats.find(seat => !seat.isAI)?.slotIndex ?? 0}
                        onAction={apply}
                        onRematch={rematch}
                        {busy}
                        planningSeconds={0}
                        bind:timerLeft
                    />
                {/key}
            {:else}
                <p class="hint">Pick a seed and difficulty, then start. Same seed → identical AI demo traces.</p>
            {/if}
        {/snippet}
    </CollapsibleSidePanel>
</div>

{#if showInstructions}
    <GameInstructionsModal
        tutorialCards={MIGRATE_TUTORIAL_CARDS}
        gameTitle="Migrate Before Q-Day"
        subtitle="Practice · toy signatures"
        userName="You"
        version={VERSION}
        oncomplete={() => (showInstructions = false)}
        onclose={() => (showInstructions = false)}
    />
{/if}

{#if showQuitConfirm}
    <ConfirmationModal
        isOpen={showQuitConfirm}
        title="Leave practice?"
        message="Return to the home screen? This run will be abandoned."
        confirmText="Leave"
        onconfirm={leavePractice}
        oncancel={() => (showQuitConfirm = false)}
    />
{/if}

<style>
    .practice-page {
        height: 100dvh;
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .practice-page :global(.qday-migrate-main) {
        overflow: auto;
        padding: 1rem 1.25rem 1.5rem;
        gap: 1.25rem;
    }
    @media (max-width: 1024px) {
        .practice-page :global(.qday-migrate-main) {
            padding-top: calc(1rem + 44px + 0.5rem + env(safe-area-inset-top, 0px));
        }
    }
    .practice-nav {
        padding: 1rem;
        color: #e5e7eb;
        display: flex;
        flex-direction: column;
        min-height: 100%;
        gap: 0.75rem;
    }
    .top {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        flex-shrink: 0;
    }
    .title-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    h1 {
        margin: 0;
        color: var(--game-accent-200);
    }
    .practice-nav h1 {
        font-size: 1.35rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-200, #5eead4), var(--game-accent-500, #14b8a6));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }
    .mode-label {
        margin: 0;
        font-size: 0.8rem;
        color: #94a3b8;
    }
    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: auto;
        flex-wrap: wrap;
    }
    p {
        margin: 0;
        color: #94a3b8;
    }
    .seed-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        align-items: center;
    }
    label {
        font-size: 0.85rem;
        color: #cbd5e1;
    }
    input {
        min-height: 44px;
        width: 6rem;
        padding: 0.35rem 0.5rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #e2e8f0;
    }
    input:focus-visible,
    select:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    select {
        min-height: 44px;
        padding: 0.35rem 0.5rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #e2e8f0;
    }
    select:disabled {
        opacity: 0.55;
    }
    .back {
        min-height: 44px;
        display: inline-flex;
        align-items: center;
        padding: 0 0.75rem;
        color: var(--game-accent-300);
        font-weight: 700;
        text-decoration: none;
    }
    .back:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
        border-radius: 0.25rem;
    }
    .hint {
        color: #64748b;
    }
    .start-btn {
        min-height: 44px;
        min-width: 44px;
        padding: 0.4rem 0.9rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: var(--game-accent-600, #0d9488);
        color: #042f2e;
        font-weight: 700;
        cursor: pointer;
        touch-action: manipulation;
    }
    .start-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
</style>
