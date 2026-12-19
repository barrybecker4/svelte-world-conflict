<script lang="ts">
    import { onMount } from 'svelte';
    import { CollapsibleSidePanel, Panel } from 'shared-ui';
    import {
        campaignProgress,
        getLevel,
        LEVEL_QUIZZES,
        type LevelId,
        type LevelOutcomeFlags
    } from '#lib/campaign/index.js';
    import type { AttackerId } from '#lib/core/attackers/types.js';
    import AttackerPanel from '../AttackerPanel.svelte';
    import HashLadder from '../HashLadder.svelte';
    import HypertreeView from '../HypertreeView.svelte';
    import LatticePlot from '../LatticePlot.svelte';
    import MerkleTreeView from '../MerkleTreeView.svelte';
    import QuizMoment from '../QuizMoment.svelte';
    import ScenarioCards from '../ScenarioCards.svelte';
    import SchnorrDemo from '../SchnorrDemo.svelte';
    import SizeBars from '../SizeBars.svelte';
    import TicketBook from '../TicketBook.svelte';
    import ZCloudPlot from '../ZCloudPlot.svelte';
    import ToyBadge from '../lab/ToyBadge.svelte';
    import { audioSystem, playSoundSafe, SOUNDS } from '#lib/client/audio/index.js';
    import ModeChrome from '../ModeChrome.svelte';
    import { CAMPAIGN_TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import LevelIntro from './LevelIntro.svelte';
    import ReviewTheoryButton from './ReviewTheoryButton.svelte';
    import TradeOffCard from './TradeOffCard.svelte';

    interface Props {
        levelId: LevelId;
    }

    let { levelId }: Props = $props();

    type Phase = 'intro' | 'task' | 'attacker' | 'summary' | 'quiz' | 'done';

    const PHASES: Array<{ id: Phase; label: string }> = [
        { id: 'intro', label: 'Intro' },
        { id: 'task', label: 'Explore' },
        { id: 'attacker', label: 'Attacker' },
        { id: 'summary', label: 'Trade-off' },
        { id: 'quiz', label: 'Quiz' },
        { id: 'done', label: 'Done' }
    ];

    const level = $derived(getLevel(levelId)!);
    const quiz = $derived(LEVEL_QUIZZES[levelId]);

    let phase = $state<Phase>('intro');
    let flags = $state<LevelOutcomeFlags>({
        taskComplete: false,
        attackerSeen: false,
        quizCorrect: false,
        bonus: false
    });
    let earnedStars = $state(0);
    let sidePanelOpen = $state(false);
    // SSR markup is clickable before client handlers attach; e2e waits on this.
    let hydrated = $state(false);

    onMount(() => {
        hydrated = true;
    });

    const currentPhaseIndex = $derived(PHASES.findIndex(item => item.id === phase));

    function mapBot(attackerId: AttackerId): 'shor' | 'grover' | 'reuse' | 'lattice' | 'brute' | 'averaging' {
        if (attackerId === 'brute-force') return 'brute';
        if (attackerId === 'lattice-reduction') return 'lattice';
        if (attackerId === 'averaging') return 'averaging';
        if (attackerId === 'shor') return 'shor';
        if (attackerId === 'grover') return 'grover';
        return 'reuse';
    }

    function markTask(bonus = false) {
        flags = { ...flags, taskComplete: true, bonus: flags.bonus || bonus };
    }

    function markAttacker() {
        flags = { ...flags, attackerSeen: true };
    }

    function markQuiz(correct: boolean) {
        flags = { ...flags, quizCorrect: correct };
        earnedStars = campaignProgress.recordResult(levelId, flags);
        playSoundSafe(audioSystem, SOUNDS.LEVEL_DONE);
        phase = 'done';
    }

    function advanceFromTask() {
        if (!flags.taskComplete) return;
        phase = 'attacker';
    }
</script>

<div class="shell" data-testid={`level-shell-${levelId}`} data-hydrated={hydrated ? 'true' : 'false'}>
    <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="qday-campaign-level-main">
        {#snippet panel()}
            <nav class="level-nav" data-testid="campaign-level-nav" aria-label="Campaign level">
                <div class="title-row">
                    <h1>Solo campaign</h1>
                    <ToyBadge />
                </div>
                <p class="eyebrow">Level {levelId} of 7</p>
                <p class="level-title">{level.title}</p>
                <div class="nav-links">
                    <a href="/campaign" data-testid="level-nav-map">← Campaign map</a>
                    <a href="/">← Home</a>
                </div>
                <div class="icon-buttons">
                    <ModeChrome
                        gameTitle="Q-Day Campaign"
                        tutorialCards={CAMPAIGN_TUTORIAL_CARDS}
                        testid="level-mode-chrome"
                    />
                </div>
                <div class="theory">
                    <ReviewTheoryButton schemeId={level.schemeId} />
                </div>
            </nav>
        {/snippet}
        {#snippet main()}
            <header class="top">
                <div>
                    <p class="eyebrow">Level {levelId} of 7</p>
                    <h1>{level.title}</h1>
                </div>
                <div class="main-toy-label"><ToyBadge /></div>
            </header>

            <ol class="stepper" data-testid="level-stepper" aria-label="Level steps">
                {#each PHASES as step, index (step.id)}
                    {@const skipped = step.id === 'attacker' && index < currentPhaseIndex && !flags.attackerSeen}
                    <li
                        class:active={index === currentPhaseIndex}
                        class:completed={index < currentPhaseIndex && !skipped}
                        aria-current={index === currentPhaseIndex ? 'step' : undefined}
                    >
                        <span class="step-num">{skipped ? '–' : index < currentPhaseIndex ? '✓' : index + 1}</span>
                        <span>{step.label}</span>
                    </li>
                {/each}
            </ol>

            {#if phase === 'intro'}
                <Panel>
                    <LevelIntro title={level.title} body={level.intro} oncontinue={() => (phase = 'task')} />
                </Panel>
            {:else if phase === 'task'}
                <Panel>
                    <p class="hint" data-testid="level-task-hint">{level.taskHint}</p>
                    {#if levelId === 0}
                        <SchnorrDemo ontaskcomplete={() => markTask()} onattackerseen={() => markAttacker()} />
                    {:else if levelId === 1}
                        <HashLadder ontaskcomplete={reused => markTask(reused)} />
                    {:else if levelId === 2}
                        <MerkleTreeView ontaskcomplete={bonus => markTask(Boolean(bonus))} />
                    {:else if levelId === 3}
                        <HypertreeView ontaskcomplete={() => markTask()} oncollision={() => markTask(true)} />
                    {:else if levelId === 4}
                        <TicketBook ontaskcomplete={bonus => markTask(Boolean(bonus))} />
                    {:else if levelId === 5}
                        <ZCloudPlot ontaskcomplete={bonus => markTask(Boolean(bonus))} />
                    {:else if levelId === 6}
                        <LatticePlot ontaskcomplete={bonus => markTask(Boolean(bonus))} />
                    {:else}
                        <SizeBars />
                        <ScenarioCards ontaskcomplete={count => markTask(count >= 3)} />
                    {/if}
                    <div class="actions">
                        <button
                            type="button"
                            data-testid="level-to-attacker"
                            disabled={!flags.taskComplete}
                            onclick={advanceFromTask}
                        >
                            Continue to attacker →
                        </button>
                        {#if !flags.taskComplete}
                            <span class="lock-hint" data-testid="level-task-lock-hint">
                                Complete the hands-on step above to unlock.
                            </span>
                        {/if}
                    </div>
                </Panel>
            {:else if phase === 'attacker'}
                <Panel>
                    <AttackerPanel
                        initialBot={mapBot(level.attackers[0]!)}
                        schemeId={level.schemeId}
                        oncomplete={markAttacker}
                    />
                    <div class="actions">
                        <button type="button" data-testid="level-skip-attacker" onclick={() => (phase = 'summary')}>
                            {flags.attackerSeen ? 'Continue to trade-off →' : 'Skip attacker →'}
                        </button>
                    </div>
                </Panel>
            {:else if phase === 'summary'}
                <Panel>
                    <TradeOffCard takeaway={level.takeaway} tradeOff={level.tradeOff} />
                    <div class="actions">
                        <button type="button" data-testid="level-to-quiz" onclick={() => (phase = 'quiz')}>
                            Take the quiz →
                        </button>
                    </div>
                </Panel>
            {:else if phase === 'quiz'}
                <Panel>
                    <QuizMoment question={quiz} onanswered={markQuiz} />
                </Panel>
            {:else}
                <Panel>
                    <div class="complete-box">
                        <p class="done" data-testid="level-complete">
                            Level {levelId} complete — {earnedStars} star{earnedStars === 1 ? '' : 's'}.
                        </p>
                        <div class="star-breakdown" aria-label="Star breakdown">
                            <span class="star-pill" class:earned={flags.taskComplete}>✓ Hands-on exploration</span>
                            <span class="star-pill" class:earned={flags.attackerSeen}>
                                {flags.attackerSeen ? '✓ Attacker demo' : 'Attacker demo skipped'}
                            </span>
                            <span class="star-pill" class:earned={flags.quizCorrect || flags.bonus}>
                                ✓ Quiz{flags.bonus ? ' + bonus discovery' : ''}
                            </span>
                        </div>
                        <div class="actions">
                            <a href="/campaign" data-testid="level-back-map">← Back to campaign map</a>
                            {#if levelId < 7}
                                <a href={`/campaign/${levelId + 1}`} class="primary-link" data-testid="level-next">
                                    Next level →
                                </a>
                            {:else}
                                <a href="/practice" class="primary-link" data-testid="level-to-practice">
                                    Try Practice mode →
                                </a>
                            {/if}
                        </div>
                    </div>
                </Panel>
            {/if}
        {/snippet}
    </CollapsibleSidePanel>
</div>

<style>
    .shell {
        height: 100dvh;
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .shell :global(.qday-campaign-level-main) {
        overflow: auto;
        padding: 1rem 1.25rem 1.5rem;
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
    @media (max-width: 1024px) {
        .shell :global(.qday-campaign-level-main) {
            padding-top: calc(1rem + 44px + 0.5rem + env(safe-area-inset-top, 0px));
        }
    }
    .level-nav {
        padding: 1rem;
        color: #e5e7eb;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .title-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    .level-nav h1 {
        margin: 0;
        font-size: 1.35rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-200, #5eead4), var(--game-accent-500, #14b8a6));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }
    .level-title {
        margin: 0;
        font-size: 1rem;
        font-weight: 700;
        color: #ecfeff;
    }
    .nav-links {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
    }
    .nav-links a {
        min-height: 40px;
        padding: 0;
        border: none;
        background: transparent;
        color: var(--game-accent-300);
        font-size: 0.9rem;
    }
    .theory {
        display: flex;
    }
    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: 0.25rem;
        flex-wrap: wrap;
    }
    .top {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        flex-wrap: wrap;
    }
    .main-toy-label {
        display: none;
    }
    @media (max-width: 1024px) {
        .main-toy-label {
            display: flex;
        }
    }
    .shell :global(.qday-campaign-level-main) > :global(*) {
        max-width: 900px;
    }
    .eyebrow {
        margin: 0;
        font-size: 0.75rem;
        color: #94a3b8;
        text-transform: uppercase;
        letter-spacing: 0.06em;
    }
    h1 {
        margin: 0;
        font-size: 1.5rem;
        color: #ecfeff;
    }
    .stepper {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
    }
    .stepper li {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        padding: 0.25rem 0.55rem;
        border-radius: 999px;
        border: 1px solid #334155;
        background: #0f172a;
        color: #64748b;
        font-size: 0.76rem;
        font-weight: 600;
    }
    .stepper li.active {
        border-color: var(--game-accent-400);
        background: color-mix(in srgb, var(--game-accent-900) 45%, #0f172a);
        color: #ecfeff;
    }
    .stepper li.completed {
        border-color: color-mix(in srgb, #14b8a6 50%, #334155);
        color: #5eead4;
    }
    .step-num {
        font-variant-numeric: tabular-nums;
    }
    .hint {
        margin: 0 0 0.85rem;
        color: #94a3b8;
    }
    .actions {
        margin-top: 0.85rem;
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.65rem;
    }
    .lock-hint {
        font-size: 0.82rem;
        color: #94a3b8;
    }
    button,
    a {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        padding: 0.4rem 0.9rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: var(--game-accent-800);
        color: #ecfeff;
        font-weight: 600;
        text-decoration: none;
        cursor: pointer;
        touch-action: manipulation;
    }
    .primary-link {
        background: var(--game-accent-600, #0d9488);
        color: #042f2e;
        font-weight: 700;
    }
    button:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
    button:focus-visible,
    a:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .complete-box {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }
    .done {
        margin: 0;
        font-size: 1.15rem;
        font-weight: 700;
        color: var(--game-accent-300);
    }
    .star-breakdown {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
    }
    .star-pill {
        font-size: 0.78rem;
        font-weight: 600;
        padding: 0.22rem 0.6rem;
        border-radius: 999px;
        border: 1px solid #334155;
        color: #64748b;
    }
    .star-pill.earned {
        border-color: color-mix(in srgb, #14b8a6 55%, transparent);
        background: color-mix(in srgb, #14b8a6 16%, #0f172a);
        color: #5eead4;
    }
</style>
