<script lang="ts">
    import type { Snippet } from 'svelte';
    import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
    import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
    import type { StructureState } from '$lib/game/entities/gameTypes';
    import type { StructureIncomeLine } from '$lib/game/ui/commandPanelModel';
    import { LONG_PRESS_MS } from '$lib/client/input/pointer/touchGestures';

    interface Props {
        structure: StructureState;
        localSlotIndex: number | null;
        producibleUnits: UnitTypeId[];
        structureIncome: StructureIncomeLine | null;
        onQueueUnit: (structureId: string, type: UnitTypeId) => void;
        onClearQueue: (structureId: string) => void;
        onSetAutoBuild: (structureId: string, type: UnitTypeId) => void;
        /** Optional control rendered to the left of the structure name (e.g. demolish). */
        nameLeading?: Snippet;
    }

    let {
        structure: s,
        localSlotIndex,
        producibleUnits,
        structureIncome,
        onQueueUnit,
        onClearQueue,
        onSetAutoBuild,
        nameLeading
    }: Props = $props();

    const def = $derived(STRUCTURE_TYPES[s.type]);
    const autoBuild = $derived(s.autoBuild ?? []);

    let pressTimer: ReturnType<typeof setTimeout> | null = null;
    let longPressFired = false;
    let pressType: UnitTypeId | null = null;

    function clearPress(): void {
        if (pressTimer !== null) {
            clearTimeout(pressTimer);
            pressTimer = null;
        }
    }

    function onProducePointerDown(type: UnitTypeId, e: PointerEvent): void {
        if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
        longPressFired = false;
        pressType = type;
        clearPress();
        pressTimer = setTimeout(() => {
            if (pressType !== type) return;
            longPressFired = true;
            onSetAutoBuild(s.id, type);
        }, LONG_PRESS_MS);
    }

    function onProducePointerUp(type: UnitTypeId, e: PointerEvent): void {
        clearPress();
        if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
        // Click handler still runs for short taps; suppress queue if long-press fired.
        if (longPressFired && pressType === type) {
            e.preventDefault();
        }
        pressType = null;
    }

    function onProducePointerLeave(): void {
        clearPress();
        pressType = null;
    }

    function onProduceClick(type: UnitTypeId): void {
        if (longPressFired) {
            longPressFired = false;
            return;
        }
        onQueueUnit(s.id, type);
    }
</script>

<div class="selection-info">
    {@render nameLeading?.()}
    <span class="structure-name">{def.name}</span>
    {#if structureIncome}
        <span class="income-line" class:upgraded={structureIncome.upgraded} data-testid="structure-income">
            {structureIncome.label}
            {#if structureIncome.boostNote}
                <span class="income-boost">{structureIncome.boostNote}</span>
            {/if}
        </span>
    {/if}
    {#if s.buildProgress < 1}
        <span class="construction-note">Under construction · {Math.round(s.buildProgress * 100)}%</span>
    {/if}
</div>

{#if s.owner === localSlotIndex && producibleUnits.length > 0}
    <div class="palette-title">
        Produce{autoBuild.length > 0
            ? ' · auto: ' + autoBuild.map(t => UNIT_TYPES[t].name).join(', ')
            : ''}
    </div>
    <div class="build-grid" data-testid="unit-palette">
        {#each producibleUnits as type (type)}
            {@const unitDef = UNIT_TYPES[type]}
            <button
                class="build-btn"
                class:active={autoBuild.includes(type)}
                title="{unitDef.name} — {unitDef.massCost} mass, {unitDef.energyCost} energy. Tap to queue, long-press or right-click to toggle auto-build."
                onclick={() => onProduceClick(type)}
                onpointerdown={e => onProducePointerDown(type, e)}
                onpointerup={e => onProducePointerUp(type, e)}
                onpointerleave={onProducePointerLeave}
                onpointercancel={onProducePointerLeave}
                oncontextmenu={e => {
                    e.preventDefault();
                    onSetAutoBuild(s.id, type);
                }}
                data-testid="produce-{type}"
            >
                <span class="build-name">{unitDef.name}</span>
                <span class="build-cost">{unitDef.massCost}m {unitDef.energyCost}e</span>
            </button>
        {/each}
    </div>
    {#if s.production || s.buildQueue.length > 0}
        <div class="queue-row">
            {#if s.production}
                <span class="queue-chip current">
                    {UNIT_TYPES[s.production.unitType].name}
                    {Math.round(s.production.progress * 100)}%
                </span>
            {/if}
            {#each s.buildQueue as queued, i (i)}
                <span class="queue-chip">{UNIT_TYPES[queued].name}</span>
            {/each}
            <button class="cmd-btn small" onclick={() => onClearQueue(s.id)}>Clear</button>
        </div>
    {/if}
    <div class="hint">
        Tap a unit to queue one. Long-press or right-click to toggle auto-build. Tap or long-press the map to set the
        rally point.
    </div>
{/if}

<style>
    .selection-info {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        align-items: center;
    }
    .selection-info :global(.icon-btn) {
        flex-shrink: 0;
    }
    .structure-name {
        font-size: 0.85rem;
        font-weight: 600;
        color: #e2e8f0;
    }
    .income-line {
        font-size: 0.72rem;
        font-variant-numeric: tabular-nums;
        color: #94a3b8;
        display: flex;
        align-items: center;
        gap: 0.35rem;
    }
    .income-line.upgraded {
        color: #4ade80;
    }
    .income-boost {
        font-size: 0.65rem;
        font-weight: 600;
        color: #86efac;
        background: rgba(34, 197, 94, 0.15);
        border: 1px solid rgba(74, 222, 128, 0.35);
        border-radius: 4px;
        padding: 1px 5px;
    }
    .construction-note {
        font-size: 0.72rem;
        color: #fbbf24;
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
    .cmd-btn:focus-visible {
        outline: 2px solid var(--game-accent, #38bdf8);
        outline-offset: 1px;
    }
    .cmd-btn.danger {
        border-color: #7f1d1d;
        color: #fca5a5;
        flex: 0;
    }
    .cmd-btn.small {
        flex: 0;
        min-height: 24px;
        padding: 2px 8px;
    }
    .palette-title {
        font-size: 0.65rem;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #64748b;
    }
    .build-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 0.35rem;
    }
    .build-btn {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 1px;
        padding: 5px 8px;
        min-height: 40px;
        border-radius: 6px;
        border: 1px solid #33415c;
        background: #121a2e;
        color: #e2e8f0;
        cursor: pointer;
        text-align: left;
        touch-action: manipulation;
    }
    .build-btn:hover:not(:disabled) {
        background: #1c2947;
    }
    .build-btn:focus-visible {
        outline: 2px solid var(--game-accent, #38bdf8);
        outline-offset: 1px;
    }
    .build-btn.active {
        border-color: #4ade80;
        background: #12291e;
    }
    .build-name {
        font-size: 0.72rem;
        font-weight: 600;
    }
    .build-cost {
        font-size: 0.62rem;
        color: #7d8ba1;
    }
    .queue-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.3rem;
        align-items: center;
    }
    .queue-chip {
        font-size: 0.66rem;
        background: #1a2233;
        color: #cbd5e1;
        padding: 2px 6px;
        border-radius: 5px;
    }
    .queue-chip.current {
        border: 1px solid #38bdf8;
        color: #7dd3fc;
    }
    .hint {
        font-size: 0.64rem;
        color: #64748b;
    }
</style>
