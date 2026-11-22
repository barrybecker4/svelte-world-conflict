<script lang="ts">
    import { BUILDABLE_STRUCTURES, STRUCTURE_TYPES, type StructureTypeId } from '#lib/game/constants/structureTypes.js';
    import type { ResearchProjectId } from '#lib/game/constants/researchProjects.js';
    import { isStructureBuildable } from '#lib/game/ui/commandPanelModel.js';

    interface Props {
        unlocked: ReadonlySet<ResearchProjectId>;
        placingType: StructureTypeId | null;
        onPlaceStructure: (type: StructureTypeId) => void;
        onCancelPlacement?: () => void;
    }

    let { unlocked, placingType, onPlaceStructure, onCancelPlacement }: Props = $props();
</script>

<!-- Fixed-height header: Cancel place appears here so the build buttons never move. -->
<div class="palette-header">
    <span class="palette-title">Build</span>
    {#if placingType !== null && onCancelPlacement}
        <button
            class="cancel-btn"
            onclick={() => onCancelPlacement?.()}
            title="Cancel structure placement (Esc)"
            data-testid="cancel-placement"
        >
            Cancel place
        </button>
    {/if}
</div>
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

<style>
    .palette-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 1.5rem;
    }
    .cancel-btn {
        height: 100%;
        padding: 0 8px;
        font-size: 0.66rem;
        border-radius: 5px;
        border: 1px solid #7f1d1d;
        background: #16203a;
        color: #fca5a5;
        cursor: pointer;
    }
    .cancel-btn:hover {
        background: #2a1620;
    }
    .cancel-btn:focus-visible {
        outline: 2px solid var(--game-accent, #38bdf8);
        outline-offset: 1px;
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
</style>
