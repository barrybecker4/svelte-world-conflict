<script lang="ts">
    import { Modal } from 'shared-ui';
    import type { MatchwiseCard as CardType, MatchwiseFoundMatch } from '$lib/game/types';
    import PlayerMatchHistoryList from './PlayerMatchHistoryList.svelte';

    interface Props {
        playerName: string;
        matches: MatchwiseFoundMatch[];
        cardsById: Record<string, CardType>;
        open: boolean;
        onclose: () => void;
    }

    let { playerName, matches, cardsById, open, onclose }: Props = $props();
</script>

<Modal
    isOpen={open}
    title="{playerName}'s matches"
    width="min(22rem, calc(100vw - 2rem))"
    height="min(26rem, 72dvh)"
    customClass="match-history-modal"
    onclose={onclose}
>
    <div class="history-scroll-shell">
        <PlayerMatchHistoryList {matches} {cardsById} scrollable testId="match-history-dialog" />
    </div>
</Modal>

<style>
    :global(.match-history-modal) {
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }

    :global(.match-history-modal .section-base:last-of-type) {
        flex: 1;
        min-height: 0;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        padding: 0 0.75rem 0.75rem !important;
    }

    .history-scroll-shell {
        height: min(18rem, 52dvh);
        min-height: 10rem;
        padding: 0.4rem;
        border: 1px solid #374151;
        border-radius: 0.55rem;
        background: #0b1220;
        box-sizing: border-box;
    }

    .history-scroll-shell :global(.history-list-wrap.scrollable) {
        height: 100%;
    }

    .history-scroll-shell :global(.history-list) {
        gap: 0.65rem;
        padding-right: 0.15rem;
    }

    .history-scroll-shell :global(.history-item) {
        padding-bottom: 0.65rem;
    }

    .history-scroll-shell :global(.history-triad) {
        gap: 0.3rem;
    }

    .history-scroll-shell :global(.card-tile.mini) {
        max-width: 3rem;
    }
</style>
