<script lang="ts">
    interface Props {
        size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
        color?: 'primary' | 'blue' | 'white';
        text?: string;
        className?: string;
    }

    let { size = 'md', color = 'primary', text = '', className = '' }: Props = $props();

    let spinnerClasses = $derived(
        ['loading-spinner', `spinner-${size}`, `spinner-${color}`, className].filter(Boolean).join(' ')
    );
</script>

<div class="loading-container">
    <div class={spinnerClasses}></div>
    {#if text}
        <p class="loading-text">{text}</p>
    {/if}
</div>

<style>
    .loading-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1rem;
    }

    .loading-spinner {
        border-radius: 50%;
        animation: spin 1s linear infinite;
        border-style: solid;
        border-color: transparent;
    }

    /* Sizes */
    .spinner-xs {
        width: 16px;
        height: 16px;
        border-width: 2px;
    }

    .spinner-sm {
        width: 24px;
        height: 24px;
        border-width: 2px;
    }

    .spinner-md {
        width: 32px;
        height: 32px;
        border-width: 3px;
    }

    .spinner-lg {
        width: 40px;
        height: 40px;
        border-width: 3px;
    }

    .spinner-xl {
        width: 48px;
        height: 48px;
        border-width: 4px;
    }

    /* Colors */
    .spinner-primary {
        border-top-color: var(--game-accent);
        border-right-color: var(--game-accent);
        border-bottom-color: var(--border-medium);
        border-left-color: var(--border-medium);
    }

    .spinner-blue {
        border-top-color: var(--game-accent-soft);
        border-right-color: var(--game-accent-soft);
        border-bottom-color: var(--border-light);
        border-left-color: var(--border-light);
    }

    .spinner-white {
        border-top-color: white;
        border-right-color: white;
        border-bottom-color: rgba(255, 255, 255, 0.3);
        border-left-color: rgba(255, 255, 255, 0.3);
    }

    .loading-text {
        margin: 0;
        color: var(--color-gray-200);
        font-size: 0.9rem;
        text-align: center;
    }

    @keyframes spin {
        0% {
            transform: rotate(0deg);
        }
        100% {
            transform: rotate(360deg);
        }
    }
</style>
