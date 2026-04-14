<script lang="ts">
    import { browser } from '$app/environment';
    import { gameState, macroState, formatGameDate } from '$lib/stores/gameState';
    import type { GameEvent } from '$lib/game/types';
    import { getEventLogHoverImagePath } from '$lib/client/eventImages';
    import { getEventLogIconPath } from '$lib/client/eventIconPaths';
    import EventLogImageHover from '$lib/components/pages/EventLogImageHover.svelte';
    import { getGameEventLogDescription, getGameEventLogTitle } from '$lib/client/gameEventLogDisplay';
    import { getPolicyResolvedAftermathCardFields } from '$lib/game/policy/policyAftermath';
    import PolicyAftermathCard from '$lib/components/policy/PolicyAftermathCard.svelte';

    const STORAGE_FILTER = 'its_events_log_filter_type';
    const STORAGE_SEARCH = 'its_events_log_search';

    const ALLOWED_EVENT_FILTER_VALUES = new Set([
        '',
        'black_swan',
        'tech_unlock',
        'patent_discovered',
        'world_event',
        'macro_change',
        'policy_resolved',
        'player_deal',
        'share_price_warning',
        'game_end'
    ]);

    function loadStoredFilter(): string {
        if (!browser || typeof localStorage === 'undefined') return '';
        try {
            const v = localStorage.getItem(STORAGE_FILTER);
            if (v === null || v === '') return '';
            if (ALLOWED_EVENT_FILTER_VALUES.has(v)) return v;
            return '';
        } catch {
            return '';
        }
    }

    function loadStoredSearch(): string {
        if (!browser || typeof localStorage === 'undefined') return '';
        try {
            return localStorage.getItem(STORAGE_SEARCH) ?? '';
        } catch {
            return '';
        }
    }

    let gameStateData = $derived($gameState);
    let macro = $derived($macroState);
    let events = $derived(gameStateData?.eventLog || []);

    let filterType = $state(loadStoredFilter());
    let searchQuery = $state(loadStoredSearch());

    $effect(() => {
        const ft = filterType;
        const sq = searchQuery;
        if (!browser) return;
        try {
            localStorage.setItem(STORAGE_FILTER, ft);
            localStorage.setItem(STORAGE_SEARCH, sq);
        } catch {
            // ignore quota / private mode
        }
    });

    const effectiveFilterType = $derived(filterType === '' ? null : filterType);
    let filteredEvents = $derived.by(() => {
        const log = gameStateData?.eventLog || [];
        const current = gameStateData?.currentDate;
        const currentDate = current instanceof Date ? current : (current ? new Date(current as string) : null);
        return log
            .slice()
            .sort((a: GameEvent, b: GameEvent) => {
                const ta =
                    a.timestamp instanceof Date ? a.timestamp.getTime() : new Date(a.timestamp as string).getTime();
                const tb =
                    b.timestamp instanceof Date ? b.timestamp.getTime() : new Date(b.timestamp as string).getTime();
                if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return tb - ta;
                return b.id.localeCompare(a.id);
            })
            .filter((event: GameEvent) => {
                if (effectiveFilterType && event.type !== effectiveFilterType) return false;
                if (currentDate && event.timestamp) {
                    const ts = event.timestamp instanceof Date ? event.timestamp : new Date(event.timestamp as string);
                    if (!isNaN(ts.getTime()) && ts.getTime() > currentDate.getTime()) return false;
                }
                const displayTitle = getGameEventLogTitle(event);
                const displayDesc = getGameEventLogDescription(event);
                if (searchQuery && !displayTitle.toLowerCase().includes(searchQuery.toLowerCase()) &&
                    !displayDesc.toLowerCase().includes(searchQuery.toLowerCase())) {
                    return false;
                }
                return true;
            });
    });

    function getEventTypeColor(event: GameEvent): string {
        if (event.type === 'black_swan') {
            return event.isGood === true ? 'bg-green-500' : 'bg-red-500';
        }
        switch (event.type) {
            case 'tech_unlock':
                return 'bg-purple-500';
            case 'patent_discovered':
                return 'bg-emerald-500';
            case 'world_event':
                return 'bg-orange-500';
            case 'policy_resolved':
                return 'bg-cyan-500';
            case 'player_deal':
                return 'bg-teal-500';
            case 'share_price_warning':
                return 'bg-amber-500';
            case 'company_bankrupt':
                return 'bg-red-600';
            case 'game_end':
                return 'bg-violet-600';
            case 'recurring_buy_year_summary':
            case 'recurring_buy_month_summary':
                return 'bg-sky-600';
            case 'recurring_buys_cancelled_bitcoin_standard':
                return 'bg-sky-700';
            default:
                return 'bg-gray-500';
        }
    }

    function getSeverityStars(severity?: number): string {
        if (!severity) return '';
        return '★'.repeat(severity);
    }

    /** Event timestamp for display. For tech_unlock, always use the event's timestamp (never current date). */
    function getEventDisplayTimestamp(event: GameEvent): Date | string {
        const ts = event.timestamp;
        if (!ts) return 'Date unknown';
        const tsDate = ts instanceof Date ? ts : new Date(ts as string);
        if (isNaN(tsDate.getTime())) return 'Date unknown';
        if (event.type === 'tech_unlock' || event.type === 'patent_discovered') {
            return tsDate;
        }
        const current = gameStateData?.currentDate;
        if (!current) return tsDate;
        const currentDate = current instanceof Date ? current : new Date(current as string);
        return tsDate.getTime() > currentDate.getTime() ? currentDate : tsDate;
    }
