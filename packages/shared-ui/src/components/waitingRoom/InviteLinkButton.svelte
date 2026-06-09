<script lang="ts">
    import { onDestroy } from 'svelte';
    import Button from '../ui/Button.svelte';
    import { buildGameInviteUrl } from '../../utils/inviteLink';

    interface Props {
        gameId: string;
        /** Full invite URL; defaults to {origin}/game/{gameId} */
        url?: string;
        /** Title passed to the native share sheet on mobile */
        shareTitle?: string;
        label?: string;
        copiedLabel?: string;
        size?: 'sm' | 'md' | 'lg';
        variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost';
    }

    let {
        gameId,
        url,
        shareTitle = 'Join my game',
        label = 'Copy invite link',
        copiedLabel = 'Link copied!',
        size = 'sm',
        variant = 'secondary'
    }: Props = $props();

    let copied = $state(false);
    let copyTimeout: ReturnType<typeof setTimeout> | null = null;

    onDestroy(() => {
        if (copyTimeout) clearTimeout(copyTimeout);
    });

    function inviteUrl(): string {
        return url ?? buildGameInviteUrl(gameId);
    }

    function canNativeShare(link: string): boolean {
        if (typeof navigator === 'undefined' || !navigator.share) return false;
        if (navigator.canShare && !navigator.canShare({ url: link })) return false;
        // Only prefer the native share sheet on touch-first devices
        return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    }

    async function copyLink(link: string) {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(link);
        } else {
            const textarea = document.createElement('textarea');
            textarea.value = link;
            textarea.style.position = 'fixed';
            textarea.style.top = '-1000px';
            document.body.appendChild(textarea);
            textarea.focus();
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
        }
        copied = true;
        if (copyTimeout) clearTimeout(copyTimeout);
        copyTimeout = setTimeout(() => (copied = false), 1500);
    }

    async function handleClick() {
        const link = inviteUrl();
        try {
            if (canNativeShare(link)) {
                await navigator.share({ title: shareTitle, url: link });
            } else {
                await copyLink(link);
            }
        } catch (err) {
            // AbortError = user dismissed the share sheet; anything else, fall back to copy
            if ((err as DOMException)?.name !== 'AbortError') {
                try {
                    await copyLink(link);
                } catch {
                    console.warn('[InviteLinkButton] Failed to share or copy invite link:', err);
                }
            }
        }
    }
</script>

<Button {size} {variant} onclick={handleClick} title={inviteUrl()}>
    <span class="invite-content" class:copied>
        <svg
            class="link-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
        </svg>
        {copied ? copiedLabel : label}
    </span>
</Button>

<style>
    .invite-content {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
    }

    .invite-content.copied {
        color: #34d399;
    }

    .link-icon {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
    }
</style>
