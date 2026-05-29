<script lang="ts">
    import { goto } from '$app/navigation';
    import { Button } from 'shared-ui';

    interface Props {
        message: string | null;
    }

    let { message }: Props = $props();
</script>

<div class="game-page">
    <p class="err">{message}</p>
    <Button variant="secondary" onclick={() => goto('/')}>Back</Button>
</div>

<style>
    .game-page {
        min-height: 100vh;
        padding: 1.25rem;
        max-width: 40rem;
        margin: 0 auto;
        color: #f5f5f4;
    }
    .err {
        color: #f87171;
        margin-bottom: 1rem;
    }
</style>
