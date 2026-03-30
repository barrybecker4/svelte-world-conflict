<script lang="ts">
    import { Button } from 'shared-ui';
    import type { ProposalType } from '$lib/game/types';
    import { PROPOSAL_TYPE_LABELS } from '$lib/game/constants/dealConstants';

    interface Props {
        onSelectType: (type: ProposalType) => void;
        onBack: () => void;
    }

    let { onSelectType, onBack }: Props = $props();

    const typeEntries = $derived(
        (Object.entries(PROPOSAL_TYPE_LABELS) as [ProposalType, string][]).filter(([type]) => type !== 'trade')
    );
</script>

<div class="deal-step">
    <p class="text-gray-400 mb-3">Deal type</p>
    <div class="grid gap-2">
        {#each typeEntries as [type, label]}
            <button
                type="button"
                class="company-select-btn"
                onclick={() => onSelectType(type)}
            >
                {label}
            </button>
        {/each}
    </div>
    <div class="mt-4 flex gap-2">
        <Button onclick={onBack}>Back</Button>
    </div>
</div>
