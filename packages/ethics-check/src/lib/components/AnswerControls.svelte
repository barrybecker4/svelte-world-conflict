<script lang="ts">
    import type { Reply } from '#lib/game/types.js';
    import ActionButton from './ActionButton.svelte';
    import StatementForm from './StatementForm.svelte';

    interface Props {
        busy: boolean;
        onAnswer: (answer: Reply, dependsReason?: string) => void;
    }

    let { busy, onAnswer }: Props = $props();

    let explaining = $state(false);
</script>

{#if explaining}
    <StatementForm
        label="What does it depend on?"
        submitLabel="Submit Depends"
        {busy}
        onSubmit={reason => onAnswer('DEPENDS', reason)}
        onBack={() => (explaining = false)}
    />
{:else}
    <div class="row">
        <ActionButton disabled={busy} onclick={() => onAnswer('YES')}>Yes</ActionButton>
        <ActionButton disabled={busy} onclick={() => onAnswer('NO')}>No</ActionButton>
        <ActionButton disabled={busy} onclick={() => (explaining = true)}>Depends</ActionButton>
    </div>
{/if}

<style>
    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
</style>
