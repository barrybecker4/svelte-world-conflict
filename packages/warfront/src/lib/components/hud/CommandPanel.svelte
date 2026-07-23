<script lang="ts">
    import type { WarfrontState } from '$lib/game/entities/gameTypes';
    import { BUILDABLE_STRUCTURES, STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';
    import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
    import { RESEARCH_PROJECTS, type ResearchProjectId } from '$lib/game/constants/researchProjects';
    import { summarizeSelection } from '$lib/game/ui/selectionSummary';
    import {
        artilleryHoldFireSelection,
        isStructureBuildable,
        producibleUnitsFor,
        projectProgressPercent,
        structureIncomeLine
    } from '$lib/game/ui/commandPanelModel';

    interface Props {
        gameState: WarfrontState;
        selection: Set<string>;
        localSlotIndex: number | null;
        placingType: StructureTypeId | null;
        attackMoveActive?: boolean;
        onPlaceStructure: (type: StructureTypeId) => void;
        onQueueUnit: (structureId: string, type: UnitTypeId) => void;
        onClearQueue: (structureId: string) => void;
        onSetAutoBuild: (structureId: string, type: UnitTypeId) => void;
        onSetResearch: (structureId: string, projectId: ResearchProjectId | null) => void;
        onCancelStructure: (structureId: string) => void;
        onSetHoldFire: (structureIds: string[], holdFire: boolean) => void;
        onStop: () => void;
        onAttackMove: () => void;
        onOpenTechTree: () => void;
    }

    let {
        gameState,
        selection,
        localSlotIndex,
        placingType,
        attackMoveActive = false,
        onPlaceStructure,
        onQueueUnit,
        onClearQueue,
        onSetAutoBuild,
        onSetResearch,
        onCancelStructure,
        onSetHoldFire,
        onStop,
        onAttackMove,
        onOpenTechTree
    }: Props = $props();

    const summary = $derived(summarizeSelection(gameState, selection));
    const research = $derived(localSlotIndex !== null ? gameState.research[localSlotIndex] : undefined);
    const unlocked = $derived(new Set(research?.unlocked ?? []));
    const producibleUnits = $derived(producibleUnitsFor(summary.structure, unlocked));
    const structureIncome = $derived(structureIncomeLine(summary.structure, gameState));
    const artilleryFire = $derived(artilleryHoldFireSelection(gameState, selection, localSlotIndex));
    const currentProject = $derived(
        summary.structure?.researchProjectId
            ? RESEARCH_PROJECTS[summary.structure.researchProjectId]
            : null
    );
</script>

{#if selection.size > 0}
    <div class="command-panel" data-testid="command-panel">
        {#if summary.unitIds.length > 0}
            <div class="selection-info">
                {#each summary.unitCounts as entry (entry.type)}
                    <span class="unit-chip">{entry.count}× {entry.name}</span>
                {/each}
            </div>
            <div class="action-row">
                <button
                    class="cmd-btn"
                    class:active={attackMoveActive}
                    onclick={onAttackMove}
                    title="Attack-move (A): then click the ground. Empty ground clicks move without engaging."
                >
                    Attack Move
                </button>
                <button class="cmd-btn" onclick={onStop} title="Stop (S): halt and hold fire until attack or attack-move">Stop</button>
            </div>
            {#if summary.engineerIds.length > 0}
                <div class="palette-title">Build</div>
                <div class="build-grid" data-testid="build-palette">
                    {#each BUILDABLE_STRUCTURES as type (type)}
                        {@const def = STRUCTURE_TYPES[type]}
                        {@const available = isStructureBuildable(type, unlocked)}
                        <button
                            class="build-btn"
                            class:active={placingType === type}
                            disabled={!available}
                            title={available
                                ? `${def.name} — ${def.massCost} mass, ${def.energyCost} energy`
                                : `${def.name} — requires research`}
                            onclick={() => onPlaceStructure(type)}
                            data-testid="build-{type}"
                        >
                            <span class="build-name">{def.name}</span>
                            <span class="build-cost">{def.massCost}m {def.energyCost}e</span>
                        </button>
                    {/each}
                </div>
            {/if}
        {:else if artilleryFire}
            <div class="selection-info">
                {#each artilleryFire.counts as entry (entry.type)}
                    <span class="unit-chip">{entry.count}× {entry.name}</span>
                {/each}
            </div>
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
        {:else if summary.structure}
            {@const s = summary.structure}
            {@const def = STRUCTURE_TYPES[s.type]}
            <div class="selection-info">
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
                    {#if s.owner === localSlotIndex}
                        <button class="cmd-btn danger" onclick={() => onCancelStructure(s.id)}>Cancel</button>
                    {/if}
                {/if}
            </div>

            {#if s.owner === localSlotIndex && producibleUnits.length > 0}
                {@const autoBuild = s.autoBuild ?? []}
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
                            title="{unitDef.name} — {unitDef.massCost} mass, {unitDef.energyCost} energy. Click to queue, right-click to toggle auto-build."
                            onclick={() => onQueueUnit(s.id, type)}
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
                <div class="hint">Right-click a unit to toggle auto-build. Click or right-click the map to set the rally point (double-click empty to deselect).</div>
            {/if}

            {#if s.owner === localSlotIndex && s.type === 'researchPlant' && s.buildProgress >= 1}
                <div class="palette-title">Research</div>
                <div class="research-list" data-testid="research-panel">
                    {#if currentProject && s.researchProjectId}
                        <div class="current-research" data-testid="current-research">
                            <span>{currentProject.name}</span>
                            <span class="research-progress"
                                >{projectProgressPercent(research, s.researchProjectId)}%</span
                            >
                            <button
                                class="research-btn"
                                type="button"
                                onclick={() => onSetResearch(s.id, null)}
                                data-testid="cancel-research"
                            >
                                Cancel
                            </button>
                        </div>
                    {:else}
                        <span class="hint">No active project.</span>
                    {/if}
                    <button
                        class="research-btn open-tree"
                        type="button"
                        onclick={onOpenTechTree}
                        data-testid="open-tech-tree"
                    >
                        Open tech tree (Tab)
                    </button>
                </div>
            {/if}
        {/if}
    </div>
{/if}

<style>
    .command-panel {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        width: 300px;
        max-height: 44vh;
        overflow-y: auto;
        padding: 0.6rem 0.7rem;
        background: rgba(9, 13, 22, 0.86);
        border: 1px solid #263041;
        border-radius: 10px;
        backdrop-filter: blur(6px);
        pointer-events: auto;
    }
    .selection-info {
        display: flex;
        flex-wrap: wrap;
        gap: 0.3rem;
        align-items: center;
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
    .income-line {
        font-size: 0.72rem;
        font-variant-numeric: tabular-nums;
        color: #94a3b8;
        display: inline-flex;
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
    .action-row {
        display: flex;
        gap: 0.4rem;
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
    .cmd-btn:focus-visible {
        outline: 2px solid var(--game-accent, #38bdf8);
        outline-offset: 1px;
    }
    .cmd-btn.danger {
        border-color: #7f1d1d;
        color: #fca5a5;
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
    .build-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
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
    .research-list {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
    }
    .research-btn {
        display: flex;
        justify-content: space-between;
        padding: 6px 9px;
        min-height: 34px;
        border-radius: 6px;
        border: 1px solid #33415c;
        background: #121a2e;
        color: #e2e8f0;
        font-size: 0.74rem;
        cursor: pointer;
    }
    .research-btn:hover {
        background: #1c2947;
    }
    .research-btn:focus-visible {
        outline: 2px solid var(--game-accent, #38bdf8);
        outline-offset: 1px;
    }
    .research-btn.open-tree {
        justify-content: center;
        border-color: #38bdf8;
        color: #7dd3fc;
    }
    .current-research {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.35rem;
        font-size: 0.74rem;
        color: #e2e8f0;
    }
    .research-progress {
        color: #a78bfa;
        font-variant-numeric: tabular-nums;
    }
    .hint {
        font-size: 0.64rem;
        color: #64748b;
    }
</style>
