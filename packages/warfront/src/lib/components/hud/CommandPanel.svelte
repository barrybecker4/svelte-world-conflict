<script lang="ts">
    import { onMount } from 'svelte';
    import { IconButton } from 'shared-ui';
    import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
    import { STRUCTURE_TYPES, type StructureTypeId } from '#lib/game/constants/structureTypes.js';
    import { type UnitTypeId } from '#lib/game/constants/unitTypes.js';
    import { summarizeSelection } from '#lib/game/ui/selectionSummary.js';
    import {
        artilleryHoldFireSelection,
        demolishSelection,
        producibleUnitsFor,
        structureIncomeLine
    } from '#lib/game/ui/commandPanelModel.js';
    import { shouldHideCommandPanelForResearchPlant } from '#lib/game/research/researchPlant.js';
    import BuildPalette from './BuildPalette.svelte';
    import ProducePanel from './ProducePanel.svelte';

    const DEMOLISH_TITLE =
        'Demolish: destroy selected units/structures and reclaim 75% of remaining build value';

    interface Props {
        gameState: WarfrontState;
        selection: Set<string>;
        localSlotIndex: number | null;
        placingType: StructureTypeId | null;
        attackMoveActive?: boolean;
        commandsEnabled?: boolean;
        queueOrders?: boolean;
        chainPlace?: boolean;
        onPlaceStructure: (type: StructureTypeId) => void;
        onQueueUnit: (structureId: string, type: UnitTypeId) => void;
        onClearQueue: (structureId: string) => void;
        onSetAutoBuild: (structureId: string, type: UnitTypeId) => void;
        onSetHoldFire: (structureIds: string[], holdFire: boolean) => void;
        onStop: () => void;
        onDemolish: () => void;
        onAttackMove: () => void;
        onToggleQueueOrders?: () => void;
        onToggleChainPlace?: () => void;
        onCancelPlacement?: () => void;
    }

    let {
        gameState,
        selection,
        localSlotIndex,
        placingType,
        attackMoveActive = false,
        commandsEnabled = true,
        queueOrders = false,
        chainPlace = false,
        onPlaceStructure,
        onQueueUnit,
        onClearQueue,
        onSetAutoBuild,
        onSetHoldFire,
        onStop,
        onDemolish,
        onAttackMove,
        onToggleQueueOrders,
        onToggleChainPlace,
        onCancelPlacement
    }: Props = $props();

    let coarsePointer = $state(false);

    onMount(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return;
        const mq = window.matchMedia('(pointer: coarse)');
        const sync = () => {
            coarsePointer = mq.matches;
        };
        sync();
        mq.addEventListener('change', sync);
        return () => mq.removeEventListener('change', sync);
    });

    const summary = $derived(summarizeSelection(gameState, selection));
    const research = $derived(localSlotIndex !== null ? gameState.research[localSlotIndex] : undefined);
    const unlocked = $derived(new Set(research?.unlocked ?? []));
    const producibleUnits = $derived(producibleUnitsFor(summary.structure, unlocked));
    const structureIncome = $derived(structureIncomeLine(summary.structure, gameState));
    const artilleryFire = $derived(artilleryHoldFireSelection(gameState, selection, localSlotIndex));
    const demolishTargets = $derived(demolishSelection(gameState, selection, localSlotIndex));

    const hideForResearchPlant = $derived(
        !artilleryFire &&
            shouldHideCommandPanelForResearchPlant(summary.structure, summary.unitIds.length, localSlotIndex)
    );
    const showTouchModifiers = $derived(coarsePointer);
    const showCancelPlacement = $derived(placingType !== null && !!onCancelPlacement);
</script>

