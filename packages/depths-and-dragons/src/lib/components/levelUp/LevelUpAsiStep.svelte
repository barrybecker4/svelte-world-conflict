<script lang="ts">
    import { Button } from 'shared-ui';
    import type { AbilityKey } from '@dnd/game-core/sheet/progression/levelUpTypes';
    import type { CharacterSheet } from '@dnd/game-core/types';

    interface Props {
        sheet: CharacterSheet;
        onCommit: (abilityAdd: Partial<Record<AbilityKey, number>>) => void;
    }

    let { sheet, onCommit }: Props = $props();

    const abilities: AbilityKey[] = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];
    let mode = $state<'plus2' | 'plus1'>('plus2');
    let plus2Stat = $state<AbilityKey>('STR');
    let plus1A = $state<AbilityKey>('STR');
    let plus1B = $state<AbilityKey>('DEX');

    function canAdd(key: AbilityKey, amount: number): boolean {
        return sheet.abilities[key] + amount <= 20;
    }

    function commitPlus2() {
        if (!canAdd(plus2Stat, 2)) return;
        onCommit({ [plus2Stat]: 2 });
    }

    function commitPlus1() {
        if (plus1A === plus1B) return;
        if (!canAdd(plus1A, 1) || !canAdd(plus1B, 1)) return;
        onCommit({ [plus1A]: 1, [plus1B]: 1 });
    }
</script>

<div class="level-up-step">
    <h3 class="text-lg font-semibold text-amber-100">Ability score improvement</h3>
    <p class="mt-2 text-sm text-stone-300">Increase one ability by 2, or two abilities by 1 each (max 20).</p>

    <div class="mt-4 flex gap-2">
        <Button variant={mode === 'plus2' ? 'primary' : 'ghost'} onclick={() => (mode = 'plus2')}>+2 to one</Button>
        <Button variant={mode === 'plus1' ? 'primary' : 'ghost'} onclick={() => (mode = 'plus1')}>+1 to two</Button>
    </div>

    {#if mode === 'plus2'}
        <label class="mt-4 block text-sm text-stone-300">
            Ability
            <select class="mt-1 w-full rounded border border-stone-600 bg-stone-900 p-2" bind:value={plus2Stat}>
                {#each abilities as key (key)}
                    <option value={key} disabled={!canAdd(key, 2)}>
                        {key} ({sheet.abilities[key]} → {sheet.abilities[key] + 2})
                    </option>
                {/each}
            </select>
        </label>
        <Button customClass="mt-4 w-full" size="lg" variant="primary" disabled={!canAdd(plus2Stat, 2)} onclick={commitPlus2}>
            Confirm ASI
        </Button>
    {:else}
        <div class="mt-4 grid gap-3 sm:grid-cols-2">
            <label class="text-sm text-stone-300">
                First +1
                <select class="mt-1 w-full rounded border border-stone-600 bg-stone-900 p-2" bind:value={plus1A}>
                    {#each abilities as key (key)}
                        <option value={key} disabled={!canAdd(key, 1)}>{key} ({sheet.abilities[key]})</option>
                    {/each}
                </select>
            </label>
            <label class="text-sm text-stone-300">
                Second +1
                <select class="mt-1 w-full rounded border border-stone-600 bg-stone-900 p-2" bind:value={plus1B}>
                    {#each abilities as key (key)}
                        <option value={key} disabled={!canAdd(key, 1) || key === plus1A}>
                            {key} ({sheet.abilities[key]})
                        </option>
                    {/each}
                </select>
            </label>
        </div>
        <Button
            customClass="mt-4 w-full"
            size="lg"
            variant="primary"
            disabled={plus1A === plus1B || !canAdd(plus1A, 1) || !canAdd(plus1B, 1)}
            onclick={commitPlus1}
        >
            Confirm ASI
        </Button>
    {/if}
</div>

<style>
    .level-up-step {
        width: 100%;
    }
</style>
