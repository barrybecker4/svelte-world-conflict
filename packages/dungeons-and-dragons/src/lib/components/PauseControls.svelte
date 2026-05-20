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

    const controlClass =
        'rounded border border-stone-600 px-3 py-1 text-xs text-stone-300 hover:bg-stone-800';

    function confirmQuit() {
        showQuitConfirm = false;
        onQuit?.();
    }
</script>

<div class="flex gap-2">
    {#if status === 'ACTIVE'}
        <button type="button" class={controlClass} onclick={() => onPause?.()}>
            Pause adventure
        </button>
    {:else if status === 'PAUSED'}
        <button
            type="button"
            class="rounded bg-amber-800 px-3 py-1 text-xs text-amber-50 hover:bg-amber-700"
            onclick={() => onResume?.()}
        >
            Resume
        </button>
        <span class="text-xs text-amber-400">Game paused</span>
    {/if}
    <button type="button" class={controlClass} title="How to play (tutorial)" onclick={() => onHelp?.()}>
        Help
    </button>
    <button type="button" class={controlClass} onclick={() => (showQuitConfirm = true)}>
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
