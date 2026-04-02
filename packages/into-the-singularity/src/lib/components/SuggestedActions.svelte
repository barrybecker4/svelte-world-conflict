<script lang="ts">
    import type { OnboardingProgress } from '$lib/client/feedback/onboardingProgress';

    type PageId =
        | 'dashboard'
        | 'company'
        | 'allocate'
        | 'workforce'
        | 'research'
        | 'markets'
        | 'world'
        | 'map'
        | 'events';

    interface Props {
        progress: OnboardingProgress;
        hasPolicyVotePending: boolean;
        /** True when this player must still vote (vs waiting on others / view-only). */
        policyNeedsYourVote?: boolean;
        /** Unresolved policy row exists to open in the modal (vote or read-only). */
        policyModalAvailable?: boolean;
        hasBlackSwanPending: boolean;
        currentPage: PageId;
        tickCount: number;
        onNavigate: (page: PageId) => void;
        onOpenPolicyModal?: () => void | Promise<void>;
    }

    let {
        progress,
        hasPolicyVotePending,
        policyNeedsYourVote = false,
        policyModalAvailable = false,
        hasBlackSwanPending,
        currentPage,
        tickCount,
        onNavigate,
        onOpenPolicyModal
    }: Props = $props();

    const hasSeenFirstTick = $derived(progress.hasSeenFirstTick || tickCount > 0);

    interface ActionItem {
        id: string;
        label: string;
        done: boolean;
        suggested: boolean;
        page?: PageId;
        /** Open policy modal instead of navigating */
        openPolicyModal?: boolean;
    }

    const items = $derived.by((): ActionItem[] => {
        const list: ActionItem[] = [];

        list.push({
            id: 'budget',
            label: progress.hasSetFirstBudget ? 'Allocate budget' : 'Set your first budget',
            done: false,
            suggested: true,
            page: 'allocate'
        });

        list.push({
            id: 'first_tick',
            label: 'See your first tick',
            done: hasSeenFirstTick,
            suggested: progress.hasSetFirstBudget && !hasSeenFirstTick,
            page: undefined
        });

        if (hasPolicyVotePending) {
            list.push({
                id: 'policy_vote',
                label: policyNeedsYourVote
                    ? 'Vote on policy'
                    : 'View policy (waiting on other players)',
                done: false,
                suggested: true,
                page: undefined,
                openPolicyModal: true
            });
        }

        if (hasBlackSwanPending) {
            list.push({
                id: 'black_swan',
                label: 'React to black swan event',
                done: false,
                suggested: true,
                page: 'events'
            });
        }

        list.push({
            id: 'buy_assets',
            label: 'Buy assets on Markets',
            done: false,
            suggested: true,
            page: 'markets'
        });

        return list;
    });

    const visibleItems = $derived(
        items.filter((i) => {
            if (i.id === 'first_tick') return !i.done;
            return true;
        })
    );

    const hasAnySuggested = $derived(visibleItems.some((i) => i.suggested));
</script>

{#if visibleItems.length > 0 && hasAnySuggested}
    <div class="suggested-actions" role="region" aria-label="Suggested actions">
        <div class="suggested-actions-title">Suggested actions</div>
        <ul class="suggested-actions-list">
            {#each visibleItems as item (item.id)}
                <li class="suggested-actions-item" data-done={item.done} data-suggested={item.suggested}>
                    {#if item.done}
                        <span class="suggested-actions-check" aria-hidden="true">&#10003;</span>
                    {/if}
                    <span class="suggested-actions-label">{item.label}</span>
                    {#if item.suggested && item.openPolicyModal && policyModalAvailable && onOpenPolicyModal}
                        <button
                            type="button"
                            class="suggested-actions-go"
                            onclick={() => onOpenPolicyModal()}
                        >
                            Go
                        </button>
                    {:else if item.suggested && item.page && item.page !== currentPage}
                        <button
                            type="button"
                            class="suggested-actions-go"
                            onclick={() => onNavigate(item.page!)}
                        >
                            Go
                        </button>
                    {/if}
                </li>
            {/each}
        </ul>
    </div>
{/if}

<style>
    .suggested-actions {
        margin-bottom: 0.75rem;
        padding: 0.5rem 0.75rem;
        background: rgba(30, 41, 59, 0.6);
        border: 1px solid rgba(71, 85, 105, 0.5);
        border-radius: 8px;
        max-width: 100%;
    }

    .suggested-actions-title {
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #94a3b8;
        margin-bottom: 0.35rem;
    }

    .suggested-actions-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem 1rem;
    }

    .suggested-actions-item {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        font-size: 0.875rem;
        color: #cbd5e1;
    }

    .suggested-actions-item[data-done='true'] .suggested-actions-label {
        color: #94a3b8;
    }

    .suggested-actions-check {
        color: #22c55e;
        font-weight: bold;
    }

    .suggested-actions-go {
        padding: 0.15rem 0.5rem;
        font-size: 0.75rem;
        border-radius: 4px;
        border: 1px solid rgba(59, 130, 246, 0.6);
        background: rgba(59, 130, 246, 0.2);
        color: #93c5fd;
        cursor: pointer;
    }

    .suggested-actions-go:hover {
        background: rgba(59, 130, 246, 0.35);
    }
</style>