{#if selection.size > 0 && (!hideForResearchPlant || (commandsEnabled && demolishTargets))}
    <div class="command-panel" data-testid="command-panel">
        {#snippet demolishButton()}
            {#if commandsEnabled && demolishTargets}
                <IconButton
                    variant="danger"
                    size="sm"
                    title={DEMOLISH_TITLE}
                    aria-label="Demolish"
                    onclick={onDemolish}
                    data-testid="demolish"
                >
                    🗑️
                </IconButton>
            {/if}
        {/snippet}

        {#if !hideForResearchPlant}
        {#if summary.unitIds.length > 0}
            <div class="selection-info">
                {@render demolishButton()}
                {#each summary.unitCounts as entry (entry.type)}
                    <span class="unit-chip">{entry.count}× {entry.name}</span>
                {/each}
            </div>
            {#if commandsEnabled}
                <div class="action-row">
                    <button
                        class="cmd-btn"
                        class:active={attackMoveActive}
                        onclick={onAttackMove}
                        title="Attack-Move (A): then click the ground to advance while engaging enemies. Right-click moves without engaging."
                        aria-pressed={attackMoveActive}
                        data-testid="attack-move"
                    >
                        Attack-Move (A)
                    </button>
                    <button
                        class="cmd-btn"
                        onclick={onStop}
                        title="Stop (S): halt and hold fire until attack or attack-move"
                        data-testid="stop"
                    >
                        Stop (S)
                    </button>
                </div>
                {#if showTouchModifiers}
                    <div class="touch-modifiers" data-testid="touch-modifiers">
                        <div class="action-row">
                            <button
                                class="cmd-btn"
                                class:active={queueOrders}
                                onclick={() => onToggleQueueOrders?.()}
                                title="Queue: append the next move or attack onto the unit's order list instead of replacing it"
                                aria-pressed={queueOrders}
                                data-testid="queue-orders-toggle"
                            >
                                Queue
                            </button>
                            {#if summary.engineerIds.length > 0}
                                <button
                                    class="cmd-btn"
                                    class:active={chainPlace}
                                    onclick={() => onToggleChainPlace?.()}
                                    title="Chain: stay in place mode after each blueprint so you can keep placing without reopening the palette"
                                    aria-pressed={chainPlace}
                                    data-testid="chain-place-toggle"
                                >
                                    Chain
                                </button>
                            {/if}
                        </div>
                        <p class="hint">
                            Queue appends move/attack orders.
                            {#if summary.engineerIds.length > 0}
                                Chain keeps placing blueprints after each tap.
                            {/if}
                        </p>
                    </div>
                {/if}
                {#if showCancelPlacement}
                    <div class="action-row">
                        <button
                            class="cmd-btn danger"
                            onclick={() => onCancelPlacement?.()}
                            title="Cancel structure placement"
                            data-testid="cancel-placement"
                        >
                            Cancel place
                        </button>
                    </div>
                {/if}
                {#if summary.engineerIds.length > 0}
                    <BuildPalette {unlocked} {placingType} {onPlaceStructure} />
                {/if}
            {/if}
        {:else if artilleryFire}
            <div class="selection-info">
                {@render demolishButton()}
                {#each artilleryFire.counts as entry (entry.type)}
                    <span class="unit-chip">{entry.count}× {entry.name}</span>
                {/each}
            </div>
            {#if commandsEnabled}
                <div class="action-row">
                    <button
                        class="cmd-btn"
                        class:active={artilleryFire.allHoldFire}
                        onclick={() => onSetHoldFire(artilleryFire.structureIds, !artilleryFire.allHoldFire)}
                        title={artilleryFire.allHoldFire
                            ? 'Resume auto-fire'
                            : 'Hold fire — stop auto-acquiring targets'}
                        data-testid="hold-fire-toggle"
                    >
                        {artilleryFire.allHoldFire ? 'Fire' : 'Hold Fire'}
                    </button>
                </div>
            {/if}
        {:else if summary.structure}
            {#if commandsEnabled}
                <ProducePanel
                    structure={summary.structure}
                    {localSlotIndex}
                    {producibleUnits}
                    {structureIncome}
                    {onQueueUnit}
                    {onClearQueue}
                    {onSetAutoBuild}
                    nameLeading={demolishButton}
                />
            {:else}
                <div class="selection-info">
                    {@render demolishButton()}
                    <span class="unit-chip">{STRUCTURE_TYPES[summary.structure.type].name}</span>
                </div>
            {/if}
        {/if}
        {:else if summary.structure}
            <div class="selection-info">
                {@render demolishButton()}
                <span class="structure-name">{STRUCTURE_TYPES[summary.structure.type].name}</span>
            </div>
        {:else}
            {@render demolishButton()}
        {/if}
    </div>
{/if}

<style>
    .command-panel {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        width: 100%;
        max-height: none;
        overflow-y: visible;
        padding: 0.6rem 0.7rem;
        background: rgba(9, 13, 22, 0.86);
        border: 1px solid #263041;
        border-radius: 10px;
        backdrop-filter: blur(6px);
        pointer-events: auto;
        flex-shrink: 0;
    }
    .selection-info {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        align-items: center;
    }
    .selection-info :global(.icon-btn) {
        flex-shrink: 0;
    }
    .unit-chip {
        font-size: 0.72rem;
        color: #dbeafe;
        background: #1a2233;
        padding: 2px 7px;
        border-radius: 5px;
    }
    .structure-name {
        font-size: 0.85rem;
        font-weight: 600;
        color: #e2e8f0;
    }
    .action-row {
        display: flex;
        gap: 0.4rem;
    }
    .touch-modifiers {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }
    .hint {
        margin: 0;
        font-size: 0.64rem;
        line-height: 1.35;
        color: #64748b;
    }
    .cmd-btn {
        flex: 1;
        font-size: 0.72rem;
        padding: 5px 8px;
        border-radius: 6px;
        border: 1px solid #33415c;
        background: #16203a;
        color: #cbd5e1;
        cursor: pointer;
        min-height: 32px;
    }
    .cmd-btn:hover {
        background: #1f2c4d;
    }
    .cmd-btn.active {
        border-color: #38bdf8;
        background: #0c4a6e;
        color: #e0f2fe;
    }
    .cmd-btn.danger {
        border-color: #7f1d1d;
        color: #fca5a5;
    }
    .cmd-btn:focus-visible {
        outline: 2px solid var(--game-accent, #38bdf8);
        outline-offset: 1px;
    }
</style>
