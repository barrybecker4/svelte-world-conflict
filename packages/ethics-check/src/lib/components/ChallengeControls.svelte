<script lang="ts">
    import ActionButton from './ActionButton.svelte';
    import StatementForm from './StatementForm.svelte';

    interface Props {
        busy: boolean;
        onPass: () => void;
        onChallenge: (reason: string) => void;
    }

    let { busy, onPass, onChallenge }: Props = $props();

    let explaining = $state(false);
</script>

{#if explaining}
    <StatementForm
        label="Why don't you believe it?"
        submitLabel="Submit challenge"
        {busy}
        onSubmit={onChallenge}
        onBack={() => (explaining = false)}
    />
{:else}
    <div class="row">
        <ActionButton disabled={busy} data-testid="pass-challenge" onclick={onPass}>Accept</ActionButton>
        <ActionButton disabled={busy} data-testid="open-challenge" onclick={() => (explaining = true)}>
            Challenge
        </ActionButton>
    </div>
{/if}

<style>
    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
</style>
