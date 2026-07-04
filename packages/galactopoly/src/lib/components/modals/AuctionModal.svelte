<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import GameModal from './GameModal.svelte';
    import { Button } from 'shared-ui';
    import { formatCredits } from '$lib/utils/formatUtils';
    import type { GalactopolyGameStateData, AuctionState } from '$lib/game/entities/gameTypes';
    import AuctionInfoDisplay from './AuctionInfoDisplay.svelte';
    import AuctionBidControls from './AuctionBidControls.svelte';
    import { 
        checkAuctionExpired, 
        getTimeRemaining, 
        updateTimerDisplay, 
        playWarningSound, 
        handleAuctionExpiration,
        shouldResumeAuctionAfterLocalExpiry
    } from '$lib/composables/useAuctionTimer';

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

    // Get player credits - return 0 if gameState is not available (modal might be closing)
    const playerCredits = $derived.by(() => {
        if (!gameState || playerSlotIndex === undefined) {
            return 0; // Return safe default when gameState is not available
        }
        const credits = gameState.playerCredits?.[playerSlotIndex];
        if (credits === undefined) {
            return 0; // Return safe default if credits not found
        }
        return credits;
    });

    // Calculate min and max bid - only when gameState is available
    const minBid = $derived(auction ? auction.currentBid + 1 : 1);
    const maxBid = $derived(gameState ? Math.max(minBid, playerCredits) : minBid);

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
        // Early return if we've already ended the auction
        if (hasCalledEndAuction) {
            return;
        }
        
        if (!auction || !gameState) {
            timeRemainingSeconds = 0;
            return;
        }
        
        // Check if auction has expired
        const isExpired = checkAuctionExpired(gameState);
        const timeRemainingMs = getTimeRemaining(gameState);
        const newTimeRemainingSeconds = updateTimerDisplay(timeRemainingMs);
        
        // If expired or time is 0, handle ending immediately
        if ((isExpired || newTimeRemainingSeconds === 0) && !hasCalledEndAuction) {
            hasCalledEndAuction = true;
            
            // Stop the interval immediately
            if (countdownInterval) {
                clearInterval(countdownInterval);
                countdownInterval = null;
            }
            
            timeRemainingSeconds = 0;
            
            // Play sound and end auction (only once)
            if (!hasPlayedOutOfTimeSound) {
                hasPlayedOutOfTimeSound = true;
                setTimeout(() => {
                    if (hasCalledEndAuction && !isPlayingSound) {
                        isPlayingSound = true;
                        handleAuctionExpiration(onEndAuction).finally(() => {
                            isPlayingSound = false;
                        });
                    }
                }, 200);
            }
            
            return;
        }
        
        // Only update if the time actually changed to avoid unnecessary work
        if (newTimeRemainingSeconds === timeRemainingSeconds && timeRemainingSeconds > 0) {
            return;
        }
        
        // Play warning sound for final seconds
        playWarningSound(newTimeRemainingSeconds, { value: lastSoundSecond }, { value: isPlayingSound });
        
        timeRemainingSeconds = newTimeRemainingSeconds;
    }

    // Start countdown timer when modal opens
    // Only react to isOpen and auction, not gameState (which updates frequently)
    $effect(() => {
        if (!isOpen || !auction || !gameState) {
            // Clean up when modal closes or gameState is not available
            if (countdownInterval) {
                clearInterval(countdownInterval);
                countdownInterval = null;
            }
            lastSoundSecond = null;
            isPlayingSound = false;
            hasPlayedOutOfTimeSound = false;
            return;
        }

        // Check if this is a new auction (different propertyId)
        const isNewAuction = currentAuctionId !== auction.propertyId;
        
        if (isNewAuction) {
            // This is a new auction - reset ALL state
            currentAuctionId = auction.propertyId;
            hasCalledEndAuction = false;
            lastSoundSecond = null;
            isPlayingSound = false;
            hasPlayedOutOfTimeSound = false;
            timeRemainingSeconds = 0;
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
        
        // Set up interval
        countdownInterval = setInterval(() => {
            // Check if auction changed or ended
            if (hasCalledEndAuction || currentAuctionId !== auction?.propertyId || !isOpen) {
                if (countdownInterval) {
                    clearInterval(countdownInterval);
                    countdownInterval = null;
                }
                return;
            }
            
            // Only update if we have gameState and haven't ended the auction
            if (gameState && !hasCalledEndAuction) {
                updateTimeRemaining();
            }
        }, 1000);
        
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

    // Resume countdown when a new bid extends the auction after a premature local expiry
    $effect(() => {
        if (
            !gameState ||
            !shouldResumeAuctionAfterLocalExpiry(
                gameState,
                hasCalledEndAuction,
                auction?.lastBidTime != null,
                gameState.activeAuction != null
            )
        ) {
            return;
        }
        hasCalledEndAuction = false;
        hasPlayedOutOfTimeSound = false;
        updateTimeRemaining();
    });

    // Get highest bidder info (use explicit null check: highestBidderSlot can be 0)
    const highestBidder = $derived.by(() => {
        if (auction?.highestBidderSlot == null || !gameState) return null;
        return gameState.players.find(p => p.slotIndex === auction.highestBidderSlot) || null;
    });

    // Check if player can afford the bid - only when gameState is available
    const canAffordBid = $derived(gameState ? playerCredits >= bidAmount : false);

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
        if (!auction || !onbid || hasPassed || !gameState) return;
        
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

    function handleSliderChange(value: number) {
        if (!isNaN(value) && value >= minBid && value <= maxBid) {
            bidAmount = value;
            error = null;
        }
    }
</script>

<GameModal {isOpen} title="Auction" showCloseButton={false} onclose={() => {}} width="500px">
    <div class="auction-content">
        {#if auction && gameState}
            <AuctionInfoDisplay
                {auction}
                {highestBidder}
                {timeRemainingSeconds}
                {remainingPlayersCount}
                {hasPassed}
                {isHighestBidder}
            />

            {#if !hasPassed}
                <AuctionBidControls
                    {bidAmount}
                    {minBid}
                    {maxBid}
                    {playerCredits}
                    {isSubmitting}
                    {isHighestBidder}
                    {canAffordBid}
                    {error}
                    onBidAmountChange={handleSliderChange}
                />
            {/if}
        {:else if auction && !gameState}
            <div class="loading-state">Loading auction data...</div>
        {/if}
    </div>

    {#snippet footer()}
        {#if auction && gameState}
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
        {/if}
    {/snippet}
</GameModal>

<style>
    .auction-content {
        padding: 1rem 0;
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
    }

    .loading-state {
        text-align: center;
        padding: 2rem;
        color: #9ca3af;
    }
</style>
