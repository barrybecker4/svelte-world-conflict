<script lang="ts">
    let { data } = $props();
</script>

<div class="join-page">
    <p role="alert">{data.message}</p>
    <a class="back-link" href="/">Back to lobby</a>
</div>

<style>
    .join-page {
        padding: max(1.5rem, calc(1rem + env(safe-area-inset-top, 0px)))
            max(1.5rem, env(safe-area-inset-right, 0px)) max(1.5rem, calc(1rem + env(safe-area-inset-bottom, 0px)))
            max(1.5rem, env(safe-area-inset-left, 0px));
        text-align: center;
        box-sizing: border-box;
        min-height: 100dvh;
    }

    .back-link {
        display: inline-block;
        margin-top: 1rem;
        text-decoration: underline;
        min-height: 44px;
        line-height: 44px;
        touch-action: manipulation;
    }
</style>
