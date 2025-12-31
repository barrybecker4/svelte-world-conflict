<script lang="ts">
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import type { PlayerEvent } from '$lib/client/stores/playerEventStore';
    import { playerEvents } from '$lib/client/stores/playerEventStore';
    import { get } from 'svelte/store';
    import { onDestroy, onMount } from 'svelte';
    import TokenIcon from '../board/TokenIcon.svelte';

    interface Props {
        gameState: GalactopolyGameStateData | null;
    }

    let { gameState }: Props = $props();

    let isExpanded = $state(false);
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
            if (!userHasScrolled && events.length > previousCount && scrollContainer && isExpanded) {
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

    function toggleExpanded() {
        isExpanded = !isExpanded;
        // Reset scroll tracking when expanding
        if (isExpanded) {
            userHasScrolled = false;
        }
    }

    function handleScroll() {
        if (scrollContainer) {
            // Track if user has scrolled away from top
            userHasScrolled = scrollContainer.scrollTop > 10;
        }
    }

    const mostRecentEvent = $derived(events.length > 0 ? events[0] : null);
</script>

<div class="event-log-container">
    <div class="event-log-header">
        <button 
            class="toggle-button" 
            onclick={toggleExpanded}
            aria-label={isExpanded ? 'Collapse event log' : 'Expand event log'}
        >
            <span class="toggle-icon" class:expanded={isExpanded}>▼</span>
            <span class="header-text">Events</span>
        </button>
    </div>

    {#if isExpanded}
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
                {#each events as event (event.id)}
                    <div 
                        class="event-row" 
                        class:is-new={event.isNew}
                    >
                        <div class="event-token">
                            <TokenIcon 
                                token={event.playerToken} 
                                slotIndex={event.playerSlotIndex}
                                size="1.25rem"
                            />
                        </div>
                        <div class="event-message">{@html event.message}</div>
                    </div>
                {/each}
            {/if}
        </div>
    {:else if mostRecentEvent}
        <div class="event-log-collapsed">
            <div class="event-row">
                <div class="event-token">
                    <TokenIcon 
                        token={mostRecentEvent.playerToken} 
                        slotIndex={mostRecentEvent.playerSlotIndex}
                        size="1.25rem"
                    />
                </div>
                <div class="event-message">{@html mostRecentEvent.message}</div>
            </div>
        </div>
    {/if}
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

    .event-log-header {
        display: flex;
        align-items: center;
        padding: 0.5rem 0.75rem;
        background-color: rgba(30, 41, 59, 0.3);
        border-bottom: 1px solid rgba(203, 213, 225, 0.1);
    }

    .toggle-button {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        background: none;
        border: none;
        color: #cbd5e1;
        cursor: pointer;
        padding: 0.25rem;
        font-size: clamp(0.7rem, 1vw, 0.85rem);
        transition: color 0.2s;
        width: 100%;
        text-align: left;
    }

    .toggle-button:hover {
        color: #ffffff;
    }

    .toggle-icon {
        font-size: 0.7rem;
        transition: transform 0.2s;
        display: inline-block;
    }

    .toggle-icon.expanded {
        transform: rotate(180deg);
    }

    .header-text {
        font-weight: 600;
    }

    .event-log-expanded {
        max-height: 300px;
        overflow-y: auto;
        overflow-x: hidden;
        padding: 0.5rem;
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

    .event-log-collapsed {
        padding: 0.5rem;
    }

    .event-row {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.5rem 0.75rem;
        border-radius: 0.375rem;
        font-size: clamp(0.65rem, 1vw, 0.85rem);
        transition: all 0.3s ease;
        background-color: rgba(30, 41, 59, 0.2);
        margin-bottom: 0.25rem;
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

    .event-row.is-new .event-message {
        color: #ffffff;
        font-weight: 500;
    }

    .empty-state {
        padding: 1rem;
        text-align: center;
        color: #94a3b8;
        font-size: clamp(0.65rem, 1vw, 0.85rem);
        font-style: italic;
    }
</style>

