<script lang="ts">
    import type { PlayerSlot, AiCompanyPreset, AiDifficulty, AiStance } from '$lib/game/types';
    import {
        AI_COMPANY_PRESET_LABELS,
        AI_STANCE_LABELS,
        DEFAULT_AI_STANCE,
        MAX_CONFIGURATION_PLAYER_SLOTS,
        normalizeAiStance
    } from '$lib/game/constants';
    import {
        getAiTypeSelectionValue,
        parseAiTypeSelectionValue,
        shouldHideStanceForSlot
    } from './aiTypeSelection';
    import { MetricTooltip } from 'shared-ui';

    interface Props {
        playerSlots: PlayerSlot[];
        onAddOpenSlot: () => void;
        onAddAIPlayer: () => void;
        onAddPresetAiCompetition: () => void;
        onUpdateDifficulty: (slotIndex: number, difficulty: AiDifficulty) => void;
        onUpdatePreset: (slotIndex: number, preset?: AiCompanyPreset) => void;
        onUpdateStance: (slotIndex: number, stance: AiStance) => void;
        onRemoveSlot: (slotIndex: number) => void;
    }

    let {
        playerSlots,
        onAddOpenSlot,
        onAddAIPlayer,
        onAddPresetAiCompetition,
        onUpdateDifficulty,
        onUpdatePreset,
        onUpdateStance,
        onRemoveSlot
    }: Props = $props();

    const canAddMorePlayers = $derived(playerSlots.length < MAX_CONFIGURATION_PLAYER_SLOTS);

    function handleAiTypeChange(slot: PlayerSlot, rawValue: string): void {
        if (slot.type !== 'AI') return;
        const parsed = parseAiTypeSelectionValue(rawValue);
        if (parsed.aiCompanyPreset) {
            onUpdatePreset(slot.slotIndex, parsed.aiCompanyPreset);
            return;
        }
        onUpdateDifficulty(slot.slotIndex, parsed.difficulty);
        onUpdatePreset(slot.slotIndex, undefined);
    }
</script>

