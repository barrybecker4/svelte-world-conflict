<script lang="ts">
    import { goto } from '$app/navigation';
    import { page } from '$app/stores';
    import { AccountPanel } from 'shared-ui';
    import { GAME_TITLE } from '$lib/config/gameBranding';

    let { data } = $props();

    const requirePaid = $derived(data.requirePaid ?? false);

    $effect(() => {
        const checkout = $page.url.searchParams.get('checkout');
        if (checkout === 'success') {
            void goto('/account', { replaceState: true });
        }
    });

    let logoutError = $state<string | null>(null);

    async function logout() {
        logoutError = null;
        const response = await fetch('/api/auth/logout', { method: 'POST' });
        if (!response.ok) {
            logoutError = 'Failed to sign out';
            return;
        }
        await goto('/');
    }
</script>

<svelte:head>
    <title>Account — {GAME_TITLE}</title>
</svelte:head>

<main class="account-page">
    <h1>Account</h1>
    {#if $page.url.searchParams.get('checkout') === 'success'}
        <p class="success-msg">Payment received. Your account should be active shortly.</p>
    {/if}
    {#if logoutError}
        <p class="logout-err">{logoutError}</p>
    {/if}
    <AccountPanel
        user={data.user}
        entitlement={data.entitlement}
        isEntitled={data.isEntitled}
        {requirePaid}
        onLogout={logout}
    />
    <p class="back-link"><a href="/">Back to home</a></p>
</main>

<style>
    .account-page {
        flex: 1;
        padding: 2rem 1rem;
        max-width: 32rem;
        margin: 0 auto;
    }
    .success-msg {
        color: #86efac;
        margin-bottom: 1rem;
    }
    .logout-err {
        color: #f87171;
        margin-bottom: 1rem;
        font-size: 0.9rem;
    }
    .back-link {
        margin-top: 1.5rem;
        font-size: 0.9rem;
    }
</style>
