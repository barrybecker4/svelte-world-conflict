<script lang="ts">
    import type { GalactopolyGameStateData, TokenType } from '$lib/game/entities/gameTypes';
    import type { PlayerEvent } from '$lib/client/stores/playerEventStore';
    import { playerEvents } from '$lib/client/stores/playerEventStore';
    import { get } from 'svelte/store';
    import { onDestroy, onMount } from 'svelte';
    import TokenIcon from '../board/TokenIcon.svelte';
    import { parseLogMessageWithTokens } from '$lib/utils/logMessageUtils';

    interface Props {
        gameState: GalactopolyGameStateData | null;
    }

    let { gameState }: Props = $props();

    function getTokenForSlot(event: PlayerEvent, slot: number): TokenType | undefined {
        if (slot === event.playerSlotIndex) return event.playerToken;
        return gameState?.players?.find(p => p.slotIndex === slot)?.token;
    }

    // Initialize with current store value to avoid race conditions
    let events = $state<PlayerEvent[]>([]);
    let scrollContainer = $state<HTMLDivElement | null>(null);
    let userHasScrolled = $state(false);
    let lastEventCount = $state(0);

    let unsubscribeEvents: (() => void) | null = null;

    onMount(() => {
        // IMPORTANT: do NOT wrap this subscription in $effect.
        // Svelte stores call subscribers immediately, and if the callback reads/writes $state,
        // it can get dependency-tracked and cause effect_update_depth_exceeded.
        events = get(playerEvents);
        lastEventCount = events.length;

        unsubscribeEvents = playerEvents.subscribe(value => {
            const previousCount = events.length;
            events = value;

            // Auto-scroll to top if new events added and user hasn't manually scrolled
            if (!userHasScrolled && events.length > previousCount && scrollContainer) {
                requestAnimationFrame(() => {
                    if (scrollContainer) {
                        scrollContainer.scrollTop = 0;
                    }
                });
            }
            lastEventCount = events.length;
        });
    });

    onDestroy(() => {
        unsubscribeEvents?.();
        unsubscribeEvents = null;
    });

    function handleScroll() {
        if (scrollContainer) {
            // Track if user has scrolled away from top
            userHasScrolled = scrollContainer.scrollTop > 10;
        }
    }
</script>

