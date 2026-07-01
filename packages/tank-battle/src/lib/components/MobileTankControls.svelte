<script lang="ts">
    import type { SteerDirection, ThrustDirection } from '$lib/game/actions/types';

    interface Props {
        enabled?: boolean;
        onSteer: (direction: SteerDirection) => void;
        onThrust: (direction: ThrustDirection) => void;
        onFire: () => void;
        onFirstTouch?: () => void;
    }

    let { enabled = true, onSteer, onThrust, onFire, onFirstTouch }: Props = $props();

    let touched = $state(false);
    let fireInterval: ReturnType<typeof setInterval> | null = null;

    function unlockAudio() {
        if (!touched) {
            touched = true;
            onFirstTouch?.();
        }
    }

    function handlePointerDown(
        e: PointerEvent,
        action: () => void,
        repeat = false
    ) {
        if (!enabled) return;
        e.preventDefault();
        unlockAudio();
        action();
        if (repeat) {
            fireInterval = setInterval(action, 25);
        }
    }

    function handlePointerUp(e: PointerEvent) {
        e.preventDefault();
        if (fireInterval) {
            clearInterval(fireInterval);
            fireInterval = null;
        }
    }
</script>

<div class="mobile-controls" aria-label="Tank controls">
    <div class="dpad">
        <button
            type="button"
            class="control-btn"
            data-testid="mobile-thrust-forward"
            disabled={!enabled}
            onpointerdown={e => handlePointerDown(e, () => onThrust('forwards'))}
            onpointerup={e => {
                handlePointerUp(e);
                onThrust('parked');
            }}
            onpointercancel={e => {
                handlePointerUp(e);
                onThrust('parked');
            }}
            onpointerleave={e => {
                handlePointerUp(e);
                onThrust('parked');
            }}
            aria-label="Move forward"
        >
            ▲
        </button>
        <div class="dpad-row">
            <button
                type="button"
                class="control-btn"
                data-testid="mobile-steer-left"
                disabled={!enabled}
                onpointerdown={e => handlePointerDown(e, () => onSteer('left'))}
                onpointerup={e => {
                    handlePointerUp(e);
                    onSteer('straight');
                }}
                onpointercancel={e => {
                    handlePointerUp(e);
                    onSteer('straight');
                }}
                onpointerleave={e => {
                    handlePointerUp(e);
                    onSteer('straight');
                }}
                aria-label="Steer left"
            >
                ◀
            </button>
            <button
                type="button"
                class="control-btn"
                data-testid="mobile-steer-right"
                disabled={!enabled}
                onpointerdown={e => handlePointerDown(e, () => onSteer('right'))}
                onpointerup={e => {
                    handlePointerUp(e);
                    onSteer('straight');
                }}
                onpointercancel={e => {
                    handlePointerUp(e);
                    onSteer('straight');
                }}
                onpointerleave={e => {
                    handlePointerUp(e);
                    onSteer('straight');
                }}
                aria-label="Steer right"
            >
                ▶
            </button>
        </div>
        <button
            type="button"
            class="control-btn"
            data-testid="mobile-thrust-reverse"
            disabled={!enabled}
            onpointerdown={e => handlePointerDown(e, () => onThrust('backwards'))}
            onpointerup={e => {
                handlePointerUp(e);
                onThrust('parked');
            }}
            onpointercancel={e => {
                handlePointerUp(e);
                onThrust('parked');
            }}
            onpointerleave={e => {
                handlePointerUp(e);
                onThrust('parked');
            }}
            aria-label="Move reverse"
        >
            ▼
        </button>
    </div>
    <button
        type="button"
        class="control-btn fire-btn"
        data-testid="mobile-fire"
        disabled={!enabled}
        onpointerdown={e => handlePointerDown(e, onFire, true)}
        onpointerup={handlePointerUp}
        onpointercancel={handlePointerUp}
        onpointerleave={handlePointerUp}
        aria-label="Fire"
    >
        FIRE
    </button>
</div>

<style>
    .mobile-controls {
        display: none;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        gap: 1.5rem;
        padding: 0.5rem 1rem;
        touch-action: manipulation;
    }

    @media (max-width: 1024px) {
        .mobile-controls {
            display: flex;
        }
    }

    .dpad {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.25rem;
    }

    .dpad-row {
        display: flex;
        gap: 2.5rem;
    }

    .control-btn {
        min-width: 2.75rem;
        min-height: 2.75rem;
        border: 1px solid #4b5563;
        border-radius: 0.5rem;
        background: rgba(15, 15, 26, 0.95);
        color: #e5e7eb;
        font-size: 1rem;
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
        background: rgba(96, 165, 250, 0.25);
        border-color: #60a5fa;
    }

    .fire-btn {
        min-width: 5rem;
        min-height: 2.75rem;
        background: rgba(239, 68, 68, 0.25);
        border-color: #ef4444;
        letter-spacing: 0.05em;
    }

    .fire-btn:not(:disabled):active {
        background: rgba(239, 68, 68, 0.45);
    }
</style>
