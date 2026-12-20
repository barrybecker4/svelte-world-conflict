<script lang="ts">
    import type { PaintMode } from '#lib/game/constants/gameConstants.js';

    interface Props {
        paintMode: PaintMode;
        disabled?: boolean;
        compact?: boolean;
        testIdPrefix?: string;
        onSetPaintMode?: (mode: PaintMode) => void;
    }

    let { paintMode, disabled = false, compact = false, testIdPrefix = '', onSetPaintMode }: Props = $props();
</script>

<div
    class="mode-toggle"
    class:compact
    role="group"
    aria-label="Paint mode"
    data-testid="{testIdPrefix}paint-mode-toggle"
>
    <button
        type="button"
        class="mode-btn"
        class:active={paintMode === 'build'}
        {disabled}
        aria-pressed={paintMode === 'build'}
        data-testid="{testIdPrefix}paint-mode-build"
        onclick={() => onSetPaintMode?.('build')}
    >
        <svg class="mode-icon" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="2" y="2" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.5" />
            <path d="M8 5v6M5 8h6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        Build
    </button>
    <button
        type="button"
        class="mode-btn"
        class:active={paintMode === 'destroy'}
        {disabled}
        aria-pressed={paintMode === 'destroy'}
        data-testid="{testIdPrefix}paint-mode-destroy"
        onclick={() => onSetPaintMode?.('destroy')}
    >
        <svg class="mode-icon" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="2" y="2" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.5" />
            <path d="M5 8h6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        Destroy
    </button>
</div>

<style>
    .mode-toggle {
        display: flex;
        gap: 0.35rem;
    }
    .mode-btn {
        flex: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.3rem;
        min-height: 2.75rem;
        padding: 0.35rem 0.5rem;
        font-size: 0.75rem;
        border-radius: 4px;
        border: 1px solid #374151;
        background: rgba(255, 255, 255, 0.05);
        color: var(--text-secondary);
        cursor: pointer;
        touch-action: manipulation;
    }
    .mode-btn.active {
        border-color: var(--game-accent);
        background: color-mix(in srgb, var(--game-accent) 20%, transparent);
        color: var(--game-accent-soft);
    }
    .mode-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
    .mode-btn:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 2px;
    }
    .mode-icon {
        width: 0.9rem;
        height: 0.9rem;
        flex-shrink: 0;
    }
    .compact .mode-btn {
        min-width: 2.75rem;
        font-weight: 600;
    }
</style>
