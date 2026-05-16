<script lang="ts">
    import type { CharacterSheet } from '$lib/game/types';

    interface Props {
        sheet: CharacterSheet;
        emphasized?: boolean;
    }

    let { sheet, emphasized = false }: Props = $props();
</script>

<div
    class="rounded-lg border p-3 text-sm {emphasized
        ? 'border-amber-700/60 bg-amber-950/20'
        : 'border-stone-700 bg-stone-900/60'}"
>
    <h3 class="font-semibold text-amber-100">{sheet.name}</h3>
    <p class="text-stone-400">{sheet.race} {sheet.class} · Level {sheet.level}</p>
    <p class="mt-2">HP {sheet.hp.current}/{sheet.hp.max} · AC {sheet.ac} · {sheet.gold} gp</p>
    <p class="text-xs text-stone-500">
        STR {sheet.abilities.STR} DEX {sheet.abilities.DEX} CON {sheet.abilities.CON} INT {sheet.abilities.INT} WIS
        {sheet.abilities.WIS} CHA {sheet.abilities.CHA}
    </p>
    {#if sheet.conditions.length}
        <p class="mt-1 text-red-300">Conditions: {sheet.conditions.join(', ')}</p>
    {/if}
    {#if sheet.inventory.length}
        <p class="mt-2 text-stone-400">Gear: {sheet.inventory.map((i) => i.name).join(', ')}</p>
    {/if}
    {#if sheet.notes}
        <p class="mt-2 text-xs italic text-stone-500">{sheet.notes}</p>
    {/if}
</div>
