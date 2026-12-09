<script lang="ts">
    import { Panel } from 'shared-ui';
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
        earnedStars = campaignProgress.recordResult(levelId, {
            ...flags,
            quizCorrect: correct
        });
        phase = 'done';
    }

    function advanceFromTask() {
        if (!flags.taskComplete) return;
        phase = 'attacker';
    }
</script>

<div class="shell" data-testid={`level-shell-${levelId}`}>
    <header class="top">
        <ToyBadge />
        <div>
            <p class="eyebrow">Level {levelId}</p>
            <h1>{level.title}</h1>
        </div>
        <ModeChrome gameTitle="Q-Day Campaign" tutorialCards={CAMPAIGN_TUTORIAL_CARDS} testid="level-mode-chrome" />
        <ReviewTheoryButton schemeId={level.schemeId} />
    </header>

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
                <HashLadder />
                <button type="button" data-testid="level-task-done" onclick={() => markTask()}>
                    Mark task complete
                </button>
            {:else if levelId === 2}
                <MerkleTreeView />
                <button type="button" data-testid="level-task-done" onclick={() => markTask()}>
                    Mark task complete
                </button>
            {:else if levelId === 3}
                <HypertreeView ontaskcomplete={() => markTask()} oncollision={() => markTask(true)} />
            {:else if levelId === 4}
                <TicketBook />
                <button type="button" data-testid="level-task-done" onclick={() => markTask(true)}>
                    Mark careful-path complete
                </button>
            {:else if levelId === 5}
                <ZCloudPlot />
                <button type="button" data-testid="level-task-done" onclick={() => markTask(true)}>
                    Mark rejection insight complete
                </button>
            {:else if levelId === 6}
                <LatticePlot />
                <button type="button" data-testid="level-task-done" onclick={() => markTask(true)}>
                    Mark basis insight complete
                </button>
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
                    Continue to attacker
                </button>
            </div>
        </Panel>
    {:else if phase === 'attacker'}
        <Panel>
            <AttackerPanel
                initialBot={mapBot(level.attackers[0]!)}
                oncomplete={() => {
                    markAttacker();
                    phase = 'summary';
                }}
            />
            <button
                type="button"
                data-testid="level-skip-attacker"
                onclick={() => {
                    markAttacker();
                    phase = 'summary';
                }}
            >
                Continue
            </button>
        </Panel>
    {:else if phase === 'summary'}
        <Panel>
            <TradeOffCard takeaway={level.takeaway} tradeOff={level.tradeOff} />
            <button type="button" data-testid="level-to-quiz" onclick={() => (phase = 'quiz')}> Take the quiz </button>
        </Panel>
    {:else if phase === 'quiz'}
        <Panel>
            <QuizMoment question={quiz} onanswered={markQuiz} />
        </Panel>
    {:else}
        <Panel>
            <p class="done" data-testid="level-complete">
                Level {levelId} complete — {earnedStars} star{earnedStars === 1 ? '' : 's'}.
            </p>
            <a href="/campaign" data-testid="level-back-map">Back to campaign map</a>
            {#if levelId < 7}
                <a href={`/campaign/${levelId + 1}`} data-testid="level-next">Next level</a>
            {/if}
        </Panel>
    {/if}
</div>

<style>
    .shell {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        max-width: 900px;
        margin: 0 auto;
        padding: 1rem 1rem 2.5rem;
    }
    .top {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        flex-wrap: wrap;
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
    .hint {
        margin: 0 0 0.85rem;
        color: #94a3b8;
    }
    .actions {
        margin-top: 0.85rem;
    }
    button,
    a {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        padding: 0.4rem 0.85rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: var(--game-accent-800);
        color: #ecfeff;
        font-weight: 600;
        text-decoration: none;
        cursor: pointer;
        touch-action: manipulation;
        margin-right: 0.5rem;
        margin-top: 0.5rem;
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
    .done {
        margin: 0 0 0.75rem;
        font-size: 1.1rem;
        font-weight: 700;
        color: var(--game-accent-300);
    }
</style>
