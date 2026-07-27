<script lang="ts">
    import {
        dismissInstallBannerStorage,
        isIosDevice,
        isStandaloneMode,
        shouldShowInstallBanner
    } from '../../utils/installBanner';

    type BeforeInstallPromptEvent = Event & {
        prompt: () => Promise<void>;
        userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    };

    let showInstallBanner = $state(false);
    let hasInstallPrompt = $state(false);
    let deferredInstallPrompt = $state<BeforeInstallPromptEvent | null>(null);
    let isIosManualInstall = $state(false);

    function updateVisibility(promptAvailable: boolean) {
        hasInstallPrompt = promptAvailable;
        showInstallBanner = shouldShowInstallBanner(promptAvailable);
        isIosManualInstall = isIosDevice() && !isStandaloneMode() && !promptAvailable;
    }

    function dismissInstallBanner() {
        showInstallBanner = false;
        dismissInstallBannerStorage();
    }

    async function installApp() {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        hasInstallPrompt = false;
        dismissInstallBanner();
    }

    $effect(() => {
        updateVisibility(false);

        const onBeforeInstallPrompt = (event: Event) => {
            event.preventDefault();
            deferredInstallPrompt = event as BeforeInstallPromptEvent;
            updateVisibility(true);
        };

        const onInstalled = () => {
            deferredInstallPrompt = null;
            hasInstallPrompt = false;
            showInstallBanner = false;
        };

        window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
        window.addEventListener('appinstalled', onInstalled);

        return () => {
            window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
            window.removeEventListener('appinstalled', onInstalled);
        };
    });
</script>

{#if showInstallBanner}
    <aside class="install-banner" role="status" aria-live="polite" data-testid="install-banner">
        <p>
            {#if isIosManualInstall}
                Install for full screen: tap Share, then Add to Home Screen
            {:else}
                Install for full screen
            {/if}
        </p>
        <div class="install-banner-actions">
            {#if hasInstallPrompt}
                <button
                    type="button"
                    class="banner-btn install-btn"
                    onclick={installApp}
                    data-testid="install-banner-install"
                >
                    Install
                </button>
            {/if}
            <button
                type="button"
                class="banner-btn dismiss-btn"
                onclick={dismissInstallBanner}
                aria-label="Dismiss install prompt"
                data-testid="install-banner-dismiss"
            >
                Not now
            </button>
        </div>
    </aside>
{/if}

<style>
    .install-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.65rem 0.85rem;
        border-bottom: 1px solid rgba(255, 255, 255, 0.15);
        background: color-mix(in srgb, var(--bg-page, #0f172a) 96%, black);
        color: var(--text-primary, #f8fafc);
        font-size: var(--text-sm, 0.875rem);
    }

    .install-banner p {
        margin: 0;
        font-weight: 600;
    }

    .install-banner-actions {
        display: flex;
        gap: 0.5rem;
        flex-shrink: 0;
    }

    .banner-btn {
        padding: 0.35rem 0.65rem;
        border-radius: var(--radius-md, 0.45rem);
        font-size: 0.82rem;
        font-weight: 600;
        border: 1px solid transparent;
        cursor: pointer;
        touch-action: manipulation;
    }

    .banner-btn:focus-visible {
        outline: 2px solid var(--game-accent-primary, var(--game-accent, #38bdf8));
        outline-offset: 2px;
    }

    .install-btn {
        background: var(--game-accent-primary, var(--game-accent, #38bdf8));
        color: #111;
    }

    .dismiss-btn {
        background: transparent;
        border-color: rgba(255, 255, 255, 0.24);
        color: var(--text-primary, #f8fafc);
    }
</style>
