<script lang="ts" generics="TStats extends Record<string, any>">
    import Modal from '../ui/Modal.svelte';
    import Button from '../ui/Button.svelte';
    import Spinner from '../ui/Spinner.svelte';

    interface Props {
        isOpen?: boolean;
        onclose?: () => void;
        gameName?: string;
        fetchUrl?: string;
        chartComponent?: any;
        chartComponentProps?: Record<string, any>;
    }

    let { 
        isOpen = $bindable(), 
        onclose, 
        gameName = "Game",
        fetchUrl = '/api/admin/stats?days=14',
        chartComponent,
        chartComponentProps = {}
    }: Props = $props();

    let stats: TStats[] = $state([]);
    let loading = $state(true);
    let error: string | null = $state(null);

    const CHART_COLORS = {
        blue: '#3b82f6',
        green: '#22c55e',
        yellow: '#eab308',
        purple: '#a855f7',
        red: '#ef4444',
        orange: '#f97316',
        pink: '#ec4899',
        cyan: '#06b6d4'
    };

    async function fetchStats() {
        loading = true;
        error = null;
        
        try {
            const response = await fetch(fetchUrl);
            
            // Check if response is JSON before parsing
            const contentType = response.headers.get('content-type');
            if (!contentType || !contentType.includes('application/json')) {
                const text = await response.clone().text();
                if (text.trim().startsWith('<!')) {
                    throw new Error(`Stats API endpoint not found. The backend stats service may need to be implemented for ${gameName}.`);
                }
                throw new Error(`Unexpected response type: ${contentType}`);
            }
            
            const data = (await response.json()) as { stats?: TStats[]; error?: string };
            
            if (!response.ok) {
                throw new Error(data.error || `Failed to fetch stats: ${response.status}`);
            }
            
            if (data.error) {
                throw new Error(data.error);
            }
            
            stats = data.stats ?? [];
        } catch (e) {
            console.error('Error fetching stats:', e);
            // Handle JSON parsing errors specifically
            if (e instanceof SyntaxError && e.message.includes('JSON')) {
                error = 'Received invalid response from server. The stats API may not be properly configured.';
            } else {
                error = e instanceof Error ? e.message : 'Unknown error';
            }
            stats = [];
        } finally {
            loading = false;
        }
    }

    function handleClose() {
        isOpen = false;
        onclose?.();
    }

    // Computed data for charts
    const dateLabels = $derived(stats.map((s: any) => {
        const date = new Date(s.date);
        return `${date.getMonth() + 1}/${date.getDate()}`;
    }));

    // Fetch when modal opens (only in browser, not during SSR)
    $effect(() => {
        if (isOpen && typeof window !== 'undefined') {
            fetchStats();
        }
    });

</script>

{#snippet footer()}
    <Button variant="secondary" onclick={handleClose}>Close</Button>
{/snippet}

<Modal
    {isOpen}
    title="Historical Statistics"
    width="900px"
    height="85vh"
    onclose={handleClose}
    footer={footer}
>
    <div class="stats-container">
        {#if loading}
            <div class="loading-state">
                <Spinner size="lg" />
                <p>Loading statistics...</p>
            </div>
        {:else if error}
            <div class="error-state">
                <p>⚠️ {error}</p>
                <Button variant="secondary" onclick={fetchStats}>Retry</Button>
            </div>
        {:else if stats.length === 0}
            <div class="empty-state">
                <p>No statistics available yet.</p>
                <p class="hint">Play some games to start collecting data!</p>
            </div>
        {:else}
            {#if chartComponent}
                {@const Chart = chartComponent}
                <Chart 
                    {stats}
                    {dateLabels}
                    {CHART_COLORS}
                    {...chartComponentProps}
                />
            {:else}
                <div class="no-chart-message">
                    <p>Chart component not provided for {gameName}</p>
                    <p class="hint">Configure chartComponent prop to display charts</p>
                </div>
            {/if}
        {/if}
    </div>
</Modal>

<style>
    .stats-container {
        min-height: 400px;
    }

    .loading-state,
    .error-state,
    .empty-state,
    .no-chart-message {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-height: 300px;
        gap: 16px;
        color: var(--text-tertiary);
    }

    .error-state p {
        color: #fca5a5;
    }

    .empty-state .hint,
    .no-chart-message .hint {
        font-size: 0.875rem;
        opacity: 0.7;
    }

    .no-chart-message p:first-child {
        color: #f59e0b;
    }
</style>