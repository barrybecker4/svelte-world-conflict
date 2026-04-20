<script lang="ts">
    import { get } from 'svelte/store';
    import { page } from '$app/stores';
    import { gameState, currentCompany, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import TechTreeVisualization from '../TechTreeVisualization.svelte';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import { CurrencyAmount } from 'shared-ui';
    import { getMilestone } from '$lib/game/techTree/techTreeMilestones';
    import { getPatent, type Patent } from '$lib/game/patents/patents';
    import { INDUSTRIES } from '$lib/game/constants';
    import { TECH_CATEGORIES } from '$lib/game/techTree/techTreeMilestonesTypes';
    import { formatMultiplierCompactValue } from '$lib/game/macro/multiplierFeedback';

    let company = $derived($currentCompany);

    const unlockedPatentDetails = $derived(
        (company?.techState.unlockedPatents ?? [])
            .map((id) => getPatent(id))
            .filter((p): p is Patent => p != null)
    );
    let macro = $derived($macroState);
    let gameStateSnapshot = $derived($gameState);
    let mode = $derived($currencyMode);
    const techMultiplierRows = $derived(
        TECH_CATEGORIES.map((category) => ({
            category,
            label: category.toUpperCase(),
            value: macro?.techProgressMultiplier?.[category] ?? 1
        }))
    );
    let gameId = $derived($page.params.gameId);
    let playerId = $derived.by(() => {
        if (typeof window === 'undefined' || !gameId) return null;
        return loadGameCreator(gameId)?.playerId ?? company?.founderId ?? null;
    });

    let isSettingRdFocus = $state(false);
    let focusSuccessMessage = $state<string | null>(null);

    function getFocusDisplayName(milestoneId: string): string {
        return getMilestone(milestoneId)?.name ?? getPatent(milestoneId)?.name ?? milestoneId;
    }

    async function setRDFocus(milestoneId: string) {
        if (!gameId || !playerId || isSettingRdFocus || !company) return;
        isSettingRdFocus = true;

        const prevFocus = company.techState.rdFocus;
        const displayName = getFocusDisplayName(milestoneId);

        const state = get(gameState);
        if (state) {
            const myCompany = Array.from(state.companies.values()).find((c) => c.founderId === playerId);
            if (myCompany) {
                myCompany.techState.rdFocus = milestoneId;
                gameState.set(state);
                currentCompany.set(myCompany);
            }
        }

        focusSuccessMessage = `Focus set to ${displayName}`;
        setTimeout(() => (focusSuccessMessage = null), 3000);

        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'rd_focus', playerId, data: { milestoneId } })
            });
            if (!response.ok) {
                if (state) {
                    const myCompany = Array.from(state.companies.values()).find((c) => c.founderId === playerId);
                    if (myCompany) myCompany.techState.rdFocus = prevFocus;
                    gameState.set(state);
                    currentCompany.set(myCompany ?? company);
                }
                focusSuccessMessage = null;
                throw new Error('Failed to set R&D focus');
            }
        } finally {
            isSettingRdFocus = false;
        }
    }

    // Reactive currency formatter - updates when mode changes
    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));
    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const currencyScaleMode = $derived(isBitcoinStandard ? ('compact' as const) : ('usdFiat' as const));
</script>

