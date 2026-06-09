<script lang="ts">
    import { CopyToClipboardButton, buildGameInviteUrl } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';

    interface Props {
        game: any;
        onjoin?: (event: { gameId: string; slotIndex: number }) => void;
    }

    let { game, onjoin }: Props = $props();

    const playerCount = $derived(game.players?.length || 0);
    const maxPlayers = $derived(game.maxPlayers || game.pendingConfiguration?.playerSlots?.length || 0);
    const openSlots = $derived(
        (game.pendingConfiguration?.playerSlots ?? []).filter((s: any) => {
            if (s.type !== 'Open') return false;
            const filled = game.players?.some((p: any) => p.slotIndex === s.slotIndex);
            return !filled;
        })
    );

    function handleJoinSlot(slotIndex: number) {
        if (!onjoin) {
            logger.error('[GameCard] onjoin callback is not defined');
            return;
        }
        onjoin({ gameId: game.gameId, slotIndex });
    }
</script>

<div class="game-card">
    <div class="game-info">
        <span class="game-name">Open game</span>
        <span class="player-count">
            {playerCount}/{maxPlayers} players
        </span>
    </div>
    <div class="game-id">
        <span>ID: {game.gameId}</span>
        <CopyToClipboardButton
            size="sm"
            variant="default"
            title="Copy invite link"
            copiedTitle="Copied!"
            ariaLabel="Copy invite link"
            text={buildGameInviteUrl(game.gameId)}
            showCopiedText={true}
        />
    </div>
    <div class="slots">
        {#if openSlots.length > 0}
            {#each openSlots as slot}
                <button
                    type="button"
                    class="slot-btn"
                    onclick={() => handleJoinSlot(slot.slotIndex)}
                >
                    Join Slot {slot.slotIndex + 1}
                </button>
            {/each}
        {:else}
            <span class="no-slots">No open slots</span>
        {/if}
    </div>
</div>

<style>
    .game-card {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid #374151;
        border-radius: 8px;
        padding: 1rem;
        transition: all 0.2s;
    }

    .game-card:hover {
        border-color: #4c1d95;
        background: rgba(255, 255, 255, 0.08);
    }

    .game-info {
        display: flex;
        justify-content: space-between;
        margin-bottom: 0.5rem;
    }

    .game-name {
        font-weight: 500;
        color: #e5e7eb;
    }

    .player-count {
        color: #9ca3af;
        font-size: 0.9rem;
    }

    .game-id {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.75rem;
        color: #6b7280;
        font-family: monospace;
        margin-bottom: 0.75rem;
    }

    .slots {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
    }

    .slot-btn {
        padding: 0.5rem 1rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 4px;
        color: white;
        cursor: pointer;
        font-size: 0.85rem;
        font-weight: 500;
        transition: all 0.2s;
    }

    .slot-btn:hover {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
        transform: translateY(-1px);
    }

    .no-slots {
        color: #9ca3af;
        font-size: 0.85rem;
    }
</style>
