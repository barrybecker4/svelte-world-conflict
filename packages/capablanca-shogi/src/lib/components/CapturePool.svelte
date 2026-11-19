<script lang="ts">
    import type { PieceType, Player } from '#lib/game/types.js';
    import PieceIcon from './PieceIcon.svelte';

    interface Props {
        captures: PieceType[];
        player: Player;
        label: string;
        isMyPool: boolean;
        myTurn: boolean;
        selectedPiece?: PieceType | null;
        poolEl?: HTMLElement;
        onSelectPiece?: (type: PieceType | null) => void;
    }

    let {
        captures,
        player,
        label,
        isMyPool,
        myTurn,
        selectedPiece = null,
        poolEl = $bindable<HTMLElement | undefined>(undefined),
        onSelectPiece
    }: Props = $props();

    function computeCounts(list: PieceType[]): Map<PieceType, number> {
        const map = new Map<PieceType, number>();
        for (const t of list) map.set(t, (map.get(t) ?? 0) + 1);
        return map;
    }

    // Count each piece type
    const counts = $derived(computeCounts(captures));

    const pieceOrder: PieceType[] = ['queen', 'chancellor', 'archbishop', 'rook', 'bishop', 'knight', 'pawn'];

    const displayPieces = $derived(pieceOrder.filter(t => (counts.get(t) ?? 0) > 0));

    function handleClick(type: PieceType) {
        if (!isMyPool || !myTurn) return;
        onSelectPiece?.(selectedPiece === type ? null : type);
    }

    function handleDragStart(type: PieceType, e: DragEvent) {
        if (!isMyPool || !myTurn) {
            e.preventDefault();
            return;
        }
        e.dataTransfer?.setData('text/plain', `hand:${type}`);
        onSelectPiece?.(type);
    }

    function handleDragEnd() {
        if (!isMyPool || !myTurn) return;
        // Clear selection whether the drop succeeded or was cancelled.
        // If the drop landed on a valid square, the page has already cleared
        // pendingDropPiece via handleDrop; calling null here is a no-op.
        onSelectPiece?.(null);
    }
</script>

<div class="pool" class:active={isMyPool && myTurn} bind:this={poolEl}>
    <div class="pool-label">{label}</div>
    {#if displayPieces.length === 0}
        <span class="empty">—</span>
    {:else}
        <div class="pieces">
            {#each displayPieces as type}
                {@const count = counts.get(type) ?? 0}
                <button
                    class="piece-btn"
                    class:selected={selectedPiece === type}
                    class:clickable={isMyPool && myTurn}
                    type="button"
                    draggable={isMyPool && myTurn}
                    onclick={() => handleClick(type)}
                    ondragstart={e => handleDragStart(type, e)}
                    ondragend={handleDragEnd}
                    title="{type}{count > 1 ? ` ×${count}` : ''}"
                    aria-label="Drop {type}"
                    aria-pressed={selectedPiece === type}
                >
                    <PieceIcon {type} {player} size={34} />
                    {#if count > 1}
                        <span class="count">{count}</span>
                    {/if}
                </button>
            {/each}
        </div>
    {/if}
</div>

<style>
    .pool {
        background: rgba(30, 41, 59, 0.6);
        border: 1px solid #334155;
        border-radius: 8px;
        padding: 0.5rem 0.75rem;
        min-height: 56px;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    .pool.active {
        border-color: #4f7296;
    }

    .pool-label {
        font-size: 0.65rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #64748b;
    }

    .empty {
        color: #475569;
        font-size: 0.85rem;
    }

    .pieces {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
    }

    .piece-btn {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 44px;
        height: 44px;
        border-radius: 6px;
        border: 2px solid transparent;
        background: rgba(51, 65, 85, 0.5);
        cursor: default;
        padding: 0;
        transition:
            border-color 0.1s,
            background 0.1s;
    }

    .piece-btn.clickable {
        cursor: pointer;
    }

    .piece-btn.clickable:hover {
        background: rgba(71, 85, 105, 0.8);
        border-color: #64748b;
    }

    .piece-btn.selected {
        border-color: #38bdf8;
        background: rgba(56, 189, 248, 0.15);
    }

    .piece-btn:focus-visible {
        outline: 2px solid #38bdf8;
        outline-offset: 2px;
    }

    .count {
        position: absolute;
        bottom: 1px;
        right: 3px;
        font-size: 0.6rem;
        font-weight: 700;
        color: #94a3b8;
        line-height: 1;
    }
</style>
