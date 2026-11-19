<script lang="ts">
    import './babble-tile.css';
    import type { Tile } from '#lib/game/types.js';
    import { letterValue } from '#lib/game/constants.js';
    import { blankDisplayLetter } from '#lib/game/ui/displayCell.js';

    interface Props {
        rack: Tile[];
        selectedIds: string[];
        /** When true, tiles cannot be selected for play/exchange (reorder still allowed). */
        selectDisabled?: boolean;
        /** When true, no interaction at all (e.g. game over). */
        locked?: boolean;
        onSelect: (tileId: string) => void;
        onDragStart: (tileId: string) => void;
        /** Drop `fromId` immediately before `beforeId`, or at end when beforeId is null. */
        onReorder: (fromId: string, beforeId: string | null) => void;
    }

    let {
        rack,
        selectedIds,
        selectDisabled = false,
        locked = false,
        onSelect,
        onDragStart,
        onReorder
    }: Props = $props();

    let dragOverId = $state<string | null>(null);
    let dragOverEnd = $state(false);

    function handleTileDragStart(e: DragEvent, tileId: string) {
        if (locked) {
            e.preventDefault();
            return;
        }
        e.dataTransfer?.setData('text/babble-rack-tile', tileId);
        e.dataTransfer?.setData('text/plain', tileId);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        onDragStart(tileId);
    }

    function handleTileDragOver(e: DragEvent, tileId: string) {
        if (locked) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        dragOverId = tileId;
        dragOverEnd = false;
    }

    function handleTileDrop(e: DragEvent, beforeId: string) {
        if (locked) return;
        e.preventDefault();
        e.stopPropagation();
        const fromId =
            e.dataTransfer?.getData('text/babble-rack-tile') ||
            e.dataTransfer?.getData('text/plain');
        dragOverId = null;
        dragOverEnd = false;
        if (!fromId || fromId === beforeId) return;
        onReorder(fromId, beforeId);
    }

    function handleRackDragOver(e: DragEvent) {
        if (locked) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        dragOverId = null;
        dragOverEnd = true;
    }

    function handleRackDrop(e: DragEvent) {
        if (locked) return;
        e.preventDefault();
        const fromId =
            e.dataTransfer?.getData('text/babble-rack-tile') ||
            e.dataTransfer?.getData('text/plain');
        dragOverId = null;
        dragOverEnd = false;
        if (!fromId) return;
        onReorder(fromId, null);
    }

    function handleDragLeave(e: DragEvent) {
        const related = e.relatedTarget as Node | null;
        if (
            related &&
            e.currentTarget instanceof Node &&
            e.currentTarget.contains(related)
        ) {
            return;
        }
        dragOverId = null;
        dragOverEnd = false;
    }
</script>

<div
    class="rack"
    class:drop-end={dragOverEnd}
    data-testid="babble-rack"
    role="group"
    aria-label="Tile rack"
    ondragover={handleRackDragOver}
    ondrop={handleRackDrop}
    ondragleave={handleDragLeave}
>
    {#each rack as tile (tile.id)}
        <button
            type="button"
            class="babble-tile babble-tile--rack"
            class:selected={selectedIds.includes(tile.id)}
            class:blank={tile.letter === ' '}
            class:drop-before={dragOverId === tile.id}
            draggable={!locked}
            disabled={locked}
            data-no-ui-click-sound
            data-testid={`rack-tile-${tile.id}`}
            title="Drag to reorder on the rack, or onto the board to place"
            ondragstart={e => handleTileDragStart(e, tile.id)}
            ondragover={e => handleTileDragOver(e, tile.id)}
            ondrop={e => handleTileDrop(e, tile.id)}
            onclick={() => {
                if (!selectDisabled) onSelect(tile.id);
            }}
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

    .rack.drop-end {
        box-shadow: inset 0 0 0 1px var(--game-accent-primary, #22d3ee);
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
        transition:
            transform 0.08s ease,
            filter 0.08s ease;
    }

    :global(.babble-tile--rack:active:not(:disabled)) {
        transform: translateY(1px) scale(0.96);
        filter: brightness(0.9);
    }

    :global(.babble-tile--rack.drop-before) {
        box-shadow:
            -3px 0 0 0 var(--game-accent-secondary, #a3e635),
            0 0 10px color-mix(in srgb, var(--game-accent-primary, #22d3ee) 13%, transparent);
    }

    :global(.babble-tile--rack:disabled) {
        opacity: 0.45;
        cursor: not-allowed;
    }
</style>
