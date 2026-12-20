<script lang="ts">
    import type { JoinMode } from '../../lobby/types';
    import Button from '../ui/Button.svelte';
    import CopyToClipboardButton from '../ui/CopyToClipboardButton.svelte';
    import { getSlotButtonVariant, formatTimeAgo, type BaseSlotInfo } from '../../utils/slotUtils';
    import { buildGameInviteUrl } from '../../utils/inviteLink';

    interface OpenGame {
        gameId: string;
        creator?: string;
        playerCount: number;
        maxPlayers: number;
        createdAt: number;
        roomCode?: string;
    }

    interface OpenGamesManager {
        getSlotInfo(game: OpenGame, slotIndex: number): BaseSlotInfo;
        joinGameInSlot?(gameId: string, slotIndex: number): void;
        joinGame?(gameId: string): void;
    }

    interface Props {
        game: OpenGame;
        gamesManager: OpenGamesManager;
        /** Fallback roster size when game.maxPlayers is missing or invalid. */
        maxPlayers?: number;
        /** Override the per-slot header label. Defaults to "Player {slotIndex + 1}". */
        slotLabel?: (slotIndex: number) => string;
        /** 'single' shows one Join button; 'slots' shows per-slot join buttons. */
        joinMode?: JoinMode;
        /** True while a join request for this game is in flight. */
        joining?: boolean;
        /** Label shown on the join button while joining. */
        joiningLabel?: string;
    }

    let {
        game,
        gamesManager,
        maxPlayers = 4,
        slotLabel = (i: number) => `Player ${i + 1}`,
        joinMode = 'slots',
        joining = false,
        joiningLabel = 'Joining…'
    }: Props = $props();

    let rosterSize = $derived(
        typeof game.maxPlayers === 'number' && game.maxPlayers > 0 ? game.maxPlayers : maxPlayers
    );

    let visibleSlots = $derived(
        Array(rosterSize)
            .fill(0)
            .map((_, slotIndex) => ({
                slotIndex,
                slotInfo: gamesManager.getSlotInfo(game, slotIndex)
            }))
            .filter(({ slotInfo }) => slotInfo.type !== 'disabled')
    );

    let openSlotCount = $derived(visibleSlots.filter(({ slotInfo }) => slotInfo.canJoin).length);

    function handleSlotClick(slotIndex: number, slotInfo: BaseSlotInfo) {
        if (joining || !slotInfo.canJoin) return;
        gamesManager.joinGameInSlot?.(game.gameId, slotIndex);
    }

    function handleJoinClick() {
        if (joining || openSlotCount <= 0) return;
        gamesManager.joinGame?.(game.gameId);
    }

    function getSlotLabel(slotInfo: BaseSlotInfo): string {
        if (slotInfo.type === 'ai') return 'Computer';
        if (slotInfo.type === 'open') return 'Empty';
        return slotInfo.name;
    }

    function getSlotDisplayVariant(slotInfo: BaseSlotInfo): string {
        if (slotInfo.type === 'open') return 'empty';
        return slotInfo.type;
    }
</script>

