<script lang="ts">
    import type { Company } from '#lib/game/types.js';
    import { AI_STANCE_LABELS, normalizeAiStance } from '#lib/game/constants/index.js';
    import { getAiDifficultyDisplayValue } from '#lib/game/ai/shared/aiDifficultyDisplay.js';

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
    <div class="game-panel shrink-0 p-4">
        <div class="flex flex-wrap gap-1 border-b border-gray-700 pb-2 sm:gap-2">
            {#each allCompanies as comp}
                <button
                    type="button"
                    class="max-w-full cursor-pointer border-b-2 px-2 py-1 text-left text-xs font-medium transition-colors sm:px-4 sm:py-2 sm:text-sm {selectedCompanyId ===
                    comp.id
                        ? 'border-blue-500 text-blue-400'
                        : 'border-transparent text-gray-400 hover:text-gray-300'}"
                    onclick={() => onSelect(comp.id)}
                    title={comp.name}
                >
                    <span class="inline-flex max-w-full items-center gap-x-1">
                        {#if winnerCompanyId && comp.id === winnerCompanyId}
                            <span class="mr-1 hidden sm:inline">🏆</span>
                        {:else if playerIsAIMap.get(comp.founderId)}
                            <span class="mr-1 hidden sm:inline">🤖</span>
                        {:else}
                            <span class="mr-1 hidden sm:inline">👤</span>
                        {/if}
                        <span
                            class="max-w-[8rem] truncate sm:max-w-none {comp.status === 'bankrupt'
                                ? 'line-through'
                                : ''}">{comp.name}</span
                        >
                        {#if comp.founderId === playerId}
                            <span class="ml-1 text-[10px] text-gray-500 sm:ml-2 sm:text-xs">(You)</span>
                        {/if}
                    </span>
                    {#if comp.isAI}
                        <span
                            class="mt-0.5 hidden text-[10px] leading-tight font-normal text-gray-500 sm:block {selectedCompanyId ===
                            comp.id
                                ? 'max-sm:block'
                                : ''}"
                        >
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
                <span class="mr-1 hidden sm:inline">🏆</span>
            {:else if playerIsAIMap.get(allCompanies[0].founderId)}
                <span class="mr-1 hidden sm:inline">🤖</span>
            {:else}
                <span class="mr-1 hidden sm:inline">👤</span>
            {/if}
            <span class="font-medium text-white {allCompanies[0].status === 'bankrupt' ? 'line-through' : ''}"
                >{allCompanies[0].name}</span
            >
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
