<script lang="ts">
    import type { CharacterSheet } from '$lib/game/types';
    import CharacterSheetView from './CharacterSheet.svelte';

    interface Props {
        sheets: Record<string, CharacterSheet>;
        ownSlot: number;
    }

    let { sheets, ownSlot }: Props = $props();
    let expanded = $state(false);

    const others = $derived(
        Object.entries(sheets).filter(([slot]) => parseInt(slot, 10) !== ownSlot)
    );
</script>

{#if others.length > 0}
    <div class="party-sheets-toggle rounded-lg border border-stone-700">
        <button
            type="button"
            class="w-full px-3 py-2 text-left text-sm font-medium text-stone-300 hover:bg-stone-800"
            onclick={() => (expanded = !expanded)}
        >
            Party sheets ({others.length}) {expanded ? '▼' : '▶'}
        </button>
    </div>
    {#if expanded}
        {#each others as [, sheet] (sheet.id)}
            <CharacterSheetView {sheet} fixedWidth />
        {/each}
    {/if}
{/if}

<style>
    .party-sheets-toggle {
        grid-column: 1 / -1;
    }
</style>
