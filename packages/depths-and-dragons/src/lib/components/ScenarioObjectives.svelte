<script lang="ts">
    import type { GameRecord } from '$lib/game/types';
    import { getScenarioById } from '$lib/game/scenario/scenarioBank';
    import CollapsibleSection from './CollapsibleSection.svelte';

    interface Props {
        game: GameRecord;
    }

    let { game }: Props = $props();

    const scenario = $derived(getScenarioById(game.dnd.scenarioId));
    const progress = $derived(game.dnd.objectiveProgress);
</script>

{#if scenario}
    <CollapsibleSection title="Objectives" open={true}>
        <ul class="objectives-list mt-2 space-y-2 text-sm text-stone-300">
            <li class="objective-primary">
                <span class="objective-check" aria-hidden="true">
                    {progress?.primaryComplete ? '✓' : '○'}
                </span>
                <span>
                    <strong class="text-amber-200">{scenario.primaryObjective.title}</strong>
                    <span class="block text-xs text-stone-500">{scenario.primaryObjective.description}</span>
                </span>
            </li>
            {#each scenario.subquestObjectives as sq (sq.id)}
                <li class="objective-sub">
                    <span class="objective-check" aria-hidden="true">
                        {progress?.subquestsComplete?.includes(sq.id) ? '✓' : '○'}
                    </span>
                    <span>
                        {sq.title}
                        <span class="block text-xs text-stone-500">{sq.description}</span>
                    </span>
                </li>
            {/each}
        </ul>
    </CollapsibleSection>
{/if}

<style>
    .objectives-list {
        list-style: none;
        padding: 0;
        margin: 0;
    }
    .objective-primary,
    .objective-sub {
        display: flex;
        gap: 0.5rem;
        align-items: flex-start;
    }
    .objective-check {
        flex-shrink: 0;
        width: 1rem;
        color: rgb(251 191 36);
    }
</style>