<div class="event-log-container">
    <div
        class="event-log-expanded"
        bind:this={scrollContainer}
        onscroll={handleScroll}
        role="log"
        aria-live="polite"
        aria-label="Player event log"
    >
        {#if events.length === 0}
            <div class="empty-state">No events yet</div>
        {:else}
            {#each events as event, index (event.id)}
                <div
                    class="event-row"
                    class:is-new={event.isNew}
                    class:is-most-recent={index === 0}
                    class:complete-set={event.eventType === 'complete-set'}
                >
                    <div class="event-token">
                        <TokenIcon
                            token={event.playerToken}
                            slotIndex={event.playerSlotIndex}
                            size="clamp(0.5rem, 1vmin, 1.4rem)"
                        />
                    </div>
                    <div class="event-message">
                        {#each parseLogMessageWithTokens(event.message) as segment}
                            {#if typeof segment === 'string'}
                                {@html segment}
                            {:else}
                                {#if getTokenForSlot(event, segment.slot)}
                                    <span class="inline-token">
                                        <TokenIcon
                                            token={getTokenForSlot(event, segment.slot)!}
                                            slotIndex={segment.slot}
                                            size="clamp(0.5rem, 1vmin, 1.2rem)"
                                        />
                                    </span>
                                {/if}
                            {/if}
                        {/each}
                    </div>
                </div>
            {/each}
        {/if}
    </div>
</div>

<style>
    .event-log-container {
        width: 100%;
        margin-top: 1rem;
        background-color: rgba(15, 23, 42, 0.5);
        backdrop-filter: blur(4px);
        border: 1px solid rgba(203, 213, 225, 0.1);
        border-radius: 0.5rem;
        overflow: hidden;
    }

    .event-log-expanded {
        max-height: 300px;
        overflow-y: auto;
        overflow-x: hidden;
    }

    .event-log-expanded::-webkit-scrollbar {
        width: 6px;
    }

    .event-log-expanded::-webkit-scrollbar-track {
        background: rgba(15, 23, 42, 0.3);
        border-radius: 3px;
    }

    .event-log-expanded::-webkit-scrollbar-thumb {
        background: rgba(203, 213, 225, 0.3);
        border-radius: 3px;
    }

    .event-log-expanded::-webkit-scrollbar-thumb:hover {
        background: rgba(203, 213, 225, 0.5);
    }

    .event-row {
        display: flex;
        align-items: center;
        gap: clamp(0.1rem, 0.8vmin, 0.75rem);
        padding: clamp(0.1rem, 0.6vmin, 0.5rem) clamp(0.1rem, 0.8vmin, 0.75rem);
        border-radius: 0.375rem;
        font-size: clamp(0.5rem, 0.8vmin, 0.85rem);
        transition: all 0.3s ease;
        background-color: rgba(30, 41, 59, 0.2);
        margin-bottom: clamp(0.05rem, 1vmin, 0.25rem);
    }

    .event-row:last-child {
        margin-bottom: 0;
    }

    .event-row.is-new {
        background-color: rgba(37, 99, 235, 0.4);
        border: 1px solid rgba(37, 99, 235, 0.6);
        box-shadow: 0 0 12px rgba(37, 99, 235, 0.3);
        animation: highlightPulse 0.5s ease-out;
    }

    .event-row.is-most-recent {
        background-color: rgba(37, 99, 235, 0.4);
        border: 1px solid rgba(37, 99, 235, 0.6);
        box-shadow: 0 0 12px rgba(37, 99, 235, 0.3);
    }

    .event-row.is-most-recent .event-message {
        color: #ffffff;
        font-weight: 500;
    }

    @keyframes highlightPulse {
        0% {
            box-shadow: 0 0 20px rgba(37, 99, 235, 0.5);
            transform: scale(1.02);
        }
        100% {
            box-shadow: 0 0 12px rgba(37, 99, 235, 0.3);
            transform: scale(1);
        }
    }

    .event-token {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .event-message {
        flex: 1;
        color: #e2e8f0;
        line-height: 1.4;
        text-align: left;
    }

    .event-message :global(.inline-token) {
        display: inline-flex;
        align-items: center;
        vertical-align: middle;
        margin-left: 0.1em;
    }

    .event-row.is-new .event-message {
        color: #ffffff;
        font-weight: 500;
    }

    .event-row.complete-set {
        background-color: rgba(255, 215, 0, 0.5);
        border: 2px solid rgba(255, 215, 0, 0.8);
        box-shadow: 0 0 20px rgba(255, 215, 0, 0.6);
        animation: completeSetPulse 0.8s ease-out, completeSetHighlight 5s ease-out;
    }

    .event-row.complete-set.is-new {
        animation: completeSetPulse 0.8s ease-out, completeSetHighlight 6s ease-out;
    }

    .event-row.complete-set .event-message {
        color: #ffffff;
        font-weight: 600;
        text-shadow: 0 0 8px rgba(255, 215, 0, 0.8);
    }

    @keyframes completeSetPulse {
        0% {
            transform: scale(1);
            box-shadow: 0 0 20px rgba(255, 215, 0, 0.6);
        }
        50% {
            transform: scale(1.05);
            box-shadow: 0 0 30px rgba(255, 215, 0, 0.9);
        }
        100% {
            transform: scale(1);
            box-shadow: 0 0 20px rgba(255, 215, 0, 0.6);
        }
    }

    @keyframes completeSetHighlight {
        0% {
            background-color: rgba(255, 215, 0, 0.7);
            border-color: rgba(255, 215, 0, 1);
        }
        100% {
            background-color: rgba(255, 215, 0, 0.3);
            border-color: rgba(255, 215, 0, 0.5);
        }
    }

    .empty-state {
        padding: 1rem;
        text-align: center;
        color: #94a3b8;
        font-size: clamp(0.65rem, 1vmin, 0.85rem);
        font-style: italic;
    }
</style>

