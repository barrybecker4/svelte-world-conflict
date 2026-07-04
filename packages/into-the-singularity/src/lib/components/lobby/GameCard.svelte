<script lang="ts">
    import { CopyToClipboardButton, buildGameInviteUrl } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';

    interface Props {
        game: any;
        onjoin?: (event: { gameId: string }) => void;
    }

    let { game, onjoin }: Props = $props();

    const playerCount = $derived(game.players?.length || 0);
    const maxPlayers = $derived(game.maxPlayers || game.pendingConfiguration?.playerSlots?.length || 0);
    const playerSlots = $derived(game.pendingConfiguration?.playerSlots ?? []);
    const openSlotCount = $derived(
        playerSlots.filter((s: any) => {
            if (s.type !== 'Open') return false;
            return !game.players?.some((p: any) => p.slotIndex === s.slotIndex);
        }).length
    );

    function handleJoin() {
        if (!onjoin) {
            logger.error('[GameCard] onjoin callback is not defined');
            return;
        }
        onjoin({ gameId: game.gameId });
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
    {#if playerSlots.length > 0}
        <div class="roster">
            {#each playerSlots as slot}
                <span class="roster-slot">
                    {rosterLabel(slot)}
                </span>
            {/each}
        </div>
    {/if}
    {#if openSlotCount > 0}
        <div class="join-action">
            <button
                type="button"
                class="join-btn"
                data-testid="lobby-join-button"
                onclick={handleJoin}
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

    .join-action {
        display: flex;
        justify-content: center;
    }

    .join-btn {
        padding: 0.5rem 1.25rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 4px;
        color: white;
        cursor: pointer;
        font-size: 0.85rem;
        font-weight: 500;
        transition: all 0.2s;
    }

    .join-btn:hover {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
        transform: translateY(-1px);
    }
</style>