<div class="game-card" data-game-id={game.gameId}>
    <div class="game-header">
        <div class="header-primary">
            <span class="game-title">
                {#if game.roomCode}
                    <code class="room-code-chip" data-testid="lobby-room-code">{game.roomCode}</code>
                {:else}
                    <code class="game-id-chip">{game.gameId}</code>
                {/if}
                <CopyToClipboardButton
                    size="sm"
                    variant="default"
                    aria-label="Copy invite link"
                    title="Copy invite link"
                    copiedTitle="Copied!"
                    text={buildGameInviteUrl(game.gameId)}
                />
            </span>
            <span class="meta-sep" aria-hidden="true">·</span>
            <span class="game-details">
                <span class="player-count">
                    {game.playerCount}/{game.maxPlayers} players
                </span>
                <span class="separator">•</span>
                <span class="game-age">
                    {formatTimeAgo(game.createdAt)}
                </span>
            </span>
            {#if openSlotCount > 0}
                <span class="open-badge">{openSlotCount} open</span>
            {/if}
        </div>
        {#if joinMode === 'single' && openSlotCount > 0}
            <Button
                variant="primary"
                size="sm"
                data-testid="lobby-join-button"
                loading={joining}
                disabled={joining}
                onclick={handleJoinClick}
                customClass="join-button header-join-button"
            >
                {joining ? joiningLabel : 'Join'}
            </Button>
        {/if}
    </div>

    {#if joinMode === 'single'}
        <div class="player-roster compact-roster" style="--slot-count: {rosterSize}">
            {#each visibleSlots as { slotIndex, slotInfo }}
                <span class="roster-name {getSlotDisplayVariant(slotInfo)}">
                    {getSlotLabel(slotInfo)}
                </span>
            {/each}
        </div>
    {:else}
        <div class="player-slots" style="--slot-count: {rosterSize}">
            {#each visibleSlots as { slotIndex, slotInfo }}
                <div class="player-slot">
                    <div class="slot-label">{slotLabel(slotIndex)}</div>
                    <Button
                        variant={getSlotButtonVariant(slotInfo) as
                            'primary' | 'secondary' | 'danger' | 'success' | 'ghost'}
                        size="sm"
                        disabled={!slotInfo.canJoin || joining}
                        loading={joining && slotInfo.canJoin}
                        onclick={() => handleSlotClick(slotIndex, slotInfo)}
                        customClass="slot-button {slotInfo.type}"
                    >
                        {slotInfo.type === 'open' ? (joining ? joiningLabel : 'Join') : getSlotLabel(slotInfo)}
                    </Button>
                </div>
            {/each}
        </div>
    {/if}
</div>

<style>
    .game-card {
        background: var(--bg-panel-light, rgba(30, 41, 59, 0.8));
        border: 1px solid var(--border-light, #475569);
        border-radius: var(--radius-lg, 8px);
        padding: 0.625rem 0.75rem;
        margin-bottom: 0.75rem;
        transition: all 0.2s;
    }

    .game-card:hover {
        border-color: var(--color-primary-400, #60a5fa);
        background: var(--bg-panel-light, rgba(30, 41, 59, 0.95));
    }

    .game-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        margin-bottom: 0.5rem;
        gap: 0.5rem;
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
        color: var(--border-light, #475569);
        user-select: none;
        line-height: 1;
    }

    .game-title {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        min-width: 0;
    }

    .room-code-chip {
        font-size: 0.8rem;
        font-weight: 800;
        letter-spacing: 0.12em;
        color: var(--text-primary);
        background: rgba(45, 212, 191, 0.12);
        border: 1px solid rgba(45, 212, 191, 0.35);
        padding: 0.15rem 0.5rem;
        border-radius: 4px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    .game-id-chip {
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--text-primary);
        background: rgba(96, 165, 250, 0.1);
        border: 1px solid rgba(96, 165, 250, 0.2);
        padding: 0.15rem 0.45rem;
        border-radius: 4px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 14rem;
    }

    .game-details {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem 0.4rem;
        font-size: 0.8rem;
        color: var(--text-tertiary, #94a3b8);
        white-space: nowrap;
    }

    .separator {
        opacity: 0.5;
    }

    .open-badge {
        background: rgba(34, 197, 94, 0.14);
        color: var(--color-success);
        border: 1px solid rgba(34, 197, 94, 0.28);
        border-radius: 10px;
        padding: 0.1rem 0.45rem;
        font-size: 0.68rem;
        font-weight: 700;
        white-space: nowrap;
    }

    :global(.header-join-button) {
        flex-shrink: 0;
        margin-left: auto;
        min-width: 4.5rem !important;
    }

    .player-slots {
        display: grid;
        grid-template-columns: repeat(var(--slot-count, 4), 1fr);
        gap: 0.4rem;
    }

    .player-roster {
        display: grid;
        grid-template-columns: repeat(var(--slot-count, 4), 1fr);
        gap: 0.4rem;
    }

    .player-roster.compact-roster {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        margin-top: 0.5rem;
        padding-top: 0.5rem;
        border-top: 1px solid rgba(71, 85, 105, 0.55);
    }

    .player-slot {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.375rem;
    }

    .slot-label {
        font-size: 0.75rem;
        color: var(--text-tertiary, #94a3b8);
        font-weight: 500;
    }

    .roster-name {
        font-size: 0.75rem;
        font-weight: 600;
        padding: 0.2rem 0.5rem;
        border-radius: 4px;
        min-width: 0;
        text-align: center;
        border: 1px solid var(--border-light, #475569);
        color: var(--text-primary, #f8fafc);
    }

    .compact-roster .roster-name {
        min-width: auto;
    }

    .roster-name.creator {
        background: linear-gradient(135deg, var(--game-accent), var(--game-accent-strong));
    }

    .roster-name.taken {
        opacity: 0.85;
    }

    .roster-name.empty {
        color: var(--text-tertiary, #94a3b8);
        font-style: italic;
        font-weight: 500;
    }

    .roster-name.ai {
        opacity: 0.6;
        font-style: italic;
    }

    :global(.join-button) {
        min-width: 120px;
    }

    :global(.slot-button) {
        min-width: 80px;
        transition: all 0.2s;
    }

    :global(.slot-button.open:hover) {
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
    }

    :global(.slot-button.creator) {
        background: linear-gradient(135deg, var(--game-accent), var(--game-accent-strong));
    }

    :global(.slot-button.taken) {
        opacity: 0.7;
    }

    :global(.slot-button.ai) {
        opacity: 0.6;
        font-style: italic;
    }

    :global(.slot-button.disabled) {
        opacity: 0.4;
    }

    @media (max-width: 640px) {
        .player-slots,
        .player-roster:not(.compact-roster) {
            grid-template-columns: repeat(2, 1fr);
        }

        .game-header {
            align-items: flex-start;
        }

        .meta-sep {
            display: none;
        }

        .game-id-chip {
            max-width: 10rem;
        }

        :global(.slot-button) {
            min-width: 70px;
        }
    }
</style>
