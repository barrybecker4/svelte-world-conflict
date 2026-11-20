<script lang="ts">
    import type { Action } from 'svelte/action';
    import type { MatchwiseCard as CardType } from '#lib/game/types.js';
    import MatchwiseCard from './MatchwiseCard.svelte';

    interface Props {
        slots: (CardType | null)[];
        selectedIds?: string[];
        claimedIds?: string[];
        nudgedIds?: string[];
        glowingClaim?: boolean;
        shaking?: boolean;
        enteringSlotIndices?: number[];
        disabled?: boolean;
        boardLocked?: boolean;
        ontoggle: (cardId: string) => void;
        registerSlotElement?: (slotIndex: number, el: HTMLElement | null) => void;
    }

    let {
        slots,
        selectedIds = [],
        claimedIds = [],
        nudgedIds = [],
        glowingClaim = false,
        shaking = false,
        enteringSlotIndices = [],
        disabled = false,
        boardLocked = false,
        ontoggle,
        registerSlotElement = undefined
    }: Props = $props();

    const boardSlotRef: Action<HTMLElement, number> = (node, slotIndex) => {
        registerSlotElement?.(slotIndex, node);
        return {
            destroy() {
                registerSlotElement?.(slotIndex, null);
            }
        };
    };
</script>

<div
    class="matchwise-board"
    class:shaking
    class:board-locked={boardLocked}
    data-testid="matchwise-board"
    data-board-locked={boardLocked ? 'true' : 'false'}
>
    {#each slots as card, slotIndex (slotIndex)}
        <div
            class="board-slot"
            class:empty={card === null}
            class:entering={card !== null && enteringSlotIndices.includes(slotIndex)}
            data-slot-index={slotIndex}
            use:boardSlotRef={slotIndex}
        >
            {#if card}
                <MatchwiseCard
                    {card}
                    selected={selectedIds.includes(card.id)}
                    claimHighlight={claimedIds.includes(card.id)}
                    claimGlow={glowingClaim && claimedIds.includes(card.id)}
                    hintHighlight={nudgedIds.includes(card.id)}
                    {disabled}
                    onclick={() => ontoggle(card.id)}
                />
            {:else}
                <div class="slot-placeholder" aria-hidden="true"></div>
            {/if}
        </div>
    {/each}
</div>

<style>
    .matchwise-board {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 14px;
        width: 100%;
        max-width: 1040px;
        margin: 0 auto;
    }

    .matchwise-board.shaking {
        animation: board-shake 0.4s ease-in-out;
    }

    .matchwise-board.board-locked {
        pointer-events: none;
    }

    .board-slot {
        width: 100%;
        min-height: 0;
    }

    .board-slot.entering :global(.card-tile) {
        animation: deal-in 0.2s ease-out;
    }

    .slot-placeholder {
        width: 100%;
        height: 214px;
        border-radius: 20px;
        border: 1px dashed #2a3560;
        background: linear-gradient(180deg, rgba(21, 28, 51, 0.45), rgba(16, 22, 42, 0.45));
        box-shadow: inset 0 0 0 1px #1c2540;
    }

    @keyframes board-shake {
        0%,
        100% {
            transform: translateX(0);
        }
        20%,
        60% {
            transform: translateX(-6px);
        }
        40%,
        80% {
            transform: translateX(6px);
        }
    }

    @keyframes deal-in {
        from {
            opacity: 0;
            transform: translateY(-12px) scale(0.92);
        }
        to {
            opacity: 1;
            transform: translateY(0) scale(1);
        }
    }

    @media (max-width: 700px) {
        .matchwise-board {
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 10px;
        }

        .slot-placeholder {
            height: 160px;
        }

        .board-slot :global(.card-tile:not(.mini)) {
            height: 160px;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .matchwise-board.shaking {
            animation: none;
        }

        .board-slot.entering :global(.card-tile) {
            animation: none;
        }
    }
</style>
