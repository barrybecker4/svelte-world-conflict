<script lang="ts">
    import { gameState, macroState, formatGameDate } from '$lib/stores/gameState';
    import type { GameEvent } from '$lib/game/types';
    import { getMilestone } from '$lib/game/techTree/techTree';

    let gameStateData = $derived($gameState);
    let macro = $derived($macroState);
    let events = $derived(gameStateData?.eventLog || []);

    let filterType = $state<string | null>(null);
    let searchQuery = $state('');

    let filteredEvents = $derived((gameStateData?.eventLog || [])
        .slice()
        .reverse()
        .filter((event: GameEvent) => {
            if (filterType && event.type !== filterType) return false;
            const displayTitle = getDisplayTitle(event);
            const displayDesc = getDisplayDescription(event);
            if (searchQuery && !displayTitle.toLowerCase().includes(searchQuery.toLowerCase()) &&
                !displayDesc.toLowerCase().includes(searchQuery.toLowerCase())) {
                return false;
            }
            return true;
        }));

    function getDisplayTitle(event: GameEvent): string {
        const d = event.data as Record<string, unknown> | undefined;
        switch (event.type) {
            case 'tech_unlock':
                if (d?.milestone && typeof d.milestone === 'string') {
                    return getMilestone(d.milestone)?.name ?? d.milestone;
                }
                break;
            case 'fed_rate_change':
                if (typeof d?.oldRate === 'number' && typeof d?.newRate === 'number') {
                    const oldPct = (d.oldRate * 100).toFixed(2);
                    const newPct = (d.newRate * 100).toFixed(2);
                    return `Federal Reserve changes interest rate from ${oldPct}% to ${newPct}%`;
                }
                break;
            case 'unemployment_release':
                if (typeof d?.unemploymentRate === 'number') {
                    return `Unemployment Rate: ${Math.min(100, Math.max(0, d.unemploymentRate * 100)).toFixed(2)}%`;
                }
                break;
            case 'policy_resolved':
                if (d?.questionText && typeof d.questionText === 'string' && d?.outcome) {
                    return `${d.questionText} ${String(d.outcome).toUpperCase()}`;
                }
                break;
        }
        return event.title;
    }

    function getDisplayDescription(event: GameEvent): string {
        const d = event.data as Record<string, unknown> | undefined;
        switch (event.type) {
            case 'tech_unlock':
                if (d?.milestone && typeof d.milestone === 'string') {
                    const m = getMilestone(d.milestone);
                    if (m) {
                        const ramifications = m.effects?.length
                            ? ' Ramifications: may unlock new capabilities, expand addressable markets, or shift macro conditions.'
                            : '';
                        return m.description + ramifications;
                    }
                }
                break;
            case 'fed_rate_change':
                if (typeof d?.oldRate === 'number' && typeof d?.newRate === 'number') {
                    return d.newRate > d.oldRate
                        ? 'This makes borrowing more restrictive.'
                        : 'This makes borrowing more accommodative.';
                }
                break;
            case 'unemployment_release':
                return 'Latest labor market report.';
            case 'policy_resolved':
                if (d?.consequence && typeof d.consequence === 'string') {
                    return d.consequence;
                }
                break;
        }
        return event.description;
    }

    function getEventTypeColor(type: GameEvent['type']): string {
        switch (type) {
            case 'black_swan':
                return 'bg-red-500';
            case 'tech_unlock':
                return 'bg-purple-500';
            case 'world_event':
                return 'bg-orange-500';
            case 'fed_rate_change':
                return 'bg-yellow-500';
            case 'company_metric_change':
                return 'bg-blue-500';
            case 'employee_change':
                return 'bg-green-500';
            case 'policy_resolved':
                return 'bg-cyan-500';
            case 'share_price_warning':
                return 'bg-amber-500';
            case 'company_bankrupt':
                return 'bg-red-600';
            default:
                return 'bg-gray-500';
        }
    }

    function getSeverityStars(severity?: number): string {
        if (!severity) return '';
        return '★'.repeat(severity);
    }
</script>

{#if gameStateData && macro}
    <div class="space-y-6">
        <div class="flex items-center justify-between">
            <h2 class="text-2xl font-bold">Events Log</h2>
            <div class="text-sm text-gray-400">
                Total Events: {events.length}
            </div>
        </div>

        <!-- Filters -->
        <div class="game-panel p-4">
            <div class="flex gap-4 items-center">
                <div class="flex-1">
                    <input
                        type="text"
                        placeholder="Search events..."
                        bind:value={searchQuery}
                        class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded"
                    />
                </div>
                <div>
                    <select
                        bind:value={filterType}
                        class="px-3 py-2 bg-gray-800 border border-gray-700 rounded"
                    >
                        <option value={null}>All Types</option>
                        <option value="black_swan">Black Swan</option>
                        <option value="tech_unlock">Tech Unlock</option>
                        <option value="world_event">World Event</option>
                        <option value="fed_rate_change">Fed Rate Change</option>
                        <option value="unemployment_release">Unemployment</option>
                        <option value="company_metric_change">Company Metrics</option>
                        <option value="employee_change">Employee Change</option>
                        <option value="macro_change">Macro Changes</option>
                        <option value="policy_resolved">Policy Decisions</option>
                        <option value="share_price_warning">Stock Price Warnings</option>
                    </select>
                </div>
            </div>
        </div>

        <!-- Events List -->
        <div class="space-y-2 max-h-[calc(100vh-300px)] overflow-y-auto">
            {#if filteredEvents.length === 0}
                <div class="game-panel p-6 text-center text-gray-400">
                    No events found
                </div>
            {:else}
                {#each filteredEvents as event (event.id)}
                    <div class="game-panel p-4 hover:bg-gray-800 transition-colors">
                        <div class="flex items-start gap-3">
                            <div class="w-2 h-2 rounded-full {getEventTypeColor(event.type)} mt-2 flex-shrink-0"></div>
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-2 mb-1">
                                    <h3 class="font-semibold text-lg">{getDisplayTitle(event)}</h3>
                                    {#if event.severity}
                                        <span class="text-yellow-400 text-sm">{getSeverityStars(event.severity)}</span>
                                    {/if}
                                </div>
                                <p class="text-gray-300 text-sm mb-2">{getDisplayDescription(event)}</p>
                                <div class="flex items-center gap-4 text-xs text-gray-500">
                                    <span>{formatGameDate(event.timestamp)}</span>
                                    <span class="capitalize">{event.type.replace('_', ' ')}</span>
                                    {#if event.companyName}
                                        <span>• {event.companyName}</span>
                                    {/if}
                                </div>
                            </div>
                        </div>
                    </div>
                {/each}
            {/if}
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading events...</div>
    </div>
{/if}

