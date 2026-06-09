<script lang="ts">
    import '../app.css';
</script>

<div class="app-root">
    <main>
        <slot />
    </main>
</div>

<style>
    .app-root {
        min-height: 100vh;
        min-height: 100dvh;
        width: 100%;
        box-sizing: border-box;
        background-color: #111827;
        color: #f8fafc;
    }
</style>
