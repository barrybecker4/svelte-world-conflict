<script lang="ts">
    import { onDestroy, onMount } from 'svelte';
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
        recordFullAiGame,
        DIFFICULTY_PRESETS,
        UI_DEFAULT_DIFFICULTY,
        isDifficulty,
        type AiDemoFrame,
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

    // Animated AI demo state
    let demoFrames = $state<AiDemoFrame[] | null>(null);
    let demoIndex = $state(0);
    let demoPlaying = $state(false);
    let demoShowRecap = $state(false);
    let demoTimer: ReturnType<typeof setInterval> | null = null;

    const difficultyOptions = (['easy', 'standard', 'hard'] as Difficulty[]).map(id => DIFFICULTY_PRESETS[id]);
    const activePreset = $derived(DIFFICULTY_PRESETS[difficulty]);
    const isDemoActive = $derived(demoFrames !== null);
    const activeDemoFrame = $derived(demoFrames ? (demoFrames[demoIndex] ?? null) : null);
    const activeCoop = $derived(activeDemoFrame ? activeDemoFrame.state : coop);
    const demoCaption = $derived(activeDemoFrame?.caption ?? '');
    const demoAtEnd = $derived(demoFrames !== null && demoIndex >= demoFrames.length - 1);
    const highlightWalletId = $derived.by(() => {
        if (!demoFrames || demoIndex <= 0) return null;
        const previous = demoFrames[demoIndex - 1]?.state;
        const current = demoFrames[demoIndex]?.state;
        if (!previous || !current) return null;
        const changed = current.wallets.find((wallet, index) => {
            const before = previous.wallets[index];
            if (!before) return false;
            return (
                before.migrated !== wallet.migrated ||
                before.chosenScheme !== wallet.chosenScheme ||
                before.scheme !== wallet.scheme ||
                before.value !== wallet.value
            );
        });
        return changed?.id ?? null;
    });
    const isGameOver = $derived(activeCoop != null && (activeCoop.phase === 'won' || activeCoop.phase === 'lost'));

    function stopDemoTimer() {
        if (demoTimer) {
            clearInterval(demoTimer);
            demoTimer = null;
        }
        demoPlaying = false;
    }

    function clearDemo() {
        stopDemoTimer();
        demoFrames = null;
        demoIndex = 0;
        demoShowRecap = false;
    }

    function startDemoPlayback() {
        stopDemoTimer();
        if (!demoFrames || demoIndex >= demoFrames.length - 1) return;
        demoShowRecap = false;
        demoPlaying = true;
        demoTimer = setInterval(() => {
            if (!demoFrames || demoIndex >= demoFrames.length - 1) {
                stopDemoTimer();
                return;
            }
            demoIndex += 1;
            if (demoIndex >= demoFrames.length - 1) {
                stopDemoTimer();
            }
        }, 900);
    }

    function toggleDemoPlay() {
        if (!demoFrames) return;
        if (demoPlaying) {
            stopDemoTimer();
            return;
        }
        if (demoIndex >= demoFrames.length - 1) {
            demoIndex = 0;
        }
        startDemoPlayback();
    }

    function stepDemo(delta: number) {
        if (!demoFrames) return;
        stopDemoTimer();
        demoShowRecap = false;
        demoIndex = Math.max(0, Math.min(demoFrames.length - 1, demoIndex + delta));
    }

    function skipDemoToEnd() {
        if (!demoFrames) return;
        stopDemoTimer();
        demoIndex = demoFrames.length - 1;
        demoShowRecap = true;
    }

    function handleDemoKeys(event: KeyboardEvent) {
        if (!demoFrames) return;
        const target = event.target;
        if (
            target instanceof HTMLElement &&
            (target.tagName === 'INPUT' ||
                target.tagName === 'SELECT' ||
                target.tagName === 'TEXTAREA' ||
                target.isContentEditable)
        ) {
            return;
        }
        if (event.key === 'ArrowRight') {
            event.preventDefault();
            stepDemo(1);
            return;
        }
        if (event.key === 'ArrowLeft') {
            event.preventDefault();
            stepDemo(-1);
            return;
        }
        if (event.key === 'Home') {
            event.preventDefault();
            stepDemo(-demoIndex);
            return;
        }
        if (event.key === ' ' && !(target instanceof HTMLElement && target.tagName === 'BUTTON')) {
            event.preventDefault();
            toggleDemoPlay();
        }
    }

    function randomizeSeed() {
        seedInput = String(Math.floor(1 + Math.random() * 9999));
    }

    function startPractice(seedOverride?: number) {
        clearDemo();
        const seed = seedOverride ?? Number.parseInt(seedInput, 10);
        const safeSeed = Number.isFinite(seed) ? seed : 42;
        seedInput = String(safeSeed);
        runKey += 1;
        coop = createCoopState({
            seed: safeSeed,
            difficulty,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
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

    $effect(() => {
        if (!demoFrames) return;
        window.addEventListener('keydown', handleDemoKeys);
        return () => window.removeEventListener('keydown', handleDemoKeys);
    });

    onDestroy(() => {
        stopDemoTimer();
    });

    function apply(action: CoopAction) {
        if (!coop || isDemoActive) return;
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
        if (!activeCoop) return;
        seedInput = String(activeCoop.seed);
        difficulty = activeCoop.difficulty;
        if (isDemoActive) {
            runAiOnlyDemo();
            return;
        }
        startPractice();
    }

    function runAiOnlyDemo() {
        const seed = Number.parseInt(seedInput, 10);
        const safeSeed = Number.isFinite(seed) ? seed : 42;
        seedInput = String(safeSeed);
        runKey += 1;
        coop = null;
        demoFrames = recordFullAiGame(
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
        demoIndex = 0;
        demoShowRecap = false;
        stopDemoTimer();
    }

    function leavePractice() {
        showQuitConfirm = false;
        clearDemo();
        coop = null;
        void goto('/');
    }
</script>

<div class="practice-page" data-testid="practice-page">
    <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="qday-migrate-main">
        {#snippet panel()}
            {#if activeCoop}
                {@const active = activeCoop}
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
                    <p class="mode-label">Solo vs Q-Day · offline</p>
                    <p class="nav-blurb">
                        Migrate a 5-wallet portfolio onto post-quantum signatures before quantum pressure drains your
                        vaults.
                    </p>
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
                <div class="seed-row">
                    <label for="practice-difficulty">Difficulty</label>
                    <select id="practice-difficulty" data-testid="practice-difficulty" bind:value={difficulty}>
                        {#each difficultyOptions as preset (preset.id)}
                            <option value={preset.id}>{preset.label}</option>
                        {/each}
                    </select>
                    <label for="practice-seed">Seed</label>
                    <input
                        id="practice-seed"
                        data-testid="practice-seed"
                        bind:value={seedInput}
                        onkeydown={event => {
                            if (event.key === 'Enter') startPractice();
                        }}
                    />
                    <button
                        type="button"
                        class="ghost-btn"
                        data-testid="practice-random-seed"
                        onclick={randomizeSeed}
                        title="Pick a new random portfolio seed"
                    >
                        Random
                    </button>
                    <button
                        type="button"
                        class="start-btn"
                        data-testid="practice-start"
                        onclick={() => startPractice()}
                    >
                        {activeCoop ? 'New run' : 'Start'}
                    </button>
                    <Button variant="secondary" onclick={runAiOnlyDemo} data-testid="practice-ai-demo">
                        Watch AI demo
                    </Button>
                    <a class="back" href="/" data-testid="practice-home">← Home</a>
                </div>
            </header>

            {#if demoFrames && activeCoop}
                <div class="demo-bar" data-testid="ai-demo-controls" role="region" aria-label="AI demo playback">
                    <div class="demo-copy">
                        <span class="demo-label">
                            <strong>AI demo</strong> · Step {demoIndex + 1}/{demoFrames.length} (Epoch {activeCoop.epoch})
                        </span>
                        <p class="demo-caption" data-testid="demo-caption" aria-live="polite">{demoCaption}</p>
                        <p class="demo-hint">Use Back and Step to inspect each action. Arrow keys work too.</p>
                    </div>
                    <div class="demo-actions">
                        <button
                            type="button"
                            class="ghost-btn"
                            data-testid="demo-prev"
                            disabled={demoIndex <= 0}
                            onclick={() => stepDemo(-1)}
                        >
                            ← Back
                        </button>
                        <button type="button" class="ghost-btn" data-testid="demo-toggle" onclick={toggleDemoPlay}>
                            {demoPlaying ? 'Pause' : demoAtEnd ? 'Replay' : 'Play'}
                        </button>
                        <button
                            type="button"
                            class="ghost-btn step-btn"
                            data-testid="demo-next"
                            disabled={demoAtEnd}
                            onclick={() => stepDemo(1)}
                        >
                            Step →
                        </button>
                        {#if demoAtEnd && !demoShowRecap}
                            <button
                                type="button"
                                class="ghost-btn"
                                data-testid="demo-show-recap"
                                onclick={() => (demoShowRecap = true)}
                            >
                                View recap
                            </button>
                        {/if}
                        <button
                            type="button"
                            class="ghost-btn"
                            data-testid="demo-skip"
                            disabled={demoAtEnd && demoShowRecap}
                            onclick={skipDemoToEnd}
                        >
                            Skip to recap
                        </button>
                    </div>
                </div>
            {/if}

            {#if activeCoop}
                {@const active = activeCoop}
                {#key runKey}
                    <CoopBoard
                        coop={active}
                        mySlotIndex={isDemoActive ? null : (active.seats.find(seat => !seat.isAI)?.slotIndex ?? 0)}
                        onAction={apply}
                        onRematch={rematch}
                        {busy}
                        readOnly={isDemoActive}
                        suppressRecap={isDemoActive && !demoShowRecap}
                        highlightWalletId={isDemoActive ? highlightWalletId : null}
                        planningSeconds={0}
                        bind:timerLeft
                    />
                {/key}
            {:else}
                <section class="briefing" data-testid="practice-briefing">
                    <div class="briefing-head">
                        <h2>Migrate Before Q-Day</h2>
                        <div class="main-toy-label"><ToyBadge /></div>
                    </div>
                    <p class="lead">
                        Five wallets. One quantum clock. Save at least <strong>half the starting value</strong> before Q-Day.
                        You’re playing solo, and every migration is yours.
                    </p>
                    <ul class="rules">
                        <li>
                            <strong>Watch exposure:</strong> wallets with lower <code>Q≥</code> thresholds start losing value
                            first — triage them early. (Toy thresholds; real exposure is a revealed public key.)
                        </li>
                        <li>
                            <strong>Choose a fit:</strong> a cold vault can afford a large signature. A payment channel needs
                            small ones. Your four TOY upgrades are not active Bitcoin signature rules.
                        </li>
                        <li>
                            <strong>Budget block bytes:</strong> SLH-DSA-128s (SPHINCS+) is ~123× a Schnorr signature — spend
                            carefully; unused bytes carry over on Standard &amp; Hard.
                        </li>
                    </ul>

                    <div class="preset-grid" role="radiogroup" aria-label="Difficulty presets">
                        {#each difficultyOptions as preset (preset.id)}
                            <button
                                type="button"
                                class="preset-card"
                                class:selected={difficulty === preset.id}
                                role="radio"
                                aria-checked={difficulty === preset.id}
                                onclick={() => (difficulty = preset.id)}
                            >
                                <div class="preset-top">
                                    <strong>{preset.label}</strong>
                                    <span class="preset-cap">
                                        {preset.migrationsPerEpoch === null
                                            ? 'Uncapped'
                                            : `${preset.migrationsPerEpoch}/epoch`}
                                    </span>
                                </div>
                                <p>{preset.blurb}</p>
                                <span class="preset-meta">
                                    {preset.blockBytesPerEpoch.toLocaleString()} B/epoch · Q-Day at {preset.qDayThreshold}
                                </span>
                            </button>
                        {/each}
                    </div>

                    <div class="briefing-cta">
                        <button type="button" class="start-btn start-lg" onclick={() => startPractice()}>
                            Start {activePreset.label} practice
                        </button>
                        <Button variant="secondary" onclick={runAiOnlyDemo}>Watch AI demo</Button>
                    </div>
                </section>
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
        gap: 1rem;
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
        gap: 0.75rem;
    }
    .nav-blurb {
        font-size: 0.84rem;
        color: #94a3b8;
        line-height: 1.45;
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
        margin-top: 0.25rem;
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
        font-size: 0.82rem;
        color: #94a3b8;
    }
    input {
        min-height: 40px;
        width: 5.5rem;
        padding: 0.3rem 0.5rem;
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
        min-height: 40px;
        padding: 0.3rem 0.5rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #e2e8f0;
    }
    select:disabled {
        opacity: 0.55;
    }
    .ghost-btn {
        min-height: 40px;
        padding: 0.3rem 0.7rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #cbd5e1;
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
    }
    .ghost-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }
    .ghost-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .back {
        min-height: 40px;
        display: inline-flex;
        align-items: center;
        padding: 0 0.65rem;
        color: var(--game-accent-300);
        font-weight: 600;
        font-size: 0.86rem;
        text-decoration: none;
        margin-left: auto;
    }
    .back:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
        border-radius: 0.25rem;
    }
    .start-btn {
        min-height: 40px;
        min-width: 44px;
        padding: 0.35rem 0.9rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: var(--game-accent-600, #0d9488);
        color: #042f2e;
        font-weight: 700;
        cursor: pointer;
        touch-action: manipulation;
    }
    .start-lg {
        min-height: 46px;
        padding: 0.5rem 1.15rem;
        font-size: 0.95rem;
    }
    .start-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .demo-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        flex-wrap: wrap;
        padding: 0.55rem 0.85rem;
        border-radius: 0.5rem;
        border: 1px solid color-mix(in srgb, var(--game-accent-500) 45%, #334155);
        background: color-mix(in srgb, var(--game-accent-900) 35%, #0f172a);
        position: sticky;
        top: 0;
        z-index: 2;
    }
    .demo-copy {
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
        min-width: min(100%, 18rem);
        flex: 1;
    }
    .demo-label {
        font-size: 0.85rem;
        color: #e2e8f0;
        font-variant-numeric: tabular-nums;
    }
    .demo-label strong {
        color: var(--game-accent-300);
    }
    .demo-caption {
        margin: 0;
        font-size: 0.84rem;
        color: #f8fafc;
        line-height: 1.35;
    }
    .demo-hint {
        margin: 0;
        font-size: 0.74rem;
        color: #94a3b8;
    }
    .demo-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
    }
    .step-btn {
        border-color: var(--game-accent-500);
        color: #ecfeff;
        background: color-mix(in srgb, var(--game-accent-800) 55%, #0f172a);
    }
    .briefing {
        max-width: 52rem;
        padding: 1.25rem 1.4rem;
        border-radius: 0.7rem;
        border: 1px solid #334155;
        background: color-mix(in srgb, #0f172a 85%, transparent);
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
    .briefing-head {
        display: flex;
        align-items: center;
        gap: 0.6rem;
    }
    .briefing-head h2 {
        margin: 0;
        font-size: 1.3rem;
        color: #f8fafc;
    }
    .lead {
        color: #cbd5e1;
        line-height: 1.5;
    }
    .rules {
        margin: 0;
        padding-left: 1.15rem;
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
        color: #cbd5e1;
        font-size: 0.9rem;
        line-height: 1.45;
    }
    .rules strong {
        color: var(--game-accent-200);
    }
    .rules code {
        color: #fde68a;
    }
    .preset-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(13.5rem, 1fr));
        gap: 0.65rem;
    }
    .preset-card {
        text-align: left;
        padding: 0.75rem 0.85rem;
        border-radius: 0.55rem;
        border: 1px solid #334155;
        background: #0b1220;
        color: #e2e8f0;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
    }
    .preset-card.selected {
        border-color: var(--game-accent-400);
        background: color-mix(in srgb, var(--game-accent-900) 40%, #0f172a);
        box-shadow: 0 0 0 1px var(--game-accent-500);
    }
    .preset-card:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .preset-top {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 0.5rem;
    }
    .preset-cap {
        font-size: 0.74rem;
        color: var(--game-accent-300);
        font-weight: 700;
    }
    .preset-card p {
        font-size: 0.8rem;
        line-height: 1.35;
    }
    .preset-meta {
        font-size: 0.74rem;
        color: #64748b;
        margin-top: 0.15rem;
    }
    .briefing-cta {
        display: flex;
        flex-wrap: wrap;
        gap: 0.65rem;
        align-items: center;
    }
    .main-toy-label {
        display: none;
    }
    @media (max-width: 1024px) {
        .main-toy-label {
            display: flex;
        }
    }
</style>
