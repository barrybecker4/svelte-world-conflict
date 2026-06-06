<script lang="ts">
    import type { CharacterSheet } from '@dnd/game-core/types';
    import CharacterSheetView from '../character/CharacterSheet.svelte';
    import {
        sheetHpStatus,
        type SheetHpStatus
    } from '@dnd/game-core/sheet/display/sheetDisplay';

    interface Props {
        sheets: Record<string, CharacterSheet>;
        ownSlot: number;
    }

    let { sheets, ownSlot }: Props = $props();

    function hpStatusClass(status: SheetHpStatus): string {
        switch (status) {
            case 'Wounded':
                return 'text-amber-400/90';
            case 'Critically Wounded':
                return 'text-orange-400/90';
            case 'Unconscious':
                return 'text-orange-400';
            case 'Dead':
                return 'text-red-400/80';
        }
    }

    const sheetEntries = $derived(
        Object.entries(sheets)
            .map(([slot, sheet]) => ({ slot: parseInt(slot, 10), sheet }))
            .sort((a, b) => a.slot - b.slot)
    );

    let activeSlot = $state<number | null>(null);

    $effect(() => {
        activeSlot = ownSlot;
    });

    $effect(() => {
        const entries = sheetEntries;
        if (entries.length === 0) return;
        if (!entries.some((e) => e.slot === activeSlot)) {
            activeSlot = entries.some((e) => e.slot === ownSlot) ? ownSlot : entries[0].slot;
        }
    });

    const activeSheet = $derived(sheetEntries.find((e) => e.slot === activeSlot)?.sheet ?? null);
    const showTabs = $derived(sheetEntries.length > 1);

    function tabId(slot: number): string {
        return `party-sheet-tab-${slot}`;
    }

    function panelId(slot: number): string {
        return `party-sheet-panel-${slot}`;
    }
</script>

{#if activeSheet}
    <div class="party-sheets">
        {#if showTabs}
            <div class="tab-list" role="tablist" aria-label="Character sheets">
                {#each sheetEntries as { slot, sheet } (sheet.id)}
                    {@const isOwn = slot === ownSlot}
                    {@const selected = slot === activeSlot}
                    {@const hpStatus = sheetHpStatus(sheet)}
                    <button
                        type="button"
                        role="tab"
                        id={tabId(slot)}
                        aria-selected={selected}
                        aria-controls={panelId(slot)}
                        class="tab-btn"
                        class:active={selected}
                        class:own={isOwn}
                        onclick={() => (activeSlot = slot)}
                    >
                        {sheet.name}{#if hpStatus}<span class={hpStatusClass(hpStatus)}> · {hpStatus}</span
                            >{/if}
                        {#if isOwn}
                            <span class="sr-only"> (you)</span>
                        {/if}
                    </button>
                {/each}
            </div>
        {/if}
        <div
            id={panelId(activeSlot)}
            role="tabpanel"
            aria-labelledby={showTabs ? tabId(activeSlot) : undefined}
            class="tab-panel"
        >
            <CharacterSheetView
                sheet={activeSheet}
                emphasized={activeSlot === ownSlot}
                fixedWidth
            />
        </div>
    </div>
{/if}

<style>
    .party-sheets {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        min-width: 0;
    }

    .tab-list {
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem;
        border-bottom: 1px solid #44403c;
        padding-bottom: 0.25rem;
    }

    .tab-btn {
        max-width: 8rem;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        border-radius: 0.375rem 0.375rem 0 0;
        border: 1px solid transparent;
        border-bottom: none;
        padding: 0.35rem 0.6rem;
        font-size: 0.75rem;
        font-weight: 500;
        color: #a8a29e;
        background: transparent;
        cursor: pointer;
    }

    .tab-btn:hover {
        color: #e7e5e4;
        background: rgba(41, 37, 36, 0.6);
    }

    .tab-btn.active {
        color: #fde68a;
        border-color: #44403c;
        background: rgba(41, 37, 36, 0.8);
    }

    .tab-btn.own.active {
        border-color: rgba(180, 83, 9, 0.5);
    }

    .tab-panel {
        min-width: 0;
    }

    .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
    }
</style>
