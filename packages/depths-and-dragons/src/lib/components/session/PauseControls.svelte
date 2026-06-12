<script lang="ts">
    import { ConfirmationModal } from 'shared-ui';

    interface Props {
        status: string;
        onPause?: () => void;
        onResume?: () => void;
        onHelp?: () => void;
        onQuit?: () => void;
    }

    let { status, onPause, onResume, onHelp, onQuit }: Props = $props();

    let showQuitConfirm = $state(false);

    function confirmQuit() {
        showQuitConfirm = false;
        onQuit?.();
    }
</script>

<div class="controls">
    {#if status === 'ACTIVE'}
        <button type="button" class="ctrl-btn" onclick={() => onPause?.()}>
            Pause
        </button>
    {:else if status === 'PAUSED'}
        <button type="button" class="ctrl-btn ctrl-resume" onclick={() => onResume?.()}>
            Resume
        </button>
        <span class="paused-label">Paused</span>
    {/if}
    <button type="button" class="ctrl-btn" title="How to play (tutorial)" onclick={() => onHelp?.()}>
        Help
    </button>
    <button type="button" class="ctrl-btn ctrl-quit" onclick={() => (showQuitConfirm = true)}>
        Quit
    </button>
</div>

<ConfirmationModal
    isOpen={showQuitConfirm}
    title="Leave adventure?"
    message="You will return to the home page. The adventure continues for other players."
    confirmText="Quit"
    cancelText="Cancel"
    variant="danger"
    onconfirm={confirmQuit}
    oncancel={() => (showQuitConfirm = false)}
/>

<style>
    .controls {
        display: flex;
        align-items: center;
        gap: 0.35rem;
    }

    .ctrl-btn {
        background: rgba(30, 41, 59, 0.5);
        border: 1px solid rgba(71, 85, 105, 0.5);
        color: #94a3b8;
        border-radius: 4px;
        padding: 3px 9px;
        font-size: 0.65rem;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
    }

    .ctrl-btn:hover {
        border-color: rgba(148, 163, 184, 0.6);
        color: #e2e8f0;
        background: rgba(30, 41, 59, 0.9);
    }

    .ctrl-resume {
        background: rgba(180, 83, 9, 0.2);
        border-color: rgba(180, 83, 9, 0.5);
        color: #fcd34d;
    }

    .ctrl-resume:hover {
        background: rgba(180, 83, 9, 0.35);
        color: #fde68a;
    }

    .ctrl-quit {
        background: rgba(220, 38, 38, 0.07);
        border-color: rgba(220, 38, 38, 0.25);
        color: #7f1d1d;
    }

    .ctrl-quit:hover {
        background: rgba(220, 38, 38, 0.12);
        color: #ef4444;
    }

    .paused-label {
        font-size: 0.65rem;
        color: #fbbf24;
        white-space: nowrap;
    }
</style>
