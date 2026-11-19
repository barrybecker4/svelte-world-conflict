<script lang="ts">
    import type { MatchwiseCard as CardType, MatchwiseFoundMatch } from '#lib/game/types.js';
    import PlayerMatchHistoryList from './PlayerMatchHistoryList.svelte';

    interface Props {
        playerName: string;
        matches: MatchwiseFoundMatch[];
        cardsById: Record<string, CardType>;
        anchorEl: HTMLElement | null;
        open: boolean;
        onenter: () => void;
        onleave: () => void;
    }

    let { playerName, matches, cardsById, anchorEl, open, onenter, onleave }: Props = $props();

    const style = $derived.by(() => {
        if (!open || !anchorEl) return 'display: none';
        const rect = anchorEl.getBoundingClientRect();
        const top = rect.bottom + 6;
        const left = Math.min(rect.left, window.innerWidth - 420);
        return `top: ${top}px; left: ${Math.max(8, left)}px`;
    });
</script>

{#if open}
    <div
        class="history-popover"
        style={style}
        data-testid="match-history-popover"
        role="tooltip"
        onpointerenter={onenter}
        onpointerleave={onleave}
    >
        <p class="history-title">{playerName}'s matches</p>
        <PlayerMatchHistoryList {matches} {cardsById} scrollable />
    </div>
{/if}

<style>
    .history-popover {
        position: fixed;
        z-index: 1100;
        width: max-content;
        min-width: 12rem;
        max-width: calc(100vw - 1rem);
        max-height: min(22rem, 56dvh);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        padding: 0.65rem;
        border-radius: 0.65rem;
        border: 1px solid #374151;
        background: rgba(15, 15, 26, 0.98);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        pointer-events: auto;
    }

    .history-title {
        margin: 0 0 0.5rem;
        font-size: 0.8rem;
        font-weight: 600;
        color: #d4d4d8;
        flex-shrink: 0;
    }

    .history-popover :global(.history-list-wrap.scrollable) {
        flex: 1;
        min-height: 0;
        max-height: min(18rem, 48dvh);
    }
</style>
