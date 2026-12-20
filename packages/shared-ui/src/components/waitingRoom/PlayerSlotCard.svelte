<script lang="ts">
    import { formatSlotDisplayName, isRematchReservedOpenName, type BaseSlotInfo } from '../../utils/slotUtils';

    export interface PlayerSlotInfo extends BaseSlotInfo {
        color: string;
    }

    interface Props {
        slotIndex: number;
        slotInfo: PlayerSlotInfo;
        /** Override the per-slot header label. Defaults to "Player {slotIndex + 1}". */
        slotLabel?: (slotIndex: number) => string;
        /** When false, show the full name (wrap/CSS may still clip); default soft-truncates. */
        truncateName?: boolean;
    }

    let { slotIndex, slotInfo, slotLabel = (i: number) => `Player ${i + 1}`, truncateName = true }: Props = $props();

    /** Soft cap so crowded flex rows still show a readable name (full name in title). */
    const displayName = $derived(truncateName ? formatSlotDisplayName(slotInfo.name) : (slotInfo.name?.trim() ?? ''));
    const rematchReserved = $derived(slotInfo.type === 'open' && isRematchReservedOpenName(slotInfo.name));
    const openStatusName = $derived(
        slotInfo.type === 'open' && Boolean(slotInfo.name?.trim()) && slotInfo.name?.trim() !== 'Join'
    );
</script>

<div
    class="player-slot {slotInfo.type}"
    class:current-player={slotInfo.isCurrentPlayer}
    style:border-style={slotInfo.type === 'open' ? 'dashed' : 'solid'}
>
    <div
        class="slot-avatar"
        style:background={slotInfo.type === 'open' ? 'transparent' : slotInfo.color}
        style:border={slotInfo.type === 'open' ? '2px dashed var(--border-light)' : 'none'}
    >
        {#if slotInfo.type === 'open'}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--border-light)" stroke-width="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
            </svg>
        {:else if slotInfo.type === 'ai'}
            <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                style="color: var(--game-accent-soft)"
            >
                <rect x="3" y="11" width="18" height="11" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                <line x1="12" y1="11" x2="12" y2="15" />
            </svg>
        {:else}
            {slotInfo.name.charAt(0).toUpperCase()}
        {/if}
    </div>

    <span class="slot-label">{slotLabel(slotIndex)}</span>

    {#if slotInfo.type === 'open'}
        <span class="waiting-indicator">
            <span class="waiting-dot"></span>
            {#if rematchReserved}
                <span class="player-name reserved-name" title={slotInfo.name}>{displayName}</span>
                <span class="deciding-label">deciding</span>
            {:else if openStatusName}
                <span class="player-name reserved-name" title={slotInfo.name}>{displayName}</span>
            {:else}
                Waiting
            {/if}
        </span>
    {:else}
        <span class="player-name" title={slotInfo.name}>{displayName}</span>
    {/if}

    {#if slotInfo.isCurrentPlayer}
        <span class="current-indicator">You</span>
    {/if}
</div>

<style>
    .player-slot {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        background: rgba(30, 41, 59, 0.6);
        border: 1px solid var(--border-light);
        border-radius: 8px;
        padding: 0.5rem 0.625rem;
        transition: all 0.3s;
        min-width: 0;
        max-width: 100%;
        overflow: hidden;
    }

    .player-slot.current-player {
        border-color: var(--game-accent);
        background: rgba(59, 130, 246, 0.1);
    }

    .slot-label {
        font-size: 0.7rem;
        color: var(--text-tertiary);
        font-weight: 600;
        flex-shrink: 1;
        min-width: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .current-indicator {
        margin-left: auto;
        background: var(--game-accent);
        color: white;
        padding: 0.15rem 0.5rem;
        border-radius: 12px;
        font-size: 0.65rem;
        font-weight: 600;
        flex-shrink: 0;
    }

    .slot-avatar {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 700;
        font-size: 0.75rem;
        color: #fff;
        flex-shrink: 0;
    }

    .player-name {
        flex: 1 1 auto;
        font-weight: 600;
        font-size: 0.9rem;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .player-slot.disabled .player-name {
        opacity: 0.5;
        font-style: italic;
    }

    .player-slot.ai .player-name {
        opacity: 0.8;
        font-style: italic;
    }

    .waiting-indicator {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        font-size: 0.75rem;
        color: var(--color-success);
        font-weight: 600;
        min-width: 0;
        flex: 1 1 auto;
        flex-wrap: wrap;
        overflow: hidden;
    }

    .waiting-indicator .reserved-name {
        color: var(--text-secondary);
        font-weight: 600;
    }

    .deciding-label {
        flex-shrink: 0;
        font-size: 0.7rem;
        font-weight: 600;
        color: var(--color-success);
        opacity: 0.9;
    }

    .waiting-dot {
        width: 5px;
        height: 5px;
        background: var(--color-success);
        border-radius: 50%;
        animation: pulse 2s infinite;
    }

    @keyframes pulse {
        0%,
        100% {
            opacity: 1;
        }
        50% {
            opacity: 0.35;
        }
    }
</style>
