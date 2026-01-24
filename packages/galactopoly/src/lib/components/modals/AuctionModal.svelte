<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { Modal } from 'shared-ui';
    import { Button } from 'shared-ui';
    import { formatCredits } from '$lib/utils/formatUtils';
    import type { GalactopolyGameStateData, AuctionState } from '$lib/game/entities/gameTypes';
    import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
    import PropertyIcon from '../property/PropertyIcon.svelte';
    import TokenIcon from '../board/TokenIcon.svelte';
    import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
    import { audioSystem, SOUNDS } from '$lib/client/audio';

    let { 
        isOpen = false, 
        auction, 
        gameState, 
        playerSlotIndex,
        onbid,
        onpass,
        onEndAuction
    }: {
        isOpen?: boolean;
        auction?: AuctionState | null;
        gameState?: GalactopolyGameStateData | null;
        playerSlotIndex?: number;
        onbid?: (amount: number) => Promise<void>;
        onpass?: () => void;
        onEndAuction?: () => Promise<void>;
    } = $props();

    let bidAmount = $state(1);
    let isSubmitting = $state(false);
    let error = $state<string | null>(null);
    let timeRemainingSeconds = $state(0);
    let countdownInterval: ReturnType<typeof setInterval> | null = null;
    let lastSoundSecond = $state<number | null>(null);
    let hasCalledEndAuction = $state(false);
    let isPlayingSound = $state(false);
    let hasPlayedOutOfTimeSound = $state(false);
    let currentAuctionId = $state<number | null>(null);

    // Get player credits
    const playerCredits = $derived(
        gameState?.playerCredits?.[playerSlotIndex ?? -1] ?? 0
    );

    // Calculate min and max bid
    const minBid = $derived(auction ? auction.currentBid + 1 : 1);
    const maxBid = $derived(Math.max(minBid, playerCredits));

    // Update bid amount when auction changes
    $effect(() => {
        if (auction?.currentBid !== undefined) {
            bidAmount = Math.max(minBid, Math.min(bidAmount, maxBid));
        }
    });

    // Update bid amount when slider changes
    $effect(() => {
        if (bidAmount < minBid) {
            bidAmount = minBid;
        }
        if (bidAmount > maxBid) {
            bidAmount = maxBid;
        }
    });

    // Check if player has passed
    const hasPassed = $derived(
        auction && playerSlotIndex !== undefined
            ? auction.passedPlayers.includes(playerSlotIndex)
            : false
    );

    // Calculate time remaining and update every second
    function updateTimeRemaining() {
        // Early return if we've already ended the auction - check this FIRST
        if (hasCalledEndAuction) {
            return;
        }
        
        if (!auction || !gameState) {
            timeRemainingSeconds = 0;
            return;
        }
        
        const state = GalactopolyGameState.fromJSON(gameState);
        
        // Check if auction has expired BEFORE doing any other work
        const isExpired = AuctionManager.checkAuctionExpired(state);
        const timeRemaining = AuctionManager.getTimeRemaining(state);
        const newTimeRemainingSeconds = Math.max(0, Math.ceil(timeRemaining / 1000));
        
        // If expired or time is 0, handle ending immediately
        if ((isExpired || newTimeRemainingSeconds === 0) && !hasCalledEndAuction) {
            // Set flags IMMEDIATELY and SYNCHRONOUSLY to prevent any re-entry
            hasCalledEndAuction = true;
            
            // Stop the interval IMMEDIATELY
            if (countdownInterval) {
                clearInterval(countdownInterval);
                countdownInterval = null;
            }
            
            // Update time display
            timeRemainingSeconds = 0;
            
            // Play out of time sound (only once, with additional guard)
            // Use setTimeout with a small delay to ensure interval is stopped and state is set
            if (!hasPlayedOutOfTimeSound) {
                hasPlayedOutOfTimeSound = true;
                setTimeout(() => {
                    // Double-check we still should play (prevent race conditions)
                    if (hasCalledEndAuction && !isPlayingSound) {
                        isPlayingSound = true;
                        audioSystem.playSound(SOUNDS.OUT_OF_TIME)
                            .then(() => {
                                isPlayingSound = false;
                            })
                            .catch(err => {
                                console.warn('Failed to play out of time sound:', err);
                                isPlayingSound = false;
                            });
                    }
                }, 200);
            }
            
            // Automatically end the auction (only once)
            if (onEndAuction) {
                // Use setTimeout to ensure flags are set and interval is stopped first
                setTimeout(() => {
                    // Double-check flag to prevent multiple calls
                    if (hasCalledEndAuction) {
                        onEndAuction().catch(err => {
                            console.warn('Failed to end auction:', err);
                        });
                    }
                }, 100);
            }
            
            // Return early - don't process anything else
            return;
        }
        
        // Only update if the time actually changed to avoid unnecessary work
        if (newTimeRemainingSeconds === timeRemainingSeconds && timeRemainingSeconds > 0) {
            return;
        }
        
        // Play warning sound for each of the final 10 seconds
        const WARNING_THRESHOLD = 10;
        if (newTimeRemainingSeconds > 0 && newTimeRemainingSeconds <= WARNING_THRESHOLD) {
            // Only play sound once per second, and only if we're not already playing a sound
            if (lastSoundSecond !== newTimeRemainingSeconds && !isPlayingSound) {
                lastSoundSecond = newTimeRemainingSeconds;
                isPlayingSound = true;
                audioSystem.playSound(SOUNDS.ALMOST_OUT_OF_TIME)
                    .then(() => {
                        isPlayingSound = false;
                    })
                    .catch(err => {
                        console.warn('Failed to play warning sound:', err);
                        isPlayingSound = false;
                    });
            }
        } else if (newTimeRemainingSeconds > WARNING_THRESHOLD) {
            // Reset lastSoundSecond when we're above the threshold
            // This ensures we play the sound again if we somehow go back into the warning zone
            lastSoundSecond = null;
            isPlayingSound = false;
        }
        
        timeRemainingSeconds = newTimeRemainingSeconds;
    }

    // Start countdown timer when modal opens
    // Only react to isOpen and auction, not gameState (which updates frequently)
    $effect(() => {
        if (isOpen && auction) {
            // Check if this is a new auction (different propertyId)
            const isNewAuction = currentAuctionId !== auction.propertyId;
            
            if (isNewAuction) {
                // This is a new auction - reset ALL state
                currentAuctionId = auction.propertyId;
                hasCalledEndAuction = false;
                lastSoundSecond = null;
                isPlayingSound = false;
                hasPlayedOutOfTimeSound = false;
                timeRemainingSeconds = 0; // Reset to force recalculation
            }
            
            // Clear any existing interval first
            if (countdownInterval) {
                clearInterval(countdownInterval);
                countdownInterval = null;
            }
            
            // Initial update
            if (gameState) {
                updateTimeRemaining();
            }
            
            // Set up interval - only if we don't already have one
            if (!countdownInterval) {
                countdownInterval = setInterval(() => {
                    // Double-check flags before proceeding
                    if (hasCalledEndAuction || currentAuctionId !== auction?.propertyId) {
                        if (countdownInterval) {
                            clearInterval(countdownInterval);
                            countdownInterval = null;
                        }
                        return;
                    }
                    
                    // Only update if modal is still open, we have gameState, and haven't ended the auction
                    if (isOpen && auction && gameState && !hasCalledEndAuction) {
                        updateTimeRemaining();
                    } else {
                        // Clean up if conditions are no longer met
                        if (countdownInterval) {
                            clearInterval(countdownInterval);
                            countdownInterval = null;
                        }
                    }
                }, 1000);
            }
        } else {
            if (countdownInterval) {
                clearInterval(countdownInterval);
                countdownInterval = null;
            }
            // Reset state when modal closes
            lastSoundSecond = null;
            isPlayingSound = false;
            hasPlayedOutOfTimeSound = false;
            // Don't reset hasCalledEndAuction or currentAuctionId here - they'll be reset when a new auction starts
        }
        
        // Cleanup function
        return () => {
            if (countdownInterval) {
                clearInterval(countdownInterval);
                countdownInterval = null;
            }
        };
    });

    onDestroy(() => {
        if (countdownInterval) {
            clearInterval(countdownInterval);
        }
    });

    // Get highest bidder info
    const highestBidder = $derived.by(() => {
        if (!auction?.highestBidderSlot || !gameState) return null;
        return gameState.players.find(p => p.slotIndex === auction.highestBidderSlot);
    });

    // Check if player can afford the bid
    const canAffordBid = $derived(playerCredits >= bidAmount);

    // Check if player is the highest bidder
    const isHighestBidder = $derived(
        auction?.highestBidderSlot === playerSlotIndex
    );

    // Get remaining players count
    const remainingPlayersCount = $derived.by(() => {
        if (!auction || !gameState) return 0;
        const eliminatedPlayers = gameState.eliminatedPlayers || [];
        const activePlayers = gameState.players
            .filter(p => !eliminatedPlayers.includes(p.slotIndex))
            .map(p => p.slotIndex);
        return activePlayers.filter(slot => !auction.passedPlayers.includes(slot)).length;
    });

    async function handleBid() {
        if (!auction || !onbid || hasPassed) return;
        
        if (bidAmount <= auction.currentBid) {
            error = `Bid must be greater than current bid of ${formatCredits(auction.currentBid)}`;
            return;
        }

        if (bidAmount > playerCredits) {
            error = 'Insufficient credits';
            return;
        }

        error = null;
        isSubmitting = true;
        try {
            await onbid(bidAmount);
            // Update bid amount to next increment after successful bid
            bidAmount = Math.min(bidAmount + 1, maxBid);
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to place bid';
        } finally {
            isSubmitting = false;
        }
    }

    async function handlePass() {
        if (hasPassed || !onpass) return;
        isSubmitting = true;
        try {
            await onpass();
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to pass';
        } finally {
            isSubmitting = false;
        }
    }

    function handleSliderChange(e: Event) {
        const target = e.target as HTMLInputElement;
        const value = parseInt(target.value, 10);
        if (!isNaN(value) && value >= minBid && value <= maxBid) {
            bidAmount = value;
            error = null;
        }
    }
</script>

<Modal {isOpen} title="Auction" showCloseButton={false} onclose={() => {}} width="500px">
    <div class="auction-content">
        {#if auction}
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

            {#if !hasPassed}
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
                            oninput={handleSliderChange}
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
            {/if}
        {/if}
    </div>

    {#snippet footer()}
        {#if !hasPassed}
            <Button 
                variant="primary" 
                onclick={handleBid}
                disabled={isSubmitting || !canAffordBid || isHighestBidder || bidAmount <= (auction?.currentBid ?? 0)}
            >
                {isSubmitting ? 'Placing Bid...' : 'Place Bid'}
            </Button>
            <Button variant="ghost" onclick={handlePass} disabled={isSubmitting}>
                Pass
            </Button>
        {:else}
            <Button variant="ghost" onclick={() => {}} disabled>
                You Passed
            </Button>
        {/if}
    {/snippet}
</Modal>

<style>
    .auction-content {
        padding: 1rem 0;
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
    }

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

    .bid-slider::-moz-range-thumb {
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: #60a5fa;
        cursor: pointer;
        border: 2px solid #1e293b;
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
