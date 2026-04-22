<script lang="ts">
    import type { Company } from '$lib/game/types';
    import { AI_STANCE_LABELS, normalizeAiStance } from '$lib/game/constants';
    import { getAiDifficultyDisplayValue } from '$lib/game/ai/shared/aiDifficultyDisplay';

    interface Props {
        allCompanies: Company[];
        selectedCompanyId: string | null;
        playerId: string | null;
        playerIsAIMap: Map<string, boolean>;
        winnerCompanyId?: string;
        onSelect: (companyId: string) => void;
    }

    let { allCompanies, selectedCompanyId, playerId, playerIsAIMap, winnerCompanyId, onSelect }: Props = $props();
</script>

{#if allCompanies.length > 1}
    <div class="game-panel p-4 shrink-0">
        <div class="flex flex-wrap gap-2 border-b border-gray-700 pb-2">
            {#each allCompanies as comp}
                <button
                    type="button"
                    class="cursor-pointer px-4 py-2 text-sm font-medium border-b-2 transition-colors text-left {selectedCompanyId === comp.id
                        ? 'border-blue-500 text-blue-400'
                        : 'border-transparent text-gray-400 hover:text-gray-300'}"
                    onclick={() => onSelect(comp.id)}
                >
                    <span class="inline-flex flex-wrap items-center gap-x-1">
                        {#if winnerCompanyId && comp.id === winnerCompanyId}
                            <span class="mr-1">🏆</span>
                        {:else if playerIsAIMap.get(comp.founderId)}
                            <span class="mr-1">🤖</span>
                        {:else}
                            <span class="mr-1">👤</span>
                        {/if}
                        <span class={comp.status === 'bankrupt' ? 'line-through' : ''}>{comp.name}</span>
                        {#if comp.founderId === playerId}
                            <span class="ml-2 text-xs text-gray-500">(You)</span>
                        {/if}
                    </span>
                    {#if comp.isAI}
                        <span class="mt-0.5 block text-[10px] font-normal leading-tight text-gray-500">
                            {AI_STANCE_LABELS[normalizeAiStance(comp.aiStance)]}
                            {#if comp.aiDifficulty}
                                <span class="text-gray-600"> · {getAiDifficultyDisplayValue(comp)}</span>
                            {/if}
                        </span>
                    {/if}
                </button>
            {/each}
        </div>
    </div>
{:else if allCompanies.length === 1}
    <div class="game-panel p-4">
        <div class="text-sm text-gray-400">
            Showing:
            {#if winnerCompanyId && allCompanies[0].id === winnerCompanyId}
                <span class="mr-1">🏆</span>
            {:else if playerIsAIMap.get(allCompanies[0].founderId)}
                <span class="mr-1">🤖</span>
            {:else}
                <span class="mr-1">👤</span>
            {/if}
            <span class="text-white font-medium {allCompanies[0].status === 'bankrupt' ? 'line-through' : ''}">{allCompanies[0].name}</span>
            {#if allCompanies[0].isAI}
                <span class="ml-2 text-xs text-gray-500">
                    {AI_STANCE_LABELS[normalizeAiStance(allCompanies[0].aiStance)]}
                    {#if allCompanies[0].aiDifficulty}
                        <span class="text-gray-600"> · {getAiDifficultyDisplayValue(allCompanies[0])}</span>
                    {/if}
                </span>
            {/if}
        </div>
    </div>
{/if}
