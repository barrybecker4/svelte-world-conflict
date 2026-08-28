<script lang="ts">
    import Button from '../ui/Button.svelte';

    interface Props {
        requestLinkUrl?: string;
        nextPath?: string;
        title?: string;
        subtitle?: string;
    }

    let {
        requestLinkUrl = '/api/auth/request-link',
        nextPath = '',
        title = 'Sign in to host a game',
        subtitle = 'We will email you a one-time sign-in link. No password needed.'
    }: Props = $props();

    let email = $state('');
    let sending = $state(false);
    let sent = $state(false);
    let devVerifyUrl = $state<string | null>(null);
    let error = $state<string | null>(null);

    const isLocalDev = $derived(
        typeof window !== 'undefined' &&
            (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    );

    async function submit(e: Event) {
        e.preventDefault();
        if (!email.trim() || sending) return;
        sending = true;
        error = null;
        devVerifyUrl = null;
        try {
            const res = await fetch(requestLinkUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email.trim(), next: nextPath || undefined })
            });
            const data = (await res.json()) as {
                error?: string;
                verifyUrl?: string;
                emailSent?: boolean;
                message?: string;
            };
            if (!res.ok) {
                error = data.error ?? 'Could not send sign-in link';
                return;
            }
            if (data.verifyUrl) {
                devVerifyUrl = data.verifyUrl;
                return;
            }
            if (data.emailSent === false) {
                error = data.message ?? 'Email was not sent. Try again later.';
                return;
            }
            sent = true;
        } catch {
            error = 'Network error. Try again.';
        } finally {
            sending = false;
        }
    }
</script>

<div class="login-form">
    <h2 class="login-title">{title}</h2>
    <p class="login-subtitle">{subtitle}</p>

    {#if devVerifyUrl}
        <p class="login-dev-hint">
            {#if isLocalDev}
                Email is not configured for local dev. Open the link below to verify your address and become a host.
            {:else}
                Email is not configured on this server. Open the link below to verify your address and become a host.
            {/if}
        </p>
        <a class="login-dev-link" href={devVerifyUrl}>Complete sign-in</a>
    {:else if sent}
        <p class="login-sent">
            Check your inbox for a sign-in link. It expires in about 15 minutes. If nothing arrives, check spam/junk —
            the sender is <code>noreply@barrybecker4.org</code>.
        </p>
    {:else}
        <form onsubmit={submit}>
            <label class="login-label" for="auth-email">Email</label>
            <input
                id="auth-email"
                type="email"
                autocomplete="email"
                required
                bind:value={email}
                class="login-input"
                placeholder="you@example.com"
            />
            {#if error}
                <p class="login-error">{error}</p>
            {/if}
            <Button type="submit" disabled={sending || !email.trim()} loading={sending}>Send sign-in link</Button>
        </form>
    {/if}
</div>

<style>
    .login-form {
        max-width: 24rem;
        margin: 0 auto;
    }
    .login-title {
        font-size: 1.25rem;
        font-weight: 600;
        margin: 0 0 0.5rem;
    }
    .login-subtitle {
        color: var(--text-tertiary, #94a3b8);
        font-size: 0.9rem;
        margin: 0 0 1.25rem;
    }
    .login-label {
        display: block;
        font-size: 0.85rem;
        margin-bottom: 0.35rem;
    }
    .login-input {
        width: 100%;
        padding: 0.5rem 0.75rem;
        margin-bottom: 0.75rem;
        border-radius: 0.375rem;
        border: 1px solid var(--border-light, #475569);
        background: var(--bg-panel-dark, rgba(15, 23, 42, 0.8));
        color: inherit;
    }
    .login-error {
        color: var(--text-error, #f87171);
        font-size: 0.85rem;
        margin: 0 0 0.75rem;
    }
    .login-sent {
        color: var(--text-success, #4ade80);
        font-size: 0.95rem;
    }
    .login-dev-hint {
        color: var(--text-tertiary, #94a3b8);
        font-size: 0.9rem;
        margin: 0 0 0.75rem;
    }
    .login-dev-link {
        display: inline-block;
        font-weight: 600;
        color: var(--color-warning, #fbbf24);
    }
</style>
