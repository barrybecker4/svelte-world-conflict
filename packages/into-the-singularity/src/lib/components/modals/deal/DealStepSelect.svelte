<script lang="ts">
    import { Button, CurrencyAmount } from 'shared-ui';
    import type { Company } from '#lib/game/types.js';
    import { INDUSTRIES } from '#lib/game/constants/index.js';

    interface Props {
        otherCompanies: Company[];
        formatCurrency: (amount: number | null | undefined) => string;
        onSelectTarget: (company: Company) => void;
        onBack: () => void;
        isListStep: boolean;
    }

    let { otherCompanies, formatCurrency, onSelectTarget, onBack, isListStep }: Props = $props();
</script>

<div class="deal-step">
    <p class="mb-3 text-gray-400">Select a company to deal with</p>
    <div class="company-list-scroll">
        {#each otherCompanies as company}
            <button type="button" class="company-select-btn" onclick={() => onSelectTarget(company)}>
                <span class="company-select-name"
                    >{INDUSTRIES[company.industry]?.name ?? company.industry} – {company.name}</span
                >
                <span class="company-select-valuation">
                    <CurrencyAmount value={formatCurrency(company.valuation)} scaleAmount={company.valuation} />
                </span>
            </button>
        {/each}
    </div>
    <div class="mt-4 flex gap-2">
        <Button onclick={onBack}>Back</Button>
    </div>
</div>
