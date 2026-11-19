<script lang="ts">
    import { formatCredits } from '#lib/utils/formatUtils.js';

    interface Props {
        bidAmount: number;
        minBid: number;
        maxBid: number;
        playerCredits: number;
        isSubmitting: boolean;
        isHighestBidder: boolean;
        canAffordBid: boolean;
        error: string | null;
        onBidAmountChange: (amount: number) => void;
    }

    let {
        bidAmount,
        minBid,
        maxBid,
        playerCredits,
        isSubmitting,
        isHighestBidder,
        canAffordBid,
        error,
        onBidAmountChange
    }: Props = $props();
</script>

<div class="bid-section">
    <label for="bid-slider">
        Your Bid: <strong>{formatCredits(bidAmount)}</strong>
    </label>
    <div class="slider-container">
        <input
            id="bid-slider"
            type="range"
            min={minBid}
            max={maxBid}
            value={bidAmount}
            oninput={e => onBidAmountChange(Number((e.target as HTMLInputElement).value))}
            disabled={isSubmitting || isHighestBidder}
            class="bid-slider"
        />
        <div class="slider-labels">
            <span>{formatCredits(minBid)}</span>
            <span>{formatCredits(maxBid)}</span>
        </div>
    </div>
    <div class="bid-hint">
        Minimum bid: {formatCredits(minBid)} | Your credits: {formatCredits(playerCredits)}
    </div>
</div>

{#if error}
    <div class="error-message">{error}</div>
{/if}

{#if !canAffordBid}
    <div class="error-message">
        You only have {formatCredits(playerCredits)} credits
    </div>
{/if}

<style>
    .bid-section {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .bid-section label {
        color: #cbd5e1;
        font-size: 0.9rem;
        font-weight: 500;
    }

    .slider-container {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .bid-slider {
        width: 100%;
        height: 8px;
        border-radius: 4px;
        background: #374151;
        outline: none;
        -webkit-appearance: none;
        appearance: none;
    }

    .bid-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: #60a5fa;
        cursor: pointer;
        border: 2px solid #1e293b;
    }

    .bid-slider::-moz-range-thumb {
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: #60a5fa;
        cursor: pointer;
        border: 2px solid #1e293b;
        -moz-appearance: none;
    }

    .bid-slider:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    .slider-labels {
        display: flex;
        justify-content: space-between;
        font-size: 0.75rem;
        color: #94a3b8;
    }

    .bid-hint {
        font-size: 0.85rem;
        color: #94a3b8;
    }

    .error-message {
        color: #ef4444;
        font-size: 0.9rem;
        text-align: center;
        padding: 0.5rem;
        background: rgba(239, 68, 68, 0.1);
        border-radius: 6px;
    }
</style>