{#if company && macro}
    <div class="flex h-full min-h-0 flex-col">
        <div class="flex-shrink-0 mb-4">
            <div class="flex items-center justify-between mb-4">
                <h2 class="text-xl font-bold">Research & Development</h2>
                {#if focusSuccessMessage}
                    <div class="text-green-400 text-xs">{focusSuccessMessage}</div>
                {/if}
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
                <div class="game-panel p-4">
                    <h3 class="text-lg font-semibold mb-2">R&D Status</h3>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <div class="text-xs text-gray-400">Cumulative R&D Spend</div>
                            <div class="text-base font-semibold">
                                <CurrencyAmount
                                    value={formatCurrency(company.techState.cumulativeRDSpend)}
                                    scaleAmount={company.techState.cumulativeRDSpend}
                                    scaleTooltipMode={currencyScaleMode}
                                />
                            </div>
                        </div>
                        <div>
                            <div class="text-xs text-gray-400">R&D Efficiency</div>
                            <div class="text-base font-semibold">{(company.techState.rdEfficiency * 100).toFixed(0)}%</div>
                        </div>
                        <div>
                            <div class="text-xs text-gray-400">Current Focus</div>
                            <div class="text-base font-semibold">{company.techState.rdFocus ? getFocusDisplayName(company.techState.rdFocus) : 'None'}</div>
                        </div>
                        <div>
                            <div class="text-xs text-gray-400">Unlocked Milestones</div>
                            <div class="text-base font-semibold">{company.techState.unlockedMilestones.length}</div>
                        </div>
                        <div>
                            <div class="text-xs text-gray-400">Unlocked Patents</div>
                            <div class="text-base font-semibold">{unlockedPatentDetails.length}</div>
                        </div>
                    </div>
                </div>

                <div class="game-panel p-4 flex flex-col min-h-0">
                    <h3 class="text-lg font-semibold mb-2 flex-shrink-0">Unlocked Patents</h3>
                    {#if unlockedPatentDetails.length > 0}
                        <ul class="space-y-3 min-h-0 overflow-y-auto max-h-[16rem]" role="list">
                            {#each unlockedPatentDetails as patent}
                                <li class="border-b border-gray-700 pb-3 last:border-0 last:pb-0">
                                    <div class="flex flex-wrap items-baseline gap-x-2">
                                        <span class="text-sm font-medium">{patent.name}</span>
                                        <span class="text-xs text-gray-500">Strength: {patent.strength}</span>
                                    </div>
                                    <div class="text-xs text-gray-400 mt-0.5">{patent.description}</div>
                                    {#if patent.licenseeIndustries.length > 0}
                                        {@const industryNames = patent.licenseeIndustries.map((ind) => INDUSTRIES[ind]?.name ?? ind)}
                                        <div class="flex flex-wrap items-baseline gap-x-1 mt-1 text-xs">
                                            <span class="text-gray-500 shrink-0">License appeal:</span>
                                            <span class="text-gray-300">{industryNames.join(', ')}</span>
                                        </div>
                                    {/if}
                                </li>
                            {/each}
                        </ul>
                    {/if}
                    {#if unlockedPatentDetails.length === 0}
                        <p class="text-gray-400 text-xs">No patents unlocked yet. R&D spending advances your next industry patent.</p>
                    {/if}
                </div>

                <div class="game-panel p-4">
                    <h3 class="text-lg font-semibold mb-2">Tech Progress Multipliers</h3>
                    <div class="space-y-1 text-xs">
                        <div class="flex items-center justify-between border-b border-gray-800 pb-1 mb-1">
                            <span class="text-gray-400">Global</span>
                            <span class="font-semibold text-cyan-300">
                                {formatMultiplierCompactValue(macro.globalTechProgressPolicyMultiplier ?? 1)}
                            </span>
                        </div>
                        {#each techMultiplierRows as row}
                            <div class="flex items-center justify-between">
                                <span class="text-gray-400">{row.label}</span>
                                <span class="font-semibold">{formatMultiplierCompactValue(row.value)}</span>
                            </div>
                        {/each}
                    </div>
                </div>

            </div>
        </div>

        <div class="game-panel flex min-h-[16rem] flex-1 flex-col p-4 sm:min-h-[18rem] lg:min-h-[22rem]">
            <div class="flex min-h-0 flex-1 flex-col">
                {#if company && macro}
                    <TechTreeVisualization
                        {company}
                        {macro}
                        gameTechMilestones={gameStateSnapshot?.techMilestones}
                        gameDate={gameStateSnapshot?.currentDate}
                        simulationDayIndex={gameStateSnapshot?.tickCount ?? 0}
                        onSetRDFocus={gameId && playerId ? setRDFocus : undefined}
                    />
                {/if}
            </div>
        </div>
    </div>
{/if}
{#if !company || !macro}
    <div class="game-panel p-4">
        <div class="text-center text-gray-400">Loading research data...</div>
    </div>
{/if}
