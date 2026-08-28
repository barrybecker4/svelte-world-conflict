<script lang="ts">
    import { goto } from '$app/navigation';
    import { AccountPanel } from 'shared-ui';
    import type { AccountUser } from 'shared-ui';

    let { data } = $props();

    let user = $state<AccountUser | null>(null);
    let logoutError = $state<string | null>(null);

    $effect(() => {
        user = data.user;
    });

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
    <title>Profile — Multiplayer Games</title>
</svelte:head>

<main class="profile-page">
    <h1>Your profile</h1>
    {#if !user?.emailVerified}
        <p class="need-signin">
            <a href="/login?next=/profile">Sign in</a> to set your display name and newsletter preference.
        </p>
    {:else}
        {#if logoutError}
            <p class="logout-err">{logoutError}</p>
        {/if}
        <AccountPanel
            {user}
            showProfileEditors={true}
            onLogout={logout}
            onProfileSaved={saved => {
                user = saved;
            }}
        />
    {/if}
    <p class="back-link"><a href="/">Account home</a></p>
</main>

<style>
    .profile-page {
        max-width: 32rem;
        margin: 0 auto;
        padding: 2rem 1rem 3rem;
    }
    h1 {
        font-size: 1.5rem;
        margin: 0 0 1.25rem;
    }
    .need-signin {
        color: #cbd5e1;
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
