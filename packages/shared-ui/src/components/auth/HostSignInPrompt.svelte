<script lang="ts">
    import Button from '../ui/Button.svelte';

    interface Props {
        loginPath?: string;
        message?: string;
    }

    let {
        loginPath = '/login',
        message = 'Sign in with your email to host a new adventure. Guests can join without an account.'
    }: Props = $props();
</script>

<div class="host-sign-in-prompt">
    <p>{message}</p>
    <Button onclick={() => (window.location.href = loginPath)}>Sign in to host</Button>
</div>

<style>
    .host-sign-in-prompt {
        padding: 1rem;
        border-radius: 0.5rem;
        border: 1px solid var(--color-border, #44403c);
        background: var(--color-surface-elevated, #292524);
        margin: 1rem 0;
    }
    .host-sign-in-prompt p {
        margin: 0 0 0.75rem;
        font-size: 0.9rem;
        color: var(--color-text-muted, #a8a29e);
    }
</style>
