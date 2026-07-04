<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import { CopyToClipboardButton, buildGameInviteUrl } from 'shared-ui';
    import { formatTimeAgo } from 'shared-ui';

    const dispatch = createEventDispatcher<{ join: { gameId: string } }>();

    export let game: any;

    $: playerCount = game.players?.length || game.playerSlots?.length || 0;
    $: neutralPlanets = game.settings?.neutralPlanetCount ?? 8;
    $: totalPlanets = playerCount + neutralPlanets;
    $: openSlots = game.playerSlots?.filter((s: any) => {
        if (s.type !== 'Open') return false;
        return !game.players?.some((p: any) => p.slotIndex === s.slotIndex);
    }) || [];
    $: timeAgo = game.createdAt ? formatTimeAgo(game.createdAt) : '';

    function handleJoin() {
        dispatch('join', { gameId: game.gameId });
    }

    function rosterLabel(slot: { slotIndex: number; type: string; name?: string }): string {
        const player = game.players?.find((p: any) => p.slotIndex === slot.slotIndex);
        if (player?.name) return player.name;
        if (slot.type === 'AI') return 'Computer';
        if (slot.type === 'Open') return 'Empty';
        return slot.name || `Player ${slot.slotIndex + 1}`;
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
    {#if game.playerSlots?.length}
        <div class="roster">
            {#each game.playerSlots as slot}
                <span class="roster-slot {slot.type === 'Open' && !game.players?.some((p: any) => p.slotIndex === slot.slotIndex) ? 'empty' : 'filled'}">
                    {rosterLabel(slot)}
                </span>
            {/each}
        </div>
    {/if}
    {#if openSlots.length > 0}
        <div class="join-action">
            <button
                type="button"
                class="join-btn"
                data-testid="lobby-join-button"
                on:click={handleJoin}
            >
                Join
            </button>
        </div>
    {/if}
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
        flex-wrap: wrap;
    }

    .roster {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-bottom: 0.75rem;
    }

    .roster-slot {
        font-size: 0.8rem;
        font-weight: 600;
        padding: 0.35rem 0.6rem;
        border-radius: 6px;
        border: 1px solid #374151;
        color: #e5e7eb;
    }

    .roster-slot.empty {
        color: #9ca3af;
        font-style: italic;
        font-weight: 500;
    }

    .join-action {
        display: flex;
        justify-content: center;
    }

    .join-btn {
        padding: 0.5rem 1.25rem;
        background: linear-gradient(135deg, #10b981, #059669);
        border: 2px solid #047857;
        border-radius: 4px;
        color: white;
        cursor: pointer;
        font-size: 0.9rem;
        font-weight: 600;
        transition: all 0.2s ease;
    }

    .join-btn:hover {
        background: linear-gradient(135deg, #059669, #047857);
        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.4);
        transform: translateY(-1px);
    }
</style>
