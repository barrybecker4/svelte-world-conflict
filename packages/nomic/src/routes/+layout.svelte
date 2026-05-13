<script lang="ts">
    import '../app.css';
</script>

<style>
    :global(body) {
        min-height: 100vh;
        margin: 0;
        padding: 0;
        background-color: #0f0720;
        background-image:
            linear-gradient(135deg, rgba(10, 12, 30, 0.72), rgba(22, 18, 48, 0.58)),
            url('/images/nomic-home-bg.png');
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
        background-attachment: fixed;
    }
</style>

<main>
    <slot />
</main>
