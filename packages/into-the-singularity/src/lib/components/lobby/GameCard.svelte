<script lang="ts">
    import { goto } from '$app/navigation';
    import { CopyToClipboardButton, buildRoomInviteUrl, playPath } from 'shared-ui';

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
        if (onjoin) {
            onjoin({ gameId: game.gameId });
            return;
        }
        void goto(playPath(game.gameId));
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
            <span class="game-name">Open game</span>
            <span class="meta-sep" aria-hidden="true">·</span>
            <span class="game-id">
                <span class="id-prefix">Room:</span>
                <code>{game.roomCode ?? '————'}</code>
                {#if game.roomCode}
                    <CopyToClipboardButton
                        size="sm"
                        variant="default"
                        title="Copy invite link"
                        copiedTitle="Copied!"
                        ariaLabel="Copy invite link"
                        text={buildRoomInviteUrl(game.roomCode)}
                        showCopiedText={true}
                    />
                {/if}
            </span>
            <span class="meta-sep" aria-hidden="true">·</span>
            <span class="player-count">
                {playerCount}/{maxPlayers} players
            </span>
        </div>
        {#if openSlotCount > 0}
            <button type="button" class="join-btn" data-testid="lobby-join-button" onclick={handleJoin}>
                Choose seat
            </button>
        {/if}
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
</div>

<style>
    .game-card {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid #374151;
        border-radius: 8px;
        padding: 0.625rem 0.75rem;
        transition: all 0.2s;
    }

    .game-card:hover {
        border-color: #4c1d95;
        background: rgba(255, 255, 255, 0.08);
    }

    .game-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem 0.625rem;
    }

    .header-primary {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.375rem 0.5rem;
        flex: 1 1 12rem;
        min-width: 0;
    }

    .game-name {
        font-weight: 600;
        color: #e5e7eb;
        white-space: nowrap;
    }

    .meta-sep {
        color: #4b5563;
        user-select: none;
        line-height: 1;
    }

    .game-id {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        font-size: 0.75rem;
        color: #9ca3af;
        min-width: 0;
    }

    .id-prefix {
        color: #6b7280;
    }

    .game-id code {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        color: #d1d5db;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 14rem;
    }

    .player-count {
        color: #9ca3af;
        font-size: 0.8rem;
        white-space: nowrap;
    }

    .join-btn {
        flex-shrink: 0;
        margin-left: auto;
        padding: 0.35rem 0.9rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 4px;
        color: white;
        cursor: pointer;
        font-size: 0.8rem;
        font-weight: 600;
        transition: all 0.2s;
    }

    .join-btn:hover {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
        transform: translateY(-1px);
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

    @media (max-width: 480px) {
        .meta-sep {
            display: none;
        }

        .header-primary {
            gap: 0.35rem 0.625rem;
        }

        .game-id code {
            max-width: 10rem;
        }
    }
</style>
