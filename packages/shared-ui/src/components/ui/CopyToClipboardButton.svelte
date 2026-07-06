<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { HTMLButtonAttributes } from 'svelte/elements';
    import IconButton from './IconButton.svelte';

    type CopyState = 'idle' | 'copied';

    interface Props extends Omit<HTMLButtonAttributes, 'onclick' | 'title'> {
        text: string;
        ariaLabel?: string;
        title?: string;
        copiedTitle?: string;
        copiedDurationMs?: number;
        size?: 'sm' | 'md' | 'lg';
        variant?: 'default' | 'primary' | 'danger';
        showCopiedText?: boolean;
        copiedText?: string;
        disabled?: boolean;
    }

    let {
        text,
        ariaLabel = 'Copy',
        title = 'Copy',
        copiedTitle = 'Copied!',
        copiedDurationMs = 1200,
        size = 'sm',
        variant = 'default',
        showCopiedText = false,
        copiedText = 'Copied',
        disabled = false,
        ...rest
    }: Props = $props();

    let copyState: CopyState = $state('idle');
    let copyTimeout: ReturnType<typeof setTimeout> | null = $state(null);

    onDestroy(() => {
        if (copyTimeout) {
            clearTimeout(copyTimeout);
            copyTimeout = null;
        }
    });

    async function copyToClipboard() {
        if (disabled) return;
        const value = String(text ?? '').trim();
        if (!value) return;

        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(value);
            } else {
                const textarea = document.createElement('textarea');
                textarea.value = value;
                textarea.style.position = 'fixed';
                textarea.style.top = '-1000px';
                textarea.style.left = '-1000px';
                document.body.appendChild(textarea);
                textarea.focus();
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
            }

            copyState = 'copied';
            if (copyTimeout) clearTimeout(copyTimeout);
            copyTimeout = setTimeout(() => {
                copyState = 'idle';
            }, copiedDurationMs);
        } catch (err) {
            console.warn('[CopyToClipboardButton] Failed to copy text:', err);
        }
    }
</script>

<span class="copy-wrap">
    <IconButton
        {size}
        {variant}
        title={copyState === 'copied' ? copiedTitle : title}
        aria-label={ariaLabel}
        disabled={disabled || copyState === 'copied'}
        onclick={copyToClipboard}
        {...rest}
    >
        <svg
            class="copy-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
        </svg>
    </IconButton>

    {#if showCopiedText && copyState === 'copied'}
        <span class="copied-text">{copiedText}</span>
    {/if}
</span>

<style>
    .copy-wrap {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
    }

    .copy-icon {
        width: 16px;
        height: 16px;
    }

    .copied-text {
        font-size: 0.75rem;
        color: var(--game-accent-soft);
        font-family: inherit;
    }
</style>
