<script lang="ts">
    import type { PieceType, Player } from '$lib/game/types';
    import PieceIcon from './PieceIcon.svelte';

    interface Props {
        hand: PieceType[];
        player: Player;
        onChoose: (type: PieceType) => void;
    }

    let { hand, player, onChoose }: Props = $props();

    const pieceOrder: PieceType[] = [
        'queen', 'chancellor', 'archbishop', 'rook', 'bishop', 'knight', 'pawn'
    ];

    const available = $derived(pieceOrder.filter((t) => hand.includes(t)));

    const pieceLabels: Record<PieceType, string> = {
        queen: 'Queen',
        chancellor: 'Chancellor',
        archbishop: 'Archbishop',
        rook: 'Rook',
        bishop: 'Bishop',
        knight: 'Knight',
        pawn: 'Pawn',
        king: 'King'
    };
</script>

<div class="modal-overlay">
    <div class="modal" role="dialog" aria-modal="true" aria-label="Replace pawn">
        <h2 class="title">Pawn reached the far rank!</h2>
        <p class="sub">Choose a piece from your hand to replace it:</p>
        <div class="choices">
            {#each available as type}
                <button
                    class="choice-btn"
                    type="button"
                    onclick={() => onChoose(type)}
                    aria-label="Replace with {pieceLabels[type]}"
                >
                    <PieceIcon {type} {player} size={44} />
                    <span class="label">{pieceLabels[type]}</span>
                </button>
            {/each}
        </div>
    </div>
</div>

<style>
    .modal-overlay {
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,0.65);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 100;
        padding: 1rem;
    }

    .modal {
        background: #1e293b;
        border: 1px solid #334155;
        border-radius: 12px;
        padding: 1.5rem;
        max-width: 400px;
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .title {
        margin: 0;
        font-size: 1.2rem;
        color: #f1f5f9;
    }

    .sub {
        margin: 0;
        color: #94a3b8;
        font-size: 0.9rem;
    }

    .choices {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        justify-content: center;
    }

    .choice-btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.35rem;
        background: rgba(51, 65, 85, 0.6);
        border: 2px solid #475569;
        border-radius: 8px;
        padding: 0.75rem 0.9rem;
        cursor: pointer;
        transition: border-color 0.12s, background 0.12s;
        min-width: 72px;
    }

    .choice-btn:hover {
        border-color: #38bdf8;
        background: rgba(56, 189, 248, 0.1);
    }

    .choice-btn:focus-visible {
        outline: 2px solid #38bdf8;
        outline-offset: 2px;
    }

    .label {
        font-size: 0.7rem;
        color: #94a3b8;
        font-weight: 600;
    }
</style>
