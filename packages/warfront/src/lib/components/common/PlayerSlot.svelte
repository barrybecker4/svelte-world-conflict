<script lang="ts">
    import type { PlayerSlot as PlayerSlotType, AiDifficulty, MatchMode } from '#lib/game/entities/gameTypes.js';
    import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';
    import { teamLabel } from '#lib/game/teams/teams.js';

    interface Props {
        slot: PlayerSlotType;
        matchMode?: MatchMode;
        /** Number of teams offered in the team picker. */
        teamCount?: number;
        isCurrent?: boolean;
        showRemoveButton?: boolean;
        onRemove?: (() => void) | null;
        onDifficultyChange?: ((difficulty: AiDifficulty) => void) | null;
        onTeamChange?: ((teamId: number) => void) | null;
    }

    let {
        slot,
        matchMode = 'ffa',
        teamCount = 2,
        isCurrent = false,
        showRemoveButton = false,
        onRemove = null,
        onDifficultyChange = null,
        onTeamChange = null
    }: Props = $props();

    const slotColor = $derived(getPlayerColor(slot.slotIndex));
    const displayName = $derived(
        slot.name || (slot.type === 'AI' ? `AI ${slot.slotIndex + 1}` : `Player ${slot.slotIndex + 1}`)
    );
    const showTeams = $derived(matchMode === 'teams');
    const teamOptions = $derived.by(() => {
        const ids = Array.from({ length: teamCount }, (_, i) => i);
        const current = slot.teamId ?? 0;
        return ids.includes(current) ? ids : [...ids, current];
    });
</script>

<div
    class="player-slot"
    class:filled={slot.type === 'Set' || slot.type === 'AI'}
    class:open={slot.type === 'Open'}
    class:current={isCurrent}
>
    <div class="slot-color" style="background-color: {slotColor}"></div>

    <div class="slot-info">
        <span class="slot-name">
            <span class="slot-icon">
                {#if slot.type === 'Set'}
                    👤
                {:else if slot.type === 'AI'}
                    🤖
                {:else}
                    🔓
                {/if}
            </span>
            {#if slot.type === 'Set' || slot.type === 'AI'}
                <span class="player-name" title={displayName} data-testid="slot-player-name">{displayName}</span>
            {:else if slot.type === 'Open'}
                <span class="open-text">&lt;Open&gt;</span>
            {/if}
        </span>

        {#if showTeams && onTeamChange}
            <select
                class="team-select"
                value={slot.teamId ?? 0}
                onchange={e => onTeamChange?.(Number(e.currentTarget.value))}
                onclick={e => e.stopPropagation()}
                data-testid="slot-team-select"
                aria-label="Team"
            >
                {#each teamOptions as id (id)}
                    <option value={id}>{teamLabel(id)}</option>
                {/each}
            </select>
        {/if}

        {#if slot.type === 'AI' && onDifficultyChange}
            <select
                class="difficulty-select"
                value={slot.difficulty || 'weak'}
                onchange={e => onDifficultyChange?.(e.currentTarget.value as AiDifficulty)}
                onclick={e => e.stopPropagation()}
            >
                <option value="weak">Weak</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
            </select>
        {/if}
    </div>

    {#if isCurrent}
        <span class="you-badge">YOU</span>
    {/if}

    {#if showRemoveButton && onRemove && slot.slotIndex !== 0}
        <button class="remove-btn" onclick={onRemove} title="Remove player">×</button>
    {/if}
</div>

<style>
    .player-slot {
        position: relative;
        display: flex;
        align-items: center;
        gap: 0.6em;
        padding: 0.5em 0.6em;
        background: var(--bg-panel-light, rgba(30, 41, 59, 0.6));
        border: 1px solid var(--border-light);
        border-radius: 0.5em;
        transition: all 0.2s;
    }

    .player-slot.filled {
        border-color: var(--border-medium);
    }

    .player-slot.current {
        border-color: var(--game-accent);
        background: rgba(34, 211, 238, 0.08);
    }

    .player-slot.open {
        border-style: dashed;
    }

    .slot-color {
        width: 1.75em;
        height: 1.75em;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .slot-info {
        flex: 1;
        min-width: 0;
    }

    .slot-name {
        display: flex;
        align-items: center;
        gap: 0.5em;
        min-width: 0;
        font-weight: 500;
    }

    .player-name {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        color: var(--text-primary);
    }

    .slot-icon {
        font-size: 0.95em;
        flex-shrink: 0;
    }

    .open-text {
        color: var(--text-tertiary);
    }

    .difficulty-select {
        margin-top: 0.35em;
        padding: 0.25em 0.4em;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid var(--border-light);
        border-radius: 0.25em;
        color: var(--text-primary);
        font-size: 0.75em;
        cursor: pointer;
        width: 100%;
    }

    .team-select {
        margin-top: 0.35em;
        padding: 0.25em 0.4em;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid var(--border-light);
        border-radius: 0.25em;
        color: var(--text-primary);
        font-size: 0.75em;
        cursor: pointer;
        width: 100%;
    }

    .difficulty-select:hover,
    .team-select:hover {
        border-color: var(--border-medium);
    }

    .difficulty-select:focus,
    .team-select:focus {
        outline: none;
        border-color: var(--game-accent);
    }

    .you-badge {
        position: absolute;
        top: -0.375em;
        right: 0.375em;
        background: var(--game-accent);
        color: var(--bg-page);
        padding: 0.125em 0.4em;
        border-radius: 0.25em;
        font-size: 0.65em;
        font-weight: bold;
    }

    .remove-btn {
        position: absolute;
        top: -0.3em;
        right: -0.3em;
        width: 1.25em;
        height: 1.25em;
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--border-medium);
        border: 1px solid var(--border-light);
        border-radius: 50%;
        color: var(--text-tertiary);
        font-size: 1em;
        line-height: 1;
        cursor: pointer;
        transition: all 0.2s;
        opacity: 0;
    }

    .player-slot:hover .remove-btn {
        opacity: 1;
    }

    .remove-btn:hover {
        background: var(--color-error);
        border-color: var(--color-error);
        color: white;
    }
</style>
