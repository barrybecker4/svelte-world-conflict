<script lang="ts">
    import { formatSlotDisplayName, type BaseSlotInfo } from '../../utils/slotUtils';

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
        /** Visitor or seated player may take or switch to this open seat. */
        actionLabel?: string;
        actionDisabled?: boolean;
        onAction?: () => void;
    }

    let {
        slotIndex,
        slotInfo,
        slotLabel = (i: number) => `Player ${i + 1}`,
        truncateName = true,
        actionLabel,
        actionDisabled = false,
        onAction
    }: Props = $props();

    const occupant = $derived(slotInfo.type === 'open' ? '' : (slotInfo.name?.trim() ?? ''));
    const displayName = $derived(truncateName ? formatSlotDisplayName(occupant) : occupant);
    const reservedFor = $derived(slotInfo.reservedFor?.trim() ?? '');
    const status = $derived.by(() => {
        if (slotInfo.type === 'open') return reservedFor ? `Reserved for ${reservedFor}` : 'Open';
        if (slotInfo.type === 'ai') return 'Computer';
        return displayName;
    });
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
            {occupant.charAt(0).toUpperCase()}
        {/if}
    </div>

    <span class="slot-label">{slotLabel(slotIndex)}</span>

    <span class="player-name" class:reserved-name={slotInfo.type === 'open'} title={status}>{status}</span>

    {#if slotInfo.isHost || slotInfo.type === 'creator'}
        <span class="host-indicator">Host</span>
    {/if}
    {#if slotInfo.isCurrentPlayer}
        <span class="current-indicator">You</span>
    {/if}
    {#if actionLabel && onAction}
        <button
            type="button"
            class="slot-action"
            data-testid={`claim-seat-${slotIndex}`}
            disabled={actionDisabled}
            onclick={onAction}
        >
            {actionLabel}
        </button>
    {/if}
</div>

<style>
    .player-slot {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        background: rgba(30, 41, 59, 0.6);
        border: 1px solid var(--border-light);
        border-radius: 10px;
        padding: 0.5rem 0.625rem;
        transition: all 0.3s;
        min-width: 0;
        max-width: 100%;
        overflow: hidden;
    }

    .player-slot.current-player {
        border-color: var(--game-accent);
        box-shadow: 0 0 0 1px var(--game-accent-glow, rgba(59, 130, 246, 0.35));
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

    .current-indicator,
    .host-indicator {
        font-size: 0.68rem;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        flex-shrink: 0;
    }

    .host-indicator {
        color: var(--game-accent-soft);
    }

    .current-indicator {
        color: var(--game-accent);
        margin-left: auto;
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

    .reserved-name {
        color: var(--text-secondary);
        font-weight: 500;
    }

    .slot-avatar {
        width: 1.5rem;
        height: 1.5rem;
        border-radius: 999px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        font-size: 0.75rem;
        font-weight: 700;
        color: white;
    }

    .slot-action {
        margin-left: auto;
        border: 1px solid var(--game-accent);
        background: transparent;
        color: var(--game-accent-soft);
        border-radius: 8px;
        padding: 0.25rem 0.55rem;
        font-size: 0.75rem;
        font-weight: 700;
        cursor: pointer;
    }

    .slot-action:disabled {
        opacity: 0.55;
        cursor: not-allowed;
    }

    .slot-action:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 2px;
    }
</style>
