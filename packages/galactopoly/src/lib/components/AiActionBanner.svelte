<script lang="ts">
    import type { AiAction } from '$lib/server/ai/AiDecisionMaker';
    import { formatCredits } from '$lib/formatUtils';

    let { action, onDismiss }: {
        action: AiAction;
        onDismiss: () => void;
    } = $props();

    let isVisible = $state(true);
    let dismissTimer: ReturnType<typeof setTimeout> | null = null;

    // Reset visibility and timer when action changes
    // Explicitly reference action to ensure the effect tracks it
    $effect(() => {
        // Access action to make it a dependency
        const currentAction = action;
        isVisible = true;

        if (dismissTimer) {
            clearTimeout(dismissTimer);
            dismissTimer = null;
        }

        dismissTimer = setTimeout(() => {
            isVisible = false;
            setTimeout(() => onDismiss(), 300); // Wait for fade out
        }, 5000);

        // Cleanup function
        return () => {
            if (dismissTimer) {
                clearTimeout(dismissTimer);
                dismissTimer = null;
            }
        };
    });

    function getActionIcon(type: string): string {
        switch (type) {
            case 'buy-property':
                return '🏠';
            case 'pay-rent':
                return '💰';
            case 'pay-tax':
                return '💸';
            case 'draw-card':
                return '🎴';
            case 'decline-property':
                return '❌';
            default:
                return '🤖';
        }
    }

    function getActionColor(type: string): string {
        switch (type) {
            case 'buy-property':
                return '#10b981'; // Green
            case 'pay-rent':
                return '#f59e0b'; // Amber
            case 'pay-tax':
                return '#ef4444'; // Red
            case 'draw-card':
                return '#8b5cf6'; // Purple
            case 'decline-property':
                return '#6b7280'; // Gray
            default:
                return '#3b82f6'; // Blue
        }
    }

    function getDefaultMessage(action: AiAction): string {
        switch (action.type) {
            case 'buy-property':
                return `AI buys ${action.propertyName || 'property'}`;
            case 'pay-rent':
                return `AI pays ${formatCredits(action.rent || 0)} credits in rent`;
            case 'pay-tax':
                const taxName = action.taxType === 'wealth-tax' ? 'Wealth Tax' : 'Luxury Tax';
                return `AI pays ${formatCredits(action.taxAmount || 0)} credits in ${taxName}`;
            case 'draw-card':
                return `AI draws a card`;
            default:
                return 'AI takes action';
        }
    }

    function handleDismiss() {
        if (dismissTimer) {
            clearTimeout(dismissTimer);
            dismissTimer = null;
        }
        isVisible = false;
        setTimeout(() => onDismiss(), 300);
    }

    const icon = $derived(getActionIcon(action.type));
    const color = $derived(getActionColor(action.type));
</script>

{#if isVisible}
    <div class="banner" class:fade-out={!isVisible} style="--banner-color: {color}">
        <div class="banner-content">
            <div class="banner-icon">{icon}</div>
            <div class="banner-message">
                {action.message || getDefaultMessage(action)}
            </div>
        </div>
        <button class="banner-close" onclick={handleDismiss} aria-label="Close">×</button>
    </div>
{/if}

<style>
    .banner {
        position: fixed;
        top: calc(50% + 10rem);
        left: 50%;
        transform: translateX(-50%);
        background: linear-gradient(135deg, var(--banner-color), color-mix(in srgb, var(--banner-color) 80%, black));
        color: white;
        padding: 1rem 1.5rem;
        border-radius: 0.5rem;
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -1px rgba(0, 0, 0, 0.2);
        z-index: 1000;
        min-width: 300px;
        max-width: 600px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        animation: slideDown 0.3s ease-out;
        border: 2px solid color-mix(in srgb, var(--banner-color) 60%, white);
    }

    .banner.fade-out {
        animation: fadeOut 0.3s ease-out forwards;
    }

    @keyframes slideDown {
        from {
            opacity: 0;
            transform: translateX(-50%) translateY(-1rem);
        }
        to {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
        }
    }

    @keyframes fadeOut {
        from {
            opacity: 1;
        }
        to {
            opacity: 0;
        }
    }

    .banner-content {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        flex: 1;
    }

    .banner-icon {
        font-size: 1.5rem;
        line-height: 1;
    }

    .banner-message {
        font-size: 0.95rem;
        font-weight: 500;
        line-height: 1.4;
    }

    .banner-close {
        background: none;
        border: none;
        color: white;
        font-size: 1.5rem;
        line-height: 1;
        cursor: pointer;
        padding: 0;
        width: 1.5rem;
        height: 1.5rem;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 0.25rem;
        transition: background-color 0.2s;
    }

    .banner-close:hover {
        background-color: rgba(255, 255, 255, 0.2);
    }

    .banner-close:active {
        background-color: rgba(255, 255, 255, 0.3);
    }
</style>

