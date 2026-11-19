<script lang="ts">
    import { Button } from 'shared-ui';
    import type { GameState, Proposal } from '#lib/game/types.js';
    import { PROPOSAL_TYPE_LABELS } from '#lib/game/constants/dealConstants.js';
    import { formatPolicyCountdown } from '#lib/composables/policy/policyBanner.js';

    interface Props {
        pendingToMe: Proposal[];
        pendingFromMe: Proposal[];
        gameState: GameState | null;
        onOpenView: (proposal: Proposal) => void;
        onStartNewDeal: () => void;
    }

    let { pendingToMe, pendingFromMe, gameState, onOpenView, onStartNewDeal }: Props = $props();

    let countdownNow = $state(Date.now());
    $effect(() => {
        const id = setInterval(() => {
            countdownNow = Date.now();
        }, 1000);
        return () => clearInterval(id);
    });

    function companyNameFor(companyId: string): string {
        const companies = gameState?.companies;
        if (!companies) return companyId;
        const company = companies.get(companyId);
        return company?.name ?? companyId;
    }

    function respondCountdown(proposal: Proposal): string | null {
        return formatPolicyCountdown(proposal.respondDeadlineAt, countdownNow);
    }
</script>

<div class="deal-list">
    {#if pendingToMe.length > 0}
        <p class="mb-2 text-sm text-gray-400">Incoming</p>
        <ul class="mb-4 space-y-2">
            {#each pendingToMe as proposal}
                {@const name = companyNameFor(proposal.fromCompanyId)}
                {@const countdown = respondCountdown(proposal)}
                <li>
                    <button type="button" class="deal-row" onclick={() => onOpenView(proposal)}>
                        <span>{name}</span>
                        <span class="text-sm text-gray-400">
                            {PROPOSAL_TYPE_LABELS[proposal.type]}
                            {#if countdown}
                                · <span class="font-mono tabular-nums text-cyan-300">{countdown}</span>
                            {/if}
                        </span>
                    </button>
                </li>
            {/each}
        </ul>
    {/if}
    {#if pendingFromMe.length > 0}
        <p class="mb-2 text-sm text-gray-400">Outgoing</p>
        <ul class="mb-4 space-y-2">
            {#each pendingFromMe as proposal}
                {@const name = companyNameFor(proposal.toCompanyId)}
                {@const countdown = respondCountdown(proposal)}
                <li>
                    <div class="deal-row static">
                        <span>{name}</span>
                        <span class="text-sm text-gray-400">
                            {PROPOSAL_TYPE_LABELS[proposal.type]}
                            {#if countdown}
                                · <span class="font-mono tabular-nums text-cyan-300">{countdown}</span>
                            {/if}
                        </span>
                    </div>
                </li>
            {/each}
        </ul>
    {/if}
    <Button onclick={onStartNewDeal}>Propose new deal</Button>
</div>
