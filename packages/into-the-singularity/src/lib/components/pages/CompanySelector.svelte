<script lang="ts">
    import type { Company } from '$lib/game/types';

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
                    class="cursor-pointer px-4 py-2 text-sm font-medium border-b-2 transition-colors {selectedCompanyId === comp.id
                        ? 'border-blue-500 text-blue-400'
                        : 'border-transparent text-gray-400 hover:text-gray-300'}"
                    onclick={() => onSelect(comp.id)}
                >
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
        </div>
    </div>
{/if}
