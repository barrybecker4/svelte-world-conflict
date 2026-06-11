<script lang="ts">
    import type { GameRecord } from '@dnd/game-core/types';
    import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
    import {
        isObjectiveRevealed,
        normalizeObjectiveProgress
    } from '@dnd/game-core/scenario/objectiveProgress';
    import CollapsibleSection from '../shared/CollapsibleSection.svelte';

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
    <CollapsibleSection title="Objectives" open={true}>
        {#if !hasRevealedObjectives}
            <p class="objectives-empty">No objectives discovered yet.</p>
        {:else}
            <ul class="objectives-list mt-2 space-y-2 text-sm text-stone-300">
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
                            <strong class="text-amber-200"
                                >{scenario.primaryObjective.title}</strong
                            >
                            <span class="block text-xs text-stone-500"
                                >{scenario.primaryObjective.description}</span
                            >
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
                            <span class="block text-xs text-stone-500">{sq.description}</span>
                        </span>
                    </li>
                {/each}
                {#each revealedCustomObjectives as objective (objective.id)}
                    <li class="objective-item" aria-label="Active objective">
                        <span class="objective-check" aria-hidden="true">○</span>
                        <span class="min-w-0">
                            <strong>{objective.title}</strong>
                            <span class="block text-xs text-stone-500">{objective.description}</span>
                        </span>
                    </li>
                {/each}
            </ul>
        {/if}
    </CollapsibleSection>
    </div>
{/if}

<style>
    .objectives-section {
        border-top: 1px solid #0d1526;
        padding: 0.65rem 0.75rem;
    }

    .objectives-empty {
        font-size: 0.68rem;
        color: #0f1e38;
        font-style: italic;
        margin: 0.25rem 0 0;
    }

    .objectives-list {
        list-style: none;
        padding: 0;
        margin: 0;
    }
    .objective-item {
        display: flex;
        gap: 0.5rem;
        align-items: flex-start;
    }
    .objective-check {
        flex-shrink: 0;
        width: 1rem;
        font-weight: 700;
        color: rgb(251 191 36);
    }
    .objective-check-done {
        color: rgb(74 222 128);
    }
    .objective-text-done {
        opacity: 0.75;
    }
    .objective-text-done strong,
    .objective-text-done .block {
        text-decoration: line-through;
        text-decoration-color: rgb(120 113 108);
    }
</style>
