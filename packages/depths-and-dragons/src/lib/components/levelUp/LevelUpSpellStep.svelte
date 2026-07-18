<script lang="ts">
    import { Button } from 'shared-ui';
    import { spellOptionsForClass, spellsKnownGainAtLevel } from '@dnd/game-core/sheet/progression/spellOptions';
    import type { CharacterSheet, Spell } from '@dnd/game-core/types';

    interface Props {
        sheet: CharacterSheet;
        targetLevel: number;
        onCommit: (spells: Spell[]) => void;
    }

    let { sheet, targetLevel, onCommit }: Props = $props();

    const pickCount = $derived(spellsKnownGainAtLevel(sheet.class, targetLevel));
    const options = $derived(
        spellOptionsForClass(sheet.class).filter(s => !sheet.spells.some(known => known.id === s.id))
    );
    let query = $state('');
    let selected = $state<string[]>([]);

    const filtered = $derived(options.filter(s => s.name.toLowerCase().includes(query.trim().toLowerCase())));
    const ready = $derived(selected.length === pickCount);

    function toggle(id: string) {
        if (selected.includes(id)) {
            selected = selected.filter(x => x !== id);
            return;
        }
        if (selected.length >= pickCount) return;
        selected = [...selected, id];
    }

    function confirm() {
        const spells = options.filter(s => selected.includes(s.id));
        onCommit(spells);
    }
</script>

<div class="level-up-step">
    <h3 class="text-lg font-semibold text-amber-100">Learn spells</h3>
    <p class="mt-2 text-sm text-stone-300">
        Choose {pickCount} spell{pickCount === 1 ? '' : 's'} for your spellbook or known spells, then confirm
        below.
    </p>
    <input
        class="mt-3 w-full rounded border border-stone-600 bg-stone-900 p-2 text-sm"
        placeholder="Search spells…"
        bind:value={query}
    />
    <ul class="spell-list">
        {#each filtered as spell (spell.id)}
            <li>
                <button
                    type="button"
                    class="spell-option"
                    class:selected={selected.includes(spell.id)}
                    onclick={() => toggle(spell.id)}
                >
                    {spell.name}
                    <span class="text-stone-400"> (level {spell.level})</span>
                </button>
            </li>
        {/each}
    </ul>

    <div class="confirm-footer">
        <p class="confirm-hint" class:ready>
            {#if ready}
                Selection complete — press Confirm to continue.
            {:else}
                Selected {selected.length} of {pickCount}. Pick {pickCount - selected.length} more, then
                confirm.
            {/if}
        </p>
        <Button
            variant={ready ? 'success' : 'primary'}
            size="lg"
            disabled={!ready}
            customClass="confirm-btn"
            onclick={confirm}
        >
            Confirm spells ({selected.length}/{pickCount})
        </Button>
    </div>
</div>

<style>
    .level-up-step {
        width: 100%;
        display: flex;
        flex-direction: column;
    }

    .spell-list {
        margin-top: 0.75rem;
        max-height: 12rem;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        list-style: none;
        padding: 0;
        margin-bottom: 0;
    }

    .spell-option {
        width: 100%;
        text-align: left;
        padding: 0.4rem 0.6rem;
        border-radius: 0.375rem;
        border: 1px solid rgb(68 64 60);
        background: rgb(28 25 23);
        color: rgb(250 250 249);
        font-size: 0.875rem;
        cursor: pointer;
    }

    .spell-option.selected {
        border-color: rgb(217 119 6);
        background: rgb(68 32 6 / 0.45);
    }

    .confirm-footer {
        margin-top: 1rem;
        padding-top: 1rem;
        border-top: 1px solid rgb(87 83 78);
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }

    .confirm-hint {
        margin: 0;
        font-size: 0.8rem;
        color: rgb(168 162 158);
    }

    .confirm-hint.ready {
        color: rgb(167 243 208);
        font-weight: 600;
    }

    :global(.confirm-btn) {
        width: 100%;
        min-height: 3rem;
    }
</style>
