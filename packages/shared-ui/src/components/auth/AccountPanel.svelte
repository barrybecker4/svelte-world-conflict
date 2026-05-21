<script lang="ts">
    import Button from '../ui/Button.svelte';

    export interface AccountUser {
        id: string;
        email: string;
        emailVerified: boolean;
    }

    export interface AccountEntitlement {
        status: string;
        plan?: string;
    }

    interface Props {
        user: AccountUser | null;
        entitlement?: AccountEntitlement | null;
        isEntitled?: boolean;
        requirePaid?: boolean;
        checkoutUrl?: string;
        portalUrl?: string;
        onLogout?: () => void | Promise<void>;
    }

    let {
        user = null,
        entitlement = null,
        isEntitled = false,
        requirePaid = false,
        checkoutUrl = '/api/billing/checkout',
        portalUrl = '/api/billing/portal',
        onLogout
    }: Props = $props();

    let checkoutLoading = $state<'lifetime' | 'monthly' | null>(null);
    let error = $state<string | null>(null);

    const planLabel = $derived(() => {
        if (!entitlement?.plan) return 'None';
        if (entitlement.plan === 'lifetime') return 'Lifetime ($10)';
        if (entitlement.plan === 'monthly') return 'Monthly ($1/mo)';
        return entitlement.plan;
    });

    const statusLabel = $derived(() => {
        if (isEntitled) return 'Active';
        if (entitlement?.status === 'past_due') return 'Payment past due';
        if (entitlement?.status === 'canceled') return 'Canceled';
        return 'Inactive';
    });

    async function startCheckout(plan: 'lifetime' | 'monthly') {
        checkoutLoading = plan;
        error = null;
        try {
            const res = await fetch(checkoutUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ plan })
            });
            const data = (await res.json()) as { url?: string; error?: string };
            if (!res.ok || !data.url) {
                error = data.error ?? 'Checkout failed';
                return;
            }
            window.location.href = data.url;
        } catch {
            error = 'Network error';
        } finally {
            checkoutLoading = null;
        }
    }

    async function openPortal() {
        error = null;
        try {
            const res = await fetch(portalUrl, { method: 'POST' });
            const data = (await res.json()) as { url?: string; error?: string };
            if (!res.ok || !data.url) {
                error = data.error ?? 'Could not open billing portal';
                return;
            }
            window.location.href = data.url;
        } catch {
            error = 'Network error';
        }
    }
</script>

{#if !user}
    <p>Not signed in.</p>
{:else}
    <div class="account-panel">
        <p><strong>Email:</strong> {user.email}</p>
        <p><strong>Status:</strong> {statusLabel}</p>
        {#if requirePaid}
            <p><strong>Plan:</strong> {planLabel}</p>
        {/if}

        {#if error}
            <p class="account-error">{error}</p>
        {/if}

        {#if requirePaid && !isEntitled}
            <div class="upgrade-actions">
                <p class="upgrade-hint">Upgrade to host games with the AI Dungeon Master.</p>
                <Button
                    onclick={() => startCheckout('lifetime')}
                    loading={checkoutLoading === 'lifetime'}
                    disabled={!!checkoutLoading}
                >
                    Lifetime — $10
                </Button>
                <Button
                    variant="secondary"
                    onclick={() => startCheckout('monthly')}
                    loading={checkoutLoading === 'monthly'}
                    disabled={!!checkoutLoading}
                >
                    Monthly — $1/mo
                </Button>
            </div>
        {:else if requirePaid && entitlement?.plan === 'monthly'}
            <Button variant="secondary" onclick={openPortal}>Manage subscription</Button>
        {/if}

        {#if onLogout}
            <Button variant="ghost" onclick={() => onLogout()}>Sign out</Button>
        {/if}
    </div>
{/if}

<style>
    .account-panel {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        max-width: 28rem;
    }
    .account-error {
        color: #f87171;
        font-size: 0.9rem;
    }
    .upgrade-actions {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin-top: 0.5rem;
    }
    .upgrade-hint {
        font-size: 0.9rem;
        color: var(--color-text-muted, #a8a29e);
        margin: 0;
    }
</style>
