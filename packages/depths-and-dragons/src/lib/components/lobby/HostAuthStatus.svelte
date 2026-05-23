<script lang="ts">
    import { HostSignInPrompt } from 'shared-ui';

    let {
        user,
        loginPath = '/login?next=/configure'
    }: {
        user: { email: string; emailVerified: boolean } | null;
        loginPath?: string;
    } = $props();
</script>

{#if !user?.emailVerified}
    <div class="home-auth-prompt">
        <HostSignInPrompt {loginPath} />
    </div>
{:else if user}
    <p class="home-auth-status">
        Signed in as {user.email}.
        <a href="/account">Account</a>
    </p>
{/if}

<style>
    .home-auth-prompt {
        max-width: 42rem;
        margin: -2rem auto 2rem;
        padding: 0 1rem;
    }
    .home-auth-status {
        text-align: center;
        color: #a8a29e;
        font-size: 0.85rem;
        margin: -2rem 1rem 2rem;
    }
    .home-auth-status a {
        color: #fde68a;
    }
</style>
