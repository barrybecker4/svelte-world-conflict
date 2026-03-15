<script lang="ts">
    import { onMount } from 'svelte';

    interface Props {
        /** e.g. "AGI achieved" or "The Singularity has been reached" */
        headline: string;
        /** Optional subline */
        subline?: string;
        /** How long to show in ms before hiding (caller can also hide by changing headline). */
        durationMs?: number;
        onDismiss?: () => void;
    }

    let { headline, subline = '', durationMs = 5000, onDismiss }: Props = $props();

    onMount(() => {
        const t = durationMs;
        const id = setTimeout(() => {
            onDismiss?.();
        }, t);
        return () => clearTimeout(id);
    });
</script>

<div class="milestone-banner" role="alert" aria-live="polite">
    <div class="headline">{headline}</div>
    {#if subline}
        <div class="subline">{subline}</div>
    {/if}
</div>

<style>
    .milestone-banner {
        position: fixed;
        left: 50%;
        top: 20%;
        transform: translateX(-50%);
        z-index: 10000;
        text-align: center;
        padding: 1.25rem 2rem;
        border-radius: 12px;
        background: linear-gradient(135deg, rgba(167, 139, 250, 0.25), rgba(96, 165, 250, 0.2));
        border: 1px solid rgba(167, 139, 250, 0.5);
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
        animation: fadeIn 0.4s ease-out;
    }

    .headline {
        font-size: 1.5rem;
        font-weight: 700;
        color: #e2e8f0;
        margin: 0;
    }

    .subline {
        font-size: 0.9rem;
        color: #94a3b8;
        margin: 0.5rem 0 0;
    }

    @keyframes fadeIn {
        from {
            opacity: 0;
            transform: translateX(-50%) scale(0.95);
        }
        to {
            opacity: 1;
            transform: translateX(-50%) scale(1);
        }
    }
</style>
