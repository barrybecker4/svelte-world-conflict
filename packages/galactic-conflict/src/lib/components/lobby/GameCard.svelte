<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import { CopyToClipboardButton, buildRoomInviteUrl } from 'shared-ui';
    import { formatTimeAgo } from 'shared-ui';

    const dispatch = createEventDispatcher<{ join: { gameId: string } }>();

    export let game: any;

    $: playerCount = game.players?.length || game.playerSlots?.length || 0;
    $: neutralPlanets = game.settings?.neutralPlanetCount ?? 8;
    $: totalPlanets = playerCount + neutralPlanets;
    $: openSlots =
        game.playerSlots?.filter((s: any) => {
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

<div class="game-card" data-game-id={game.gameId}>
    <div class="game-header">
        <div class="header-primary">
            <span class="game-id">
                {#if game.roomCode}
                    <code class="room-code-chip" data-testid="lobby-room-code">{game.roomCode}</code>
                    <CopyToClipboardButton
                        size="sm"
                        variant="default"
                        aria-label="Copy invite link"
                        title="Copy invite link"
                        copiedTitle="Copied!"
                        text={buildRoomInviteUrl(game.roomCode)}
                    />
                {/if}
            </span>
            <span class="meta-sep" aria-hidden="true">·</span>
            <span class="player-count">
                {game.players?.length || 0}/{game.playerSlots?.length || 0} players
            </span>
        </div>
        {#if openSlots.length > 0}
            <button type="button" class="join-btn" data-testid="lobby-join-button" on:click={handleJoin}>
                Choose seat
            </button>
        {/if}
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
                <span
                    class="roster-slot {slot.type === 'Open' &&
                    !game.players?.some((p: any) => p.slotIndex === slot.slotIndex)
                        ? 'empty'
                        : 'filled'}"
                >
                    {rosterLabel(slot)}
                </span>
            {/each}
        </div>
    {/if}
</div>

<style>
    .game-card {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid #374151;
        border-radius: 8px;
        padding: 0.625rem 0.75rem;
    }

    .game-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem 0.625rem;
        margin-bottom: 0.5rem;
    }

    .header-primary {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.375rem 0.5rem;
        flex: 1 1 12rem;
        min-width: 0;
    }

    .meta-sep {
        color: #4b5563;
        user-select: none;
        line-height: 1;
    }

    .game-id {
        font-weight: 500;
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .player-count {
        color: #9ca3af;
        font-size: 0.8rem;
        white-space: nowrap;
    }

    .settings-preview {
        display: flex;
        gap: 0.75rem;
        font-size: 0.8rem;
        color: #9ca3af;
        margin-bottom: 0.5rem;
        flex-wrap: wrap;
    }

    .roster {
        display: flex;
        gap: 0.35rem;
        flex-wrap: wrap;
        margin-top: 0.5rem;
        padding-top: 0.5rem;
        border-top: 1px solid rgba(55, 65, 81, 0.6);
    }

    .roster-slot {
        font-size: 0.75rem;
        font-weight: 600;
        padding: 0.2rem 0.5rem;
        border-radius: 4px;
        border: 1px solid #374151;
        color: #e5e7eb;
    }

    .roster-slot.empty {
        color: #9ca3af;
        font-style: italic;
        font-weight: 500;
    }

    .join-btn {
        flex-shrink: 0;
        margin-left: auto;
        padding: 0.35rem 0.9rem;
        background: linear-gradient(135deg, #10b981, #059669);
        border: 2px solid #047857;
        border-radius: 4px;
        color: white;
        cursor: pointer;
        font-size: 0.8rem;
        font-weight: 600;
        transition: all 0.2s ease;
    }

    .join-btn:hover {
        background: linear-gradient(135deg, #059669, #047857);
        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.4);
        transform: translateY(-1px);
    }

    @media (max-width: 480px) {
        .meta-sep {
            display: none;
        }
    }
</style>
