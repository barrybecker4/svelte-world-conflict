<script lang="ts">
    import { onMount } from 'svelte';
    import { Button, Spinner, BackToGamesLink } from 'shared-ui';
    import UsageStatsView from '#lib/components/UsageStatsView.svelte';
    import type { UsageStatsResponse } from '#lib/types.js';

    const FETCH_URL = '/api/stats?days=14';

    let data: UsageStatsResponse | null = $state(null);
    let loading = $state(true);
    let error: string | null = $state(null);

    async function fetchStats() {
        loading = true;
        error = null;

        try {
            const response = await fetch(FETCH_URL);
            const contentType = response.headers.get('content-type');

            if (!contentType || !contentType.includes('application/json')) {
                throw new Error('Stats API returned an unexpected response.');
            }

            const payload = (await response.json()) as UsageStatsResponse & { error?: string };

            if (!response.ok) {
                throw new Error(payload.error || `Failed to fetch stats: ${response.status}`);
            }

            if (payload.error) {
                throw new Error(payload.error);
            }

            data = payload;
        } catch (e) {
            console.error('Error fetching usage stats:', e);
            error = e instanceof Error ? e.message : 'Unknown error';
            data = null;
        } finally {
            loading = false;
        }
    }

    onMount(() => {
        fetchStats();
    });
</script>

<div class="page">
    <header class="page-header">
        <BackToGamesLink />
        <h1>Usage Stats</h1>
        <p class="subtitle">Cross-game activity for the last 14 days</p>
    </header>

    <section class="content">
        {#if loading}
            <div class="state-panel">
                <Spinner size="lg" />
                <p>Loading statistics...</p>
            </div>
        {:else if error}
            <div class="state-panel error">
                <p>{error}</p>
                <Button variant="secondary" onclick={fetchStats}>Retry</Button>
            </div>
        {:else if !data || data.games.length === 0}
            <div class="state-panel">
                <p>No statistics available yet.</p>
                <p class="hint">Play some games to start collecting data.</p>
            </div>
        {:else}
            <UsageStatsView {data} />
        {/if}
    </section>
</div>

<style>
    .page {
        max-width: 1200px;
        margin: 0 auto;
        padding: 24px 16px 48px;
    }

    .page-header {
        position: relative;
        margin-bottom: 24px;
        text-align: center;
    }

    .page-header :global(.back-to-games-link) {
        display: inline-flex;
        margin-bottom: 12px;
    }

    .page-header h1 {
        margin: 0 0 8px;
        font-size: 1.75rem;
        font-weight: 700;
        color: #f8fafc;
    }

    .subtitle {
        margin: 0;
        color: #94a3b8;
        font-size: 0.95rem;
    }

    .content {
        min-height: 400px;
    }

    .state-panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-height: 300px;
        gap: 16px;
        color: #94a3b8;
    }

    .state-panel.error p {
        color: #fca5a5;
    }

    .hint {
        font-size: 0.875rem;
        opacity: 0.7;
    }
</style>
