<script lang="ts">
    import type { Tile } from '$lib/game/types';
    import { letterValue } from '$lib/game/constants';

    interface Props {
        rack: Tile[];
        selectedIds: string[];
        disabled?: boolean;
        onSelect: (tileId: string) => void;
        onDragStart: (tileId: string) => void;
    }

    let { rack, selectedIds, disabled = false, onSelect, onDragStart }: Props = $props();
</script>

<div class="rack" data-testid="babble-rack">
    {#each rack as tile (tile.id)}
        <button
            type="button"
            class="tile"
            class:selected={selectedIds.includes(tile.id)}
            class:blank={tile.letter === ' '}
            draggable={!disabled}
            disabled={disabled}
            data-testid={`rack-tile-${tile.id}`}
            ondragstart={() => onDragStart(tile.id)}
            onclick={() => onSelect(tile.id)}
        >
            <span class="letter">{tile.letter === ' ' ? '□' : tile.letter}</span>
            <span class="val">{letterValue(tile.letter, tile.letter === ' ')}</span>
        </button>
    {/each}
</div>

<style>
    .rack {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        justify-content: center;
        min-height: 3.25rem;
        padding: 0.5rem;
        border-radius: 0.75rem;
        background: #0b1220;
        border: 1px solid #334155;
    }

    .tile {
        position: relative;
        width: 2.75rem;
        height: 2.75rem;
        border-radius: 0.4rem;
        border: 1px solid #22d3ee88;
        background: linear-gradient(160deg, #1e293b, #0f172a);
        color: #f8fafc;
        font-weight: 800;
        font-size: 1.25rem;
        cursor: grab;
        box-shadow: 0 0 10px #22d3ee22;
    }

    .tile:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }

    .tile.selected {
        outline: 2px solid #a3e635;
        box-shadow: 0 0 12px #a3e63566;
    }

    .tile.blank {
        color: #fbbf24;
    }

    .val {
        position: absolute;
        right: 3px;
        bottom: 1px;
        font-size: 0.6rem;
        opacity: 0.75;
    }
</style>
