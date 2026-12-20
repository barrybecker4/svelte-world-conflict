<script lang="ts">
    import Button from '../ui/Button.svelte';
    import type { AccountEntitlement, AccountUser } from '../../types';

    interface Props {
        user: AccountUser | null;
        entitlement?: AccountEntitlement | null;
        isEntitled?: boolean;
        requirePaid?: boolean;
        /** Show display name + newsletter editors (platform account profile). */
        showProfileEditors?: boolean;
        /** Safe absolute or relative URL to return to after a successful profile save. */
        returnToUrl?: string | null;
        profileUrl?: string;
        newsletterUrl?: string;
        checkoutUrl?: string;
        portalUrl?: string;
        onLogout?: () => void | Promise<void>;
        onProfileSaved?: (user: AccountUser) => void;
    }

    let {
        user = null,
        entitlement = null,
        isEntitled = false,
        requirePaid = false,
        showProfileEditors = false,
        returnToUrl = null,
        profileUrl = '/api/auth/profile',
        newsletterUrl = '/api/auth/newsletter',
        checkoutUrl = '/api/billing/checkout',
        portalUrl = '/api/billing/portal',
        onLogout,
        onProfileSaved
    }: Props = $props();

    let checkoutLoading = $state<'lifetime' | 'monthly' | null>(null);
    let error = $state<string | null>(null);
    let savedMessage = $state<string | null>(null);
    let displayName = $state('');
    let newsletterOptIn = $state(false);
    let saving = $state(false);

    $effect(() => {
        displayName = user?.displayName ?? '';
        newsletterOptIn = !!user?.newsletterOptIn;
    });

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

    async function saveProfile(e: Event) {
        e.preventDefault();
        if (!user || saving) return;
        const name = displayName.trim();
        if (!name) {
            error = 'Display name is required';
            return;
        }

        saving = true;
        error = null;
        savedMessage = null;
        try {
            const profileRes = await fetch(profileUrl, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ displayName: name })
            });
            const profileData = (await profileRes.json()) as { user?: AccountUser; error?: string };
            if (!profileRes.ok || !profileData.user) {
                error = profileData.error ?? 'Could not save display name';
                return;
            }

            const newsletterRes = await fetch(newsletterUrl, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ optIn: newsletterOptIn, source: 'account-platform' })
            });
            const newsletterData = (await newsletterRes.json()) as { user?: AccountUser; error?: string };
            if (!newsletterRes.ok || !newsletterData.user) {
                onProfileSaved?.(profileData.user);
                error = newsletterData.error ?? 'Display name saved, but newsletter preference failed';
                return;
            }

            onProfileSaved?.(newsletterData.user);
            if (returnToUrl) {
                savedMessage = 'Saved — returning to the game…';
                window.location.assign(returnToUrl);
                return;
            }
            savedMessage = 'Saved';
        } catch {
            error = 'Network error';
        } finally {
            saving = false;
        }
    }
</script>

{#if !user}
    <p>Not signed in.</p>
{:else}
    <div class="account-panel">
        <p><strong>Email:</strong> {user.email}</p>
        {#if user.displayName && !showProfileEditors}
            <p><strong>Display name:</strong> {user.displayName}</p>
        {/if}
        {#if requirePaid}
            <p><strong>Status:</strong> {statusLabel}</p>
            <p><strong>Plan:</strong> {planLabel}</p>
        {/if}

        {#if error}
            <p class="account-error">{error}</p>
        {/if}
        {#if savedMessage}
            <p class="account-saved">{savedMessage}</p>
        {/if}

        {#if showProfileEditors}
            <form class="profile-form" onsubmit={saveProfile}>
                <label class="field-label" for="account-display-name">Display name</label>
                <p class="field-hint">Shown in game lobbies. Other players never see your email.</p>
                <input
                    id="account-display-name"
                    class="field-input"
                    type="text"
                    maxlength="40"
                    autocomplete="nickname"
                    bind:value={displayName}
                    placeholder="Your name"
                />

                <label class="newsletter-label">
                    <input type="checkbox" bind:checked={newsletterOptIn} />
                    Email me product updates, including new game launches. Separate from sign-in emails. Guests can always
                    play without an account.
                </label>

                <div class="profile-actions">
                    <Button type="submit" loading={saving} disabled={saving || !displayName.trim()}>Save</Button>
                    {#if returnToUrl}
                        <Button
                            variant="secondary"
                            type="button"
                            disabled={saving}
                            onclick={() => window.location.assign(returnToUrl)}
                        >
                            Return to game
                        </Button>
                    {/if}
                </div>
            </form>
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
            <div class="sign-out-block">
                <p class="sign-out-hint">
                    Stay signed in for normal play. Sign out only on a shared device, or when switching accounts — you
                    can sign back in anytime with a magic link.
                </p>
                <button
                    type="button"
                    class="sign-out-link"
                    title="Clears your login on this browser. Your account and newsletter preference are kept."
                    onclick={() => onLogout()}
                >
                    Sign out
                </button>
            </div>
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
        color: var(--text-error);
        font-size: 0.9rem;
    }
    .account-saved {
        color: var(--text-success, #4ade80);
        font-size: 0.9rem;
        margin: 0;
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
    .profile-form {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        padding-top: 0.5rem;
        border-top: 1px solid var(--color-border, #44403c);
    }
    .profile-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        align-items: center;
    }
    .field-label {
        font-size: 0.85rem;
        font-weight: 600;
    }
    .field-hint {
        margin: 0;
        font-size: 0.8rem;
        color: var(--color-text-muted, #a8a29e);
    }
    .field-input {
        width: 100%;
        padding: 0.5rem 0.75rem;
        border-radius: 0.375rem;
        border: 1px solid var(--border-light, #475569);
        background: var(--bg-panel-dark, rgba(15, 23, 42, 0.8));
        color: inherit;
    }
    .newsletter-label {
        display: flex;
        gap: 0.5rem;
        align-items: flex-start;
        font-size: 0.9rem;
        line-height: 1.4;
    }
    .newsletter-label input {
        margin-top: 0.2rem;
    }
    .sign-out-block {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.35rem;
        margin-top: 0.75rem;
        padding-top: 0.75rem;
        border-top: 1px solid var(--color-border, #44403c);
    }
    .sign-out-hint {
        margin: 0;
        font-size: 0.8rem;
        line-height: 1.45;
        color: var(--color-text-muted, #94a3b8);
    }
    .sign-out-link {
        padding: 0;
        border: none;
        background: none;
        color: var(--color-text-muted, #94a3b8);
        font-size: 0.9rem;
        text-decoration: underline;
        text-underline-offset: 0.15em;
        cursor: pointer;
    }
    .sign-out-link:hover {
        color: var(--color-text, #e2e8f0);
    }
    .sign-out-link:focus-visible {
        outline: 2px solid var(--game-accent-primary, #38bdf8);
        outline-offset: 2px;
    }
</style>
