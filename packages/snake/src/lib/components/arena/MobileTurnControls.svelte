<script lang="ts">
    import { onDestroy } from 'svelte';
    import { turnRepeatIntervalMs } from '$lib/client/input/turnRepeat';

    interface Props {
        enabled?: boolean;
        turnAngleDegrees: number;
        onTurn: (direction: -1 | 1) => void;
        onFirstTouch?: () => void;
    }

    let { enabled = true, turnAngleDegrees, onTurn, onFirstTouch }: Props = $props();

    let touched = $state(false);
    let repeatInterval: ReturnType<typeof setInterval> | null = null;

    function unlockAudio() {
        if (!touched) {
            touched = true;
            onFirstTouch?.();
        }
    }

    function clearRepeat() {
        if (repeatInterval) {
            clearInterval(repeatInterval);
            repeatInterval = null;
        }
    }

    function handlePointerDown(e: PointerEvent, direction: -1 | 1) {
        if (!enabled) return;
        e.preventDefault();
        unlockAudio();
        clearRepeat();
        onTurn(direction);
        const intervalMs = turnRepeatIntervalMs(turnAngleDegrees);
        repeatInterval = setInterval(() => {
            if (!enabled) {
                clearRepeat();
                return;
            }
            onTurn(direction);
        }, intervalMs);
    }

    function handlePointerUp(e: PointerEvent) {
        e.preventDefault();
        clearRepeat();
    }

    $effect(() => {
        if (!enabled) {
            clearRepeat();
        }
    });

    onDestroy(clearRepeat);
</script>

<div class="mobile-controls" aria-label="Snake turn controls" data-testid="mobile-turn-controls">
    <button
        type="button"
        class="control-btn"
        data-testid="mobile-turn-left"
        disabled={!enabled}
        onpointerdown={e => handlePointerDown(e, -1)}
        onpointerup={handlePointerUp}
        onpointercancel={handlePointerUp}
        onpointerleave={handlePointerUp}
        aria-label="Turn left"
    >
        ◀
    </button>
    <button
        type="button"
        class="control-btn"
        data-testid="mobile-turn-right"
        disabled={!enabled}
        onpointerdown={e => handlePointerDown(e, 1)}
        onpointerup={handlePointerUp}
        onpointercancel={handlePointerUp}
        onpointerleave={handlePointerUp}
        aria-label="Turn right"
    >
        ▶
    </button>
</div>

<style>
    .mobile-controls {
        display: none;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        gap: 2.5rem;
        padding: 0.5rem 1rem;
        touch-action: manipulation;
        -webkit-user-select: none;
        user-select: none;
        -webkit-touch-callout: none;
    }

    @media (pointer: coarse) {
        .mobile-controls {
            display: flex;
        }
    }

    .control-btn {
        min-width: 5rem;
        min-height: 3.5rem;
        border: 1px solid rgba(74, 222, 128, 0.45);
        border-radius: 0.75rem;
        background: rgba(15, 15, 26, 0.95);
        color: #e5e7eb;
        font-size: 1.35rem;
        font-weight: 600;
        cursor: pointer;
        user-select: none;
        touch-action: manipulation;
    }

    .control-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }

    .control-btn:not(:disabled):active {
        background: rgba(74, 222, 128, 0.25);
        border-color: #4ade80;
    }
</style>