</script>

{#if gameStateData && macro}
    <div class="space-y-4">
        <div class="flex items-center justify-between">
            <h2 class="text-xl font-bold">Events Log</h2>
            <div class="text-xs text-gray-400">
                Total Events: {events.length}
            </div>
        </div>

        <!-- Filters -->
        <div class="game-panel p-4">
            <div class="flex gap-3 items-center">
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
                        <option value="">All Types</option>
                        <option value="black_swan">Black Swan</option>
                        <option value="tech_unlock">Tech Unlock</option>
                        <option value="patent_discovered">Patent Discovered</option>
                        <option value="world_event">World Event</option>
                        <option value="macro_change">Macro Changes</option>
                        <option value="policy_resolved">Policy Decisions</option>
                        <option value="player_deal">Deals</option>
                        <option value="share_price_warning">Stock Price Warnings</option>
                        <option value="game_end">Game End</option>
                    </select>
                </div>
            </div>
        </div>

        <!-- Events List -->
        <div class="space-y-1.5 max-h-[calc(100vh-300px)] overflow-y-auto">
            {#if filteredEvents.length > 0}
                {#each filteredEvents as event (event.id)}
                    {@const hoverImageSrc = getEventLogHoverImagePath(event)}
                    <EventLogImageHover imageUrl={hoverImageSrc}>
                        <div class="game-panel p-3 hover:bg-gray-800 transition-colors">
                            <div class="flex items-start gap-3">
                                <img
                                    src={getEventLogIconPath(event)}
                                    alt=""
                                    class="w-12 h-12 object-contain flex-shrink-0"
                                    width="48"
                                    height="48"
                                />
                                <div class="flex-1 min-w-0">
                                    <div class="flex items-center gap-2 mb-0.5">
                                        <h3 class="font-semibold text-base">{getGameEventLogTitle(event)}</h3>
                                        {#if event.severity}
                                            <span class="text-yellow-400 text-xs">{getSeverityStars(event.severity)}</span>
                                        {/if}
                                    </div>
                                    {#if event.type === 'policy_resolved'}
                                        {@const aftermath = getPolicyResolvedAftermathCardFields(
                                            event.data as Record<string, unknown> | undefined
                                        )}
                                        {#if aftermath}
                                            <PolicyAftermathCard aftermath={aftermath} variant="events" />
                                        {:else}
                                            <p class="text-gray-300 text-xs mb-1">{getGameEventLogDescription(event)}</p>
                                        {/if}
                                    {:else}
                                        <p
                                            class="text-gray-300 text-xs mb-1 {event.type === 'recurring_buy_year_summary' ||
                                            event.type === 'recurring_buy_month_summary'
                                                ? 'whitespace-pre-line'
                                                : ''}"
                                        >{getGameEventLogDescription(event)}</p>
                                    {/if}
                                    <div class="flex items-center gap-3 text-xs text-gray-500">
                                        <span>{formatGameDate(getEventDisplayTimestamp(event))}</span>
                                        <span class="capitalize">{event.type.replace('_', ' ')}</span>
                                        {#if event.companyName}
                                            <span>• {event.companyName}</span>
                                        {/if}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </EventLogImageHover>
                {/each}
            {/if}
            {#if filteredEvents.length === 0}
                <div class="game-panel p-4 text-center text-gray-400 text-sm">
                    No events found
                </div>
            {/if}
        </div>
    </div>
{/if}
{#if !gameStateData || !macro}
    <div class="game-panel p-4">
        <div class="text-center text-gray-400">Loading events...</div>
    </div>
{/if}

