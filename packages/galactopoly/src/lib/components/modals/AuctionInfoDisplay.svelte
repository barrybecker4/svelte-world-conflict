<script lang="ts">
    import type { AuctionState, Player } from '$lib/game/entities/gameTypes';
    import { formatCredits } from '$lib/utils/formatUtils';
    import PropertyIcon from '../property/PropertyIcon.svelte';
    import TokenIcon from '../board/TokenIcon.svelte';

    interface Props {
        auction: AuctionState;
        highestBidder: Player | null;
        timeRemainingSeconds: number;
        remainingPlayersCount: number;
        hasPassed: boolean;
        isHighestBidder: boolean;
    }

    let {
        auction,
        highestBidder,
        timeRemainingSeconds,
        remainingPlayersCount,
        hasPassed,
        isHighestBidder
    }: Props = $props();
</script>

<div class="property-header">
    <div class="property-icon-wrapper">
        <PropertyIcon propertyId={auction.propertyId} />
    </div>
    <h3>{auction.propertyName}</h3>
</div>

<div class="auction-info">
    <div class="current-bid">
        <span class="label">Current Bid:</span>
        <span class="value">{formatCredits(auction.currentBid)}</span>
    </div>

    {#if highestBidder}
        <div class="highest-bidder">
            <span class="label">Highest Bidder:</span>
            <span class="value">
                <TokenIcon token={highestBidder.token} slotIndex={highestBidder.slotIndex} size="1em" />
                {highestBidder.name}
            </span>
        </div>
    {:else}
        <div class="highest-bidder">
            <span class="label">Highest Bidder:</span>
            <span class="value">No bids yet</span>
        </div>
    {/if}

    <div class="time-remaining">
        <span class="label">Time Remaining:</span>
        <span class="value" class:warning={timeRemainingSeconds <= 5}>
            {timeRemainingSeconds}s
        </span>
    </div>

    <div class="remaining-players">
        <span class="label">Players Remaining:</span>
        <span class="value">{remainingPlayersCount}</span>
    </div>
</div>

{#if hasPassed}
    <div class="info-message passed">
        You have passed on this auction
    </div>
{:else if isHighestBidder}
    <div class="info-message">
        You are currently the highest bidder!
    </div>
{/if}

<style>
    .property-header {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
    }

    .property-icon-wrapper {
        width: 80px;
        height: 80px;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .property-header h3 {
        margin: 0;
        font-size: 1.25rem;
        color: #f8fafc;
        text-align: center;
    }

    .auction-info {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        padding: 1rem;
        background: rgba(30, 41, 59, 0.5);
        border-radius: 8px;
    }

    .current-bid,
    .highest-bidder,
    .time-remaining,
    .remaining-players {
        display: flex;
        justify-content: space-between;
        align-items: center;
    }

    .label {
        color: #cbd5e1;
        font-size: 0.9rem;
    }

    .value {
        color: #f8fafc;
        font-weight: 600;
        display: flex;
        align-items: center;
        gap: 0.375rem;
    }

    .value.warning {
        color: #ef4444;
        animation: pulse 1s infinite;
    }

    @keyframes pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.5; }
    }

    .info-message {
        padding: 0.75rem;
        background: rgba(34, 197, 94, 0.2);
        border: 1px solid rgba(34, 197, 94, 0.4);
        border-radius: 6px;
        color: #86efac;
        text-align: center;
        font-size: 0.9rem;
    }

    .info-message.passed {
        background: rgba(148, 163, 184, 0.2);
        border-color: rgba(148, 163, 184, 0.4);
        color: #94a3b8;
    }
</style>
