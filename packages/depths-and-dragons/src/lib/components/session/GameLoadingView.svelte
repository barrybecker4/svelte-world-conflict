<script lang="ts">
    import { LoadingState } from 'shared-ui';
</script>

<div class="game-page">
    <LoadingState loading={true} loadingText="Loading adventure…" />
</div>

<style>
    .game-page {
        min-height: 100vh;
        padding: 1.25rem;
        max-width: 40rem;
        margin: 0 auto;
        color: #f5f5f4;
    }
</style>
