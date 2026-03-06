<script lang="ts">
    import { Button } from 'shared-ui';
    import type { GameState, Proposal } from '$lib/game/types';
    import { PROPOSAL_TYPE_LABELS } from '$lib/game/constants/dealConstants';

    interface Props {
        pendingToMe: Proposal[];
        pendingFromMe: Proposal[];
        gameState: GameState | null;
        onOpenView: (proposal: Proposal) => void;
        onStartNewDeal: () => void;
    }

    let { pendingToMe, pendingFromMe, gameState, onOpenView, onStartNewDeal }: Props = $props();

    function companyNameFor(companyId: string): string {
        const companies = gameState?.companies;
        if (!companies) return companyId;
        const company = companies.get(companyId);
        return company?.name ?? companyId;
    }
</script>

<div class="deal-list">
    {#if pendingToMe.length > 0}
        <p class="text-sm text-gray-400 mb-2">Incoming</p>
        <ul class="space-y-2 mb-4">
            {#each pendingToMe as proposal}
                {@const name = companyNameFor(proposal.fromCompanyId)}
                <li>
                    <button
                        type="button"
                        class="deal-row"
                        onclick={() => onOpenView(proposal)}
                    >
                        <span>{name}</span>
                        <span class="text-gray-400 text-sm">{PROPOSAL_TYPE_LABELS[proposal.type]}</span>
                    </button>
                </li>
            {/each}
        </ul>
    {/if}
    {#if pendingFromMe.length > 0}
        <p class="text-sm text-gray-400 mb-2">Outgoing</p>
        <ul class="space-y-2 mb-4">
            {#each pendingFromMe as proposal}
                {@const name = companyNameFor(proposal.toCompanyId)}
                <li>
                    <div class="deal-row static">
                        <span>{name}</span>
                        <span class="text-gray-400 text-sm">{PROPOSAL_TYPE_LABELS[proposal.type]}</span>
                    </div>
                </li>
            {/each}
        </ul>
    {/if}
    <Button onclick={onStartNewDeal}>Propose new deal</Button>
</div>
