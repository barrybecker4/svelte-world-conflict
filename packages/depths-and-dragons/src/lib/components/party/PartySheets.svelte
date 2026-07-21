<script lang="ts">
    import type { CharacterSheet } from '@dnd/game-core/types';
    import CharacterSheetView from '../character/CharacterSheet.svelte';

    interface Props {
        sheets: Record<string, CharacterSheet>;
        ownSlot: number;
    }

    let { sheets, ownSlot }: Props = $props();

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
        if (!entries.some(e => e.slot === activeSlot)) {
            activeSlot = entries.some(e => e.slot === ownSlot) ? ownSlot : entries[0].slot;
        }
    });

    const activeSheet = $derived(sheetEntries.find(e => e.slot === activeSlot)?.sheet ?? null);
    const panelSlot = $derived(activeSlot ?? ownSlot);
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
                    <button
                        type="button"
                        role="tab"
                        id={tabId(slot)}
                        aria-selected={selected}
                        aria-controls={panelId(slot)}
                        class="tab-btn"
                        class:active={selected}
                        class:own={isOwn}
                        title={sheet.name}
                        onclick={() => (activeSlot = slot)}
                    >
                        {sheet.name}
                        {#if isOwn}
                            <span class="sr-only"> (you)</span>
                        {/if}
                    </button>
                {/each}
            </div>
        {/if}
        <div
            id={panelId(panelSlot)}
            role="tabpanel"
            aria-labelledby={showTabs ? tabId(panelSlot) : undefined}
            class="tab-panel"
        >
            <CharacterSheetView sheet={activeSheet} emphasized={panelSlot === ownSlot} fixedWidth />
        </div>
    </div>
{/if}

<style>
    .party-sheets {
        display: flex;
        flex-direction: column;
        gap: 0;
        min-width: 0;
    }

    .tab-list {
        display: flex;
        flex-wrap: wrap;
        gap: 0.3rem;
        padding: 0.65rem 0.75rem 0;
        border-top: 1px solid #0d1526;
    }

    .tab-btn {
        max-width: 8rem;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        border-radius: 5px;
        border: 1px solid rgba(55, 65, 81, 0.28);
        padding: 3px 10px;
        font-size: 0.7rem;
        font-weight: 700;
        color: #64748b;
        background: transparent;
        cursor: pointer;
        transition:
            border-color 0.15s,
            color 0.15s,
            background 0.15s;
    }

    .tab-btn:hover {
        border-color: rgba(100, 116, 139, 0.4);
        color: #475569;
    }

    .tab-btn.active {
        background: rgba(59, 130, 246, 0.12);
        border-color: rgba(59, 130, 246, 0.35);
        color: #60a5fa;
    }

    .tab-btn.own.active {
        border-color: rgba(59, 130, 246, 0.5);
    }

    .tab-panel {
        min-width: 0;
        padding: 0.5rem 0.75rem 0.65rem;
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
