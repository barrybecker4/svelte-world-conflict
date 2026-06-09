<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import { CopyToClipboardButton, buildGameInviteUrl } from 'shared-ui';
    import { formatTimeAgo } from 'shared-ui';

    const dispatch = createEventDispatcher();

    export let game: any;

    $: playerCount = game.players?.length || game.playerSlots?.length || 0;
    $: neutralPlanets = game.settings?.neutralPlanetCount ?? 8;
    $: totalPlanets = playerCount + neutralPlanets;
    $: openSlots = game.playerSlots?.filter((s: any) => {
        // Only show slots that are marked as Open AND not already taken by a player
        if (s.type !== 'Open') return false;
        return !game.players?.some((p: any) => p.slotIndex === s.slotIndex);
    }) || [];
    $: timeAgo = game.createdAt ? formatTimeAgo(game.createdAt) : '';

    function handleJoinSlot(slotIndex: number) {
        dispatch('join', { gameId: game.gameId, slotIndex });
    }
</script>

<div class="game-card">
    <div class="game-info">
        <span class="game-id">
            Game: {game.gameId}
            <CopyToClipboardButton
                size="sm"
                variant="default"
                aria-label="Copy invite link"
                title="Copy invite link"
                copiedTitle="Copied!"
                text={buildGameInviteUrl(game.gameId)}
            />
        </span>
        <span class="player-count">
            {game.players?.length || 0}/{game.playerSlots?.length || 0} players
        </span>
    </div>
    <div class="settings-preview">
        <span>🪐 {totalPlanets} planets ({neutralPlanets} neutral)</span>
        <span>⏱️ {game.settings?.gameDuration || 15}min</span>
        {#if timeAgo}
            <span>🕐 {timeAgo}</span>
        {/if}
    </div>
    <div class="slots">
        {#each openSlots as slot}
            <button
                class="slot-btn"
                on:click={() => handleJoinSlot(slot.slotIndex)}
            >
                Join Slot {slot.slotIndex + 1}
            </button>
        {/each}
    </div>
</div>

<style>
    .game-card {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid #374151;
        border-radius: 8px;
        padding: 1rem;
    }

    .game-info {
        display: flex;
        justify-content: space-between;
        margin-bottom: 0.5rem;
    }

    .game-id {
        font-weight: 500;
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }

    .player-count {
        color: #9ca3af;
    }

    .settings-preview {
        display: flex;
        gap: 1rem;
        font-size: 0.85rem;
        color: #9ca3af;
        margin-bottom: 0.75rem;
    }

    .slots {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
    }

    .slot-btn {
        padding: 0.5rem 1rem;
        background: linear-gradient(135deg, #10b981, #059669);
        border: 2px solid #047857;
        border-radius: 4px;
        color: white;
        cursor: pointer;
        font-size: 0.85rem;
        font-weight: 600;
        transition: all 0.2s ease;
    }

    .slot-btn:hover {
        background: linear-gradient(135deg, #059669, #047857);
        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.4);
        transform: translateY(-1px);
    }
</style>
