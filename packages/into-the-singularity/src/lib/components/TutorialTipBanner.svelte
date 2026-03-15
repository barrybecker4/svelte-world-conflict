<script lang="ts">
    import type { TutorialTipData } from '$lib/client/feedback/TutorialTips';

    interface Props {
        tips: TutorialTipData[];
        onDismiss: (tipId: string) => void;
    }

    let { tips, onDismiss }: Props = $props();

    const tip = $derived(tips[0] ?? null);
</script>

{#if tip}
    <div class="tutorial-banner" role="status">
        <span class="tutorial-text">{tip.text}</span>
        <button
            type="button"
            class="tutorial-dismiss"
            aria-label="Dismiss tip"
            onclick={() => onDismiss(tip.id)}
        >
            ×
        </button>
    </div>
{/if}

<style>
    .tutorial-banner {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.5rem 1rem;
        background: rgba(167, 139, 250, 0.15);
        border: 1px solid rgba(167, 139, 250, 0.4);
        border-radius: 8px;
        margin-bottom: 0.75rem;
        max-width: 100%;
    }

    .tutorial-text {
        font-size: 0.9rem;
        color: #e2e8f0;
        flex: 1;
    }

    .tutorial-dismiss {
        flex-shrink: 0;
        width: 1.5rem;
        height: 1.5rem;
        padding: 0;
        border: none;
        background: transparent;
        color: #94a3b8;
        font-size: 1.25rem;
        line-height: 1;
        cursor: pointer;
        border-radius: 4px;
    }

    .tutorial-dismiss:hover {
        color: #e2e8f0;
        background: rgba(148, 163, 184, 0.2);
    }
</style>
