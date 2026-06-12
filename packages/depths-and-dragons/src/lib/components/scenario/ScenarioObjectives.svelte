<script lang="ts">
    import type { GameRecord } from '@dnd/game-core/types';
    import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
    import {
        isObjectiveRevealed,
        normalizeObjectiveProgress
    } from '@dnd/game-core/scenario/objectiveProgress';

    interface Props {
        game: GameRecord;
    }

    let { game }: Props = $props();

    const scenario = $derived(getScenarioById(game.dnd.scenarioId));
    const progress = $derived(
        scenario
            ? normalizeObjectiveProgress(game.dnd.objectiveProgress, scenario)
            : undefined
    );
    const primaryRevealed = $derived(
        scenario &&
            progress &&
            isObjectiveRevealed(progress, scenario.primaryObjective.id)
    );
    const revealedSubquests = $derived(
        scenario?.subquestObjectives.filter(
            (sq) => progress && isObjectiveRevealed(progress, sq.id)
        ) ?? []
    );
    const revealedCustomObjectives = $derived(
        (progress?.customObjectives ?? []).filter(
            (objective) => progress && isObjectiveRevealed(progress, objective.id)
        )
    );
    const hasRevealedObjectives = $derived(
        primaryRevealed ||
            revealedSubquests.length > 0 ||
            revealedCustomObjectives.length > 0
    );
</script>

{#if scenario}
    <div class="objectives-section">
        <span class="objectives-label">Objectives</span>
        {#if !hasRevealedObjectives}
            <p class="objectives-empty">No objectives discovered yet.</p>
        {:else}
            <ul class="objectives-list">
                {#if primaryRevealed}
                    {@const done = progress?.primaryComplete ?? false}
                    <li class="objective-item" aria-label={done ? 'Completed objective' : 'Active objective'}>
                        <span
                            class="objective-check"
                            class:objective-check-done={done}
                            aria-hidden="true"
                        >
                            {done ? '✓' : '○'}
                        </span>
                        <span class="min-w-0" class:objective-text-done={done}>
                            <strong class="objective-primary">{scenario.primaryObjective.title}</strong>
                            <span class="objective-desc">{scenario.primaryObjective.description}</span>
                        </span>
                    </li>
                {/if}
                {#each revealedSubquests as sq (sq.id)}
                    {@const done = progress?.subquestsComplete?.includes(sq.id) ?? false}
                    <li class="objective-item" aria-label={done ? 'Completed objective' : 'Active objective'}>
                        <span
                            class="objective-check"
                            class:objective-check-done={done}
                            aria-hidden="true"
                        >
                            {done ? '✓' : '○'}
                        </span>
                        <span class="min-w-0" class:objective-text-done={done}>
                            <strong>{sq.title}</strong>
                            <span class="objective-desc">{sq.description}</span>
                        </span>
                    </li>
                {/each}
                {#each revealedCustomObjectives as objective (objective.id)}
                    <li class="objective-item" aria-label="Active objective">
                        <span class="objective-check" aria-hidden="true">○</span>
                        <span class="min-w-0">
                            <strong>{objective.title}</strong>
                            <span class="objective-desc">{objective.description}</span>
                        </span>
                    </li>
                {/each}
            </ul>
        {/if}
    </div>
{/if}

<style>
    .objectives-section {
        border-top: 1px solid #0d1526;
        padding: 0.65rem 0.75rem;
    }

    .objectives-label {
        font-size: 0.58rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: #5b8fc9;
    }

    .objectives-empty {
        font-size: 0.68rem;
        color: #4a6080;
        font-style: italic;
        margin: 0.3rem 0 0;
    }

    .objectives-list {
        list-style: none;
        padding: 0;
        margin: 0.5rem 0 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .objective-item {
        display: flex;
        gap: 0.5rem;
        align-items: flex-start;
        font-size: 0.75rem;
        color: #c9d1d9;
    }

    .objective-check {
        flex-shrink: 0;
        width: 1rem;
        font-weight: 700;
        color: #fbbf24;
    }

    .objective-check-done {
        color: #4ade80;
    }

    .objective-primary {
        color: #fde68a;
    }

    .objective-desc {
        display: block;
        font-size: 0.68rem;
        color: #64748b;
        margin-top: 0.15rem;
    }

    .objective-text-done {
        opacity: 0.75;
    }

    .objective-text-done strong,
    .objective-text-done .objective-desc {
        text-decoration: line-through;
        text-decoration-color: #475569;
    }
</style>
