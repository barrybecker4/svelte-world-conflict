<script lang="ts">
    import ToyBadge from '../lab/ToyBadge.svelte';

    interface Props {
        takeaway: string;
        tradeOff: string;
    }

    let { takeaway, tradeOff }: Props = $props();
</script>

<section class="card" data-testid="trade-off-card">
    <header class="head">
        <ToyBadge />
        <h3>Trade-off</h3>
    </header>
    <p class="takeaway"><strong>Takeaway:</strong> {takeaway}</p>
    <p class="body">{tradeOff}</p>
</section>

<style>
    .card {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding: 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #334155;
        background: #0f172a;
    }
    .head {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    .head h3 {
        margin: 0;
        font-size: 1rem;
    }
    .takeaway,
    .body {
        margin: 0;
        color: #cbd5e1;
        font-size: 0.9rem;
        line-height: 1.4;
    }
</style>