<section class="players-section">
    <h2>Players ({playerSlots.length})</h2>

    <div class="add-player-buttons">
        <span class="add-btn-wrap">
            <MetricTooltip text="Add an open slot that other human players can join">
                <button
                    class="add-btn add-open"
                    onclick={onAddOpenSlot}
                    disabled={!canAddMorePlayers}
                >
                    <span class="add-icon">+</span>
                    <span class="add-label">Add Open Slot</span>
                </button>
            </MetricTooltip>
        </span>
        <span class="add-btn-wrap">
            <MetricTooltip text="Add a computer-controlled player">
                <button
                    class="add-btn add-ai"
                    onclick={onAddAIPlayer}
                    disabled={!canAddMorePlayers}
                >
                    <span class="add-icon">+</span>
                    <span class="add-label">Add AI Player</span>
                </button>
            </MetricTooltip>
        </span>
        <span class="add-btn-wrap">
            <MetricTooltip
                text="Add Standard (Medium/Hard) diversified AIs plus Meta, Google, Amazon, Strategy, Nvidia, and Tesla"
            >
                <button
                    class="add-btn add-preset-pack"
                    onclick={onAddPresetAiCompetition}
                    disabled={!canAddMorePlayers}
                >
                    <span class="add-icon">+</span>
                    <span class="add-label">Preset AI competition</span>
                </button>
            </MetricTooltip>
        </span>
    </div>

    <div class="player-grid">
        {#each playerSlots as slot (slot.slotIndex)}
            <div
                class="player-slot"
                class:filled={slot.type === 'Set' || slot.type === 'AI'}
                class:open={slot.type === 'Open'}
                class:current={slot.slotIndex === 0}
            >
                <div class="slot-info">
                    <span class="slot-name">
                        <span class="slot-icon">
                            {#if slot.type === 'Set'}
                                👤
                            {/if}
                            {#if slot.type === 'AI'}
                                🤖
                            {/if}
                            {#if slot.type === 'Open'}
                                🔓
                            {/if}
                        </span>
                        {#if slot.type === 'Set'}
                            {slot.name || `Player ${slot.slotIndex + 1}`}
                        {/if}
                        {#if slot.type === 'AI'}
                            {slot.name || `AI ${slot.slotIndex + 1}`}
                        {/if}
                        {#if slot.type === 'Open'}
                            <span class="open-text">&lt;Open&gt;</span>
                        {/if}
                    </span>

                    {#if slot.type === 'AI'}
                        <select
                            class="ai-config-select"
                            aria-label="AI type"
                            value={getAiTypeSelectionValue(slot)}
                            onchange={(e) => handleAiTypeChange(slot, e.currentTarget.value)}
                            onclick={(e) => e.stopPropagation()}
                        >
                            <option value="standard:easy">Standard (Easy)</option>
                            <option value="standard:medium">Standard (Medium)</option>
                            <option value="standard:hard">Standard (Hard)</option>
                            {#each Object.entries(AI_COMPANY_PRESET_LABELS) as [preset, label] (preset)}
                                <option value={`preset:${preset}`}>{label}</option>
                            {/each}
                        </select>
                        {#if shouldHideStanceForSlot(slot)}
                            <p class="preset-note">Using preset strategy; stance is predefined.</p>
                        {:else}
                            <select
                                class="ai-config-select"
                                aria-label="AI stance"
                                value={normalizeAiStance(slot.stance ?? DEFAULT_AI_STANCE)}
                                onchange={(e) => onUpdateStance(slot.slotIndex, e.currentTarget.value as AiStance)}
                                onclick={(e) => e.stopPropagation()}
                            >
                                {#each Object.entries(AI_STANCE_LABELS) as [value, label] (value)}
                                    <option {value}>{label}</option>
                                {/each}
                            </select>
                        {/if}
                    {/if}
                </div>

                {#if slot.slotIndex === 0}
                    <span class="you-badge">YOU</span>
                {/if}

                {#if slot.slotIndex !== 0}
                    <span class="remove-wrap">
                        <MetricTooltip text="Remove this player from the game">
                            <button
                                class="remove-btn"
                                onclick={() => onRemoveSlot(slot.slotIndex)}
                                aria-label="Remove player"
                            >
                                ×
                            </button>
                        </MetricTooltip>
                    </span>
                {/if}
            </div>
        {/each}
    </div>

    {#if !canAddMorePlayers}
        <p class="hint">Maximum {MAX_CONFIGURATION_PLAYER_SLOTS} players reached</p>
    {/if}
</section>

<style>
    section {
        margin-bottom: 0;
    }

    h2 {
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .add-player-buttons {
        display: flex;
        flex-wrap: nowrap;
        gap: 0.35rem;
        margin-bottom: 0.5rem;
    }

    .add-btn-wrap {
        flex: 1 1 0;
        min-width: 0;
        display: flex;
    }

    .add-btn-wrap :global(.metric-tooltip-container) {
        flex: 1;
        min-width: 0;
    }

    .add-btn-wrap :global(.metric-tooltip-trigger) {
        width: 100%;
        display: flex;
    }

    .add-btn-wrap :global(.add-btn) {
        flex: 1;
    }

    .add-btn {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.3rem;
        padding: 0.4rem 0.4rem;
        background: rgba(255, 255, 255, 0.03);
        border: 2px dashed #4b5563;
        border-radius: 6px;
        color: #9ca3af;
        font-size: 0.78rem;
        line-height: 1.15;
        white-space: normal;
        text-align: center;
        cursor: pointer;
        transition: all 0.2s;
    }

    .add-label {
        min-width: 0;
        text-align: center;
    }

    .add-btn:hover:not(:disabled) {
        background: rgba(255, 255, 255, 0.08);
        color: #e5e7eb;
    }

    .add-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }

    .add-btn.add-open:hover:not(:disabled) {
        border-color: #3b82f6;
        color: #60a5fa;
    }

    .add-btn.add-ai:hover:not(:disabled) {
        border-color: #a855f7;
        color: #c084fc;
    }

    .add-btn.add-preset-pack:hover:not(:disabled) {
        border-color: #f59e0b;
        color: #fbbf24;
    }

    .add-icon {
        flex-shrink: 0;
        font-size: 1.1rem;
        font-weight: bold;
        line-height: 1;
    }

    .player-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
        gap: 0.5rem;
        margin-bottom: 0.5rem;
    }

    .player-slot {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        padding: 0.5rem;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid #374151;
        border-radius: 8px;
        transition: all 0.2s;
    }

    .player-slot.filled {
        border-color: #4c1d95;
    }

    .player-slot.current {
        border-color: #a855f7;
        background: rgba(168, 85, 247, 0.1);
    }

    .player-slot.open {
        border-style: dashed;
    }

    .slot-info {
        flex: 1;
        min-width: 0;
    }

    .slot-name {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .slot-icon {
        font-size: 1rem;
        flex-shrink: 0;
    }

    .open-text {
        color: #9ca3af;
    }

    .ai-config-select {
        margin-top: 0.35rem;
        padding: 0.25rem 0.5rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 4px;
        color: #e5e7eb;
        font-size: 0.75rem;
        cursor: pointer;
        width: 100%;
    }

    .ai-config-select:first-of-type {
        margin-top: 0.5rem;
    }

    .ai-config-select:hover {
        border-color: #6b7280;
    }

    .ai-config-select:focus {
        outline: none;
        border-color: #a855f7;
    }

    .preset-note {
        margin: 0.35rem 0 0;
        font-size: 0.7rem;
        color: #9ca3af;
        line-height: 1.25;
    }

    .you-badge {
        position: absolute;
        top: -8px;
        right: 8px;
        background: #a855f7;
        color: white;
        padding: 0.125rem 0.5rem;
        border-radius: 4px;
        font-size: 0.7rem;
        font-weight: bold;
    }

    .remove-wrap {
        position: absolute;
        top: -6px;
        right: -6px;
        display: flex;
        align-items: center;
        gap: 2px;
        opacity: 0;
    }

    .player-slot:hover .remove-wrap {
        opacity: 1;
    }

    .remove-btn {
        width: 20px;
        height: 20px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #374151;
        border: 1px solid #4b5563;
        border-radius: 50%;
        color: #9ca3af;
        font-size: 1rem;
        line-height: 1;
        cursor: pointer;
        transition: all 0.2s;
        padding: 0;
        flex-shrink: 0;
    }

    .remove-btn:hover {
        background: #ef4444;
        border-color: #ef4444;
        color: white;
    }

    .hint {
        font-size: 0.85rem;
        color: #9ca3af;
        text-align: center;
        margin: 0;
    }

    @media (max-width: 640px) {
        .player-grid {
            grid-template-columns: 1fr;
        }
    }
</style>
