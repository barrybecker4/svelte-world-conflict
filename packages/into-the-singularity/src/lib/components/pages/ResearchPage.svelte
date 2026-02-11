<script lang="ts">
    import { get } from 'svelte/store';
    import { page } from '$app/stores';
    import { gameState, currentCompany, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import TechTreeVisualization from '../TechTreeVisualization.svelte';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';
    import { getMilestone } from '$lib/game/techTree/techTreeMilestones';
    import { getPatent } from '$lib/game/patents/patents';

    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let mode = $derived($currencyMode);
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
            const res = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'rd_focus', playerId, data: { milestoneId } })
            });
            if (!res.ok) {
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
</script>

{#if company && macro}
    <div class="flex flex-col h-full">
        <div class="flex-shrink-0 mb-6">
            <div class="flex items-center justify-between mb-6">
                <h2 class="text-2xl font-bold">Research & Development</h2>
                {#if focusSuccessMessage}
                    <div class="text-green-400 text-sm">{focusSuccessMessage}</div>
                {/if}
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <div class="game-panel p-6">
                    <h3 class="text-xl font-semibold mb-4">R&D Status</h3>
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <div class="text-sm text-gray-400">Cumulative R&D Spend</div>
                            <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(company.techState.cumulativeRDSpend)} /></div>
                        </div>
                        <div>
                            <div class="text-sm text-gray-400">R&D Efficiency</div>
                            <div class="text-lg font-semibold">{(company.techState.rdEfficiency * 100).toFixed(0)}%</div>
                        </div>
                        <div>
                            <div class="text-sm text-gray-400">Current Focus</div>
                            <div class="text-lg font-semibold">{company.techState.rdFocus ? getFocusDisplayName(company.techState.rdFocus) : 'None'}</div>
                        </div>
                        <div>
                            <div class="text-sm text-gray-400">Unlocked Milestones</div>
                            <div class="text-lg font-semibold">{company.techState.unlockedMilestones.length}</div>
                        </div>
                        <div>
                            <div class="text-sm text-gray-400">Unlocked Patents</div>
                            <div class="text-lg font-semibold">{(company.techState.unlockedPatents ?? []).length}</div>
                        </div>
                    </div>
                </div>

                <div class="game-panel p-6">
                    <h3 class="text-xl font-semibold mb-4">Global Tech Progress</h3>
                    <div class="text-gray-400">
                        <div>Global Milestones Achieved: {macro.achievedMilestones.length}</div>
                        <div class="mt-2 text-sm">
                            {#if macro.achievedMilestones.length > 0}
                                Recent: {macro.achievedMilestones.slice(-3).map(id => getMilestone(id)?.name ?? id).join(', ')}
                            {:else}
                                No milestones achieved yet
                            {/if}
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="game-panel p-6 flex-1 flex flex-col min-h-0">
            <h3 class="text-xl font-semibold mb-4 flex-shrink-0">Tech Tree</h3>
            <div class="flex-1 min-h-0">
                {#if company && macro}
                    <TechTreeVisualization {company} {macro} onSetRDFocus={gameId && playerId ? setRDFocus : undefined} />
                {/if}
            </div>
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading research data...</div>
    </div>
{/if}
