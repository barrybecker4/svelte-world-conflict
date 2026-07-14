<script lang="ts">
    import './babble-tile.css';
    import type { Tile } from '$lib/game/types';
    import { letterValue } from '$lib/game/constants';
    import { blankDisplayLetter } from '$lib/game/ui/displayCell';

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
            class="babble-tile babble-tile--rack"
            class:selected={selectedIds.includes(tile.id)}
            class:blank={tile.letter === ' '}
            draggable={!disabled}
            disabled={disabled}
            data-testid={`rack-tile-${tile.id}`}
            ondragstart={() => onDragStart(tile.id)}
            onclick={() => onSelect(tile.id)}
        >
            <span class="letter">{blankDisplayLetter(tile.letter)}</span>
            <span class="babble-tile-val">{letterValue(tile.letter, tile.letter === ' ')}</span>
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

    :global(.babble-tile--rack) {
        width: 2.75rem;
        height: 2.75rem;
        border-radius: 0.4rem;
        font-size: 1.25rem;
        color: #f8fafc;
        cursor: grab;
        box-shadow: 0 0 10px color-mix(in srgb, var(--game-accent-primary, #22d3ee) 13%, transparent);
        border-color: color-mix(in srgb, var(--game-accent-primary, #22d3ee) 53%, transparent);
    }

    :global(.babble-tile--rack:disabled) {
        opacity: 0.45;
        cursor: not-allowed;
    }
</style>
