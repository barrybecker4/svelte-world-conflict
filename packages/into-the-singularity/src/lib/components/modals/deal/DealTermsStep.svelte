<script lang="ts">
    import { Button } from 'shared-ui';
    import { CashAmountSlider } from 'shared-ui';
    import type { Company, MacroState, ProposalTerms, ProposalType } from '$lib/game/types';
    import { calculateValuation, suggestedLicensableValue, suggestedBusinessUnitValue } from '$lib/game/company/formulas';
    import { SHARES_OUTSTANDING } from '$lib/game/constants/gameConstants';
    import { licensableName, getLicensables } from '$lib/game/deal/dealLicensableUtils';
    import LicensableCheckboxes from '../LicensableCheckboxes.svelte';
    import CrossLicensePanel from './CrossLicensePanel.svelte';
    import {
        getCrossLicenseFeeFromInitiator,
        getCrossLicenseFeeFromRecipient,
        getSuggestedLicensableTotal
    } from '$lib/client/deal/dealModalTermsUtils';

    interface Props {
        terms: ProposalTerms;
        selectedType: ProposalType;
        company: Company | null;
        selectedTargetCompany: Company | null;
        macro: MacroState | null;
        formatCurrency: (amount: number | null | undefined) => string;
        error: string | null;
        isCountering: boolean;
        isSubmitting: boolean;
        suggestedStakeValue: number;
        onToggleLicenseList: (
            key: 'licensesFromInitiator' | 'licensesFromRecipient',
            id: string,
            checked: boolean
        ) => void;
        onBack: () => void;
        onSendProposal: () => void;
        onSendCounter: () => void;
    }

    let {
        terms = $bindable(),
        selectedType,
        company,
        selectedTargetCompany,
        macro,
        formatCurrency,
        error,
        isCountering,
        isSubmitting,
        suggestedStakeValue,
        onToggleLicenseList,
        onBack,
        onSendProposal,
        onSendCounter
    }: Props = $props();

    const dealCurrencyScaleMode = $derived(
        macro?.monetaryStandard === 'bitcoin' ? ('compact' as const) : ('usdFiat' as const)
    );

    const acquisitionExtendMax = $derived(
        selectedTargetCompany && macro
            ? Math.max(
                  2 * calculateValuation(selectedTargetCompany, macro),
                  terms.acquisitionPrice ?? 0
              )
            : Math.max(0, terms.acquisitionPrice ?? 0)
    );

    const stakeSharesCap = $derived(
        selectedTargetCompany ? (selectedTargetCompany.sharesOutstanding ?? SHARES_OUTSTANDING) : SHARES_OUTSTANDING
    );
    /** Largest multiple of 10 not above cap; at least 10 when cap >= 10. */
    const stakeSliderMaxRounded = $derived(
        stakeSharesCap >= 10 ? Math.max(10, Math.floor(stakeSharesCap / 10) * 10) : Math.max(1, stakeSharesCap)
    );
    const stakeSliderMin = $derived(stakeSharesCap >= 10 ? 10 : 1);
    const stakeSliderStep = $derived(stakeSharesCap >= 10 ? 10 : 1);

    function clampStakeSharesForSlider(n: number): number {
        const cap = stakeSharesCap;
        if (cap < 10) {
            const hi = Math.max(1, cap);
            return Math.min(hi, Math.max(1, Math.round(n)));
        }
        const maxS = Math.floor(cap / 10) * 10;
        let v = Math.round(n / 10) * 10;
        v = Math.min(maxS, Math.max(10, v));
        return v;
    }

    $effect(() => {
        if (selectedType !== 'stake_purchase' || !selectedTargetCompany) return;
        if (terms.sharesRequested == null) {
            terms = { ...terms, sharesRequested: stakeSharesCap >= 10 ? 10 : Math.max(1, stakeSharesCap) };
            return;
        }
        const snapped = clampStakeSharesForSlider(terms.sharesRequested);
        if (snapped !== terms.sharesRequested) {
            terms = { ...terms, sharesRequested: snapped };
        }
    });

    function onStakeSharesInput(event: Event) {
        const raw = parseInt((event.target as HTMLInputElement).value, 10);
        const v = Number.isFinite(raw) ? raw : stakeSliderMin;
        const clamped = Math.min(stakeSliderMaxRounded, Math.max(stakeSliderMin, v));
        terms = { ...terms, sharesRequested: clamped };
    }
</script>

<div class="deal-step">
    {#if error}
        <p class="text-red-400 text-sm mb-2">{error}</p>
    {/if}
    {#if selectedType === 'acquisition'}
        <p class="text-gray-400 mb-2">Acquire {selectedTargetCompany?.name}</p>
        {#if selectedTargetCompany && macro}
            <p class="text-xs text-gray-500 mb-2">
                Suggested value: {formatCurrency(calculateValuation(selectedTargetCompany, macro))}
            </p>
        {/if}
        {#if company}
            <div class="mb-2">
                <CashAmountSlider
                    id="deal-acquisition-price"
                    label="Price"
                    cashBalance={company.cash}
                    value={terms.acquisitionPrice ?? 0}
                    onValueChange={(v) => (terms = { ...terms, acquisitionPrice: v })}
                    {formatCurrency}
                    scaleTooltipMode={dealCurrencyScaleMode}
                    extendMaxTo={acquisitionExtendMax > 0 ? acquisitionExtendMax : undefined}
                />
            </div>
        {/if}
        <div class="mb-2">
            <div class="flex justify-between mb-2">
                <label for="deal-acquisition-stock-vs-cash" class="text-sm">Stock vs cash</label>
                <span class="text-sm font-medium tabular-nums">
                    {Math.round((terms.stockVsCash ?? 0) * 100)}% stock / {Math.round(
                        (1 - (terms.stockVsCash ?? 0)) * 100
                    )}% cash
                </span>
            </div>
            <input
                id="deal-acquisition-stock-vs-cash"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={terms.stockVsCash ?? 0}
                oninput={(e) => {
                    const raw = parseFloat((e.target as HTMLInputElement).value);
                    const v = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
                    terms = { ...terms, stockVsCash: v };
                }}
                class="cash-slider"
            />
            <p class="text-xs text-gray-500 mt-1">0 = all cash, 1 = all stock</p>
        </div>
    {:else if selectedType === 'stake_purchase'}
        <p class="text-gray-400 mb-2">Buy shares in {selectedTargetCompany?.name}</p>
        {#if selectedTargetCompany && (terms.sharesRequested ?? 0) > 0}
            <p class="text-xs text-gray-500 mb-2">
                Fair value for {terms.sharesRequested} shares: {formatCurrency(suggestedStakeValue)}
            </p>
        {/if}
        {#if selectedTargetCompany}
            <div class="mb-2">
                <div class="flex justify-between mb-2">
                    <label for="deal-stake-shares" class="text-sm">Shares</label>
                    <span class="text-sm font-medium tabular-nums">{terms.sharesRequested ?? stakeSliderMin}</span>
                </div>
                <input
                    id="deal-stake-shares"
                    type="range"
                    min={stakeSliderMin}
                    max={stakeSliderMaxRounded}
                    step={stakeSliderStep}
                    value={terms.sharesRequested ?? stakeSliderMin}
                    oninput={onStakeSharesInput}
                    class="cash-slider"
                />
                <p class="text-xs text-gray-500 mt-1">
                    {stakeSliderMin.toLocaleString()} to {stakeSliderMaxRounded.toLocaleString()} shares
                </p>
            </div>
        {/if}
        {#if company && (terms.sharesRequested ?? 0) > 0}
            <div class="mb-2">
                <CashAmountSlider
                    id="deal-stake-total"
                    label="Total offer"
                    cashBalance={company.cash}
                    value={(terms.sharesRequested ?? stakeSliderMin) * (terms.pricePerShare ?? 0)}
                    onValueChange={(v) =>
                        (terms = {
                            ...terms,
                            pricePerShare: v / (terms.sharesRequested ?? stakeSliderMin)
                        })}
                    {formatCurrency}
                    scaleTooltipMode={dealCurrencyScaleMode}
                />
                <p class="text-xs text-gray-500 mt-1">
                    Price per share: {formatCurrency(terms.pricePerShare ?? 0)}
                </p>
            </div>
        {/if}
    {:else if selectedType === 'alliance'}
        <label class="block mb-2">
            <span class="text-sm">Duration (days)</span>
            <input type="number" min="0" class="input" bind:value={terms.allianceDuration} />
        </label>
        <label class="block mb-2">
            <input type="checkbox" bind:checked={terms.sharedResearch} />
            <span class="text-sm ml-2">Shared research</span>
        </label>
        <label class="block mb-2">
            <input type="checkbox" bind:checked={terms.nonAggression} />
            <span class="text-sm ml-2">Non-aggression</span>
        </label>
        <label class="block mb-2">
            <input type="checkbox" bind:checked={terms.tradeBenefits} />
            <span class="text-sm ml-2">Trade benefits</span>
        </label>
    {:else if selectedType === 'patent_license'}
        <p class="text-gray-400 mb-2">License your patents and milestones to {selectedTargetCompany?.name}</p>
        {#if company}
            <p class="text-sm mb-2">Select patents and milestones to license:</p>
            <LicensableCheckboxes
                ids={getLicensables(company)}
                selectedIds={terms.licensesFromInitiator ?? []}
                getName={licensableName}
                onToggle={(id, checked) => onToggleLicenseList('licensesFromInitiator', id, checked)}
            />
            {#if (terms.licensesFromInitiator?.length ?? 0) > 0 && macro && selectedTargetCompany}
                <p class="text-xs text-gray-500 mb-2">
                    Suggested total: {formatCurrency(
                        (terms.licensesFromInitiator ?? []).reduce(
                            (s, id) => s + suggestedLicensableValue(id, company, selectedTargetCompany),
                            0
                        )
                    )}
                </p>
            {:else if (terms.licensesFromInitiator?.length ?? 0) > 0 && macro}
                <p class="text-xs text-gray-500 mb-2">
                    Suggested total: {formatCurrency(
                        (terms.licensesFromInitiator ?? []).reduce(
                            (s, id) => s + suggestedLicensableValue(id, company, null),
                            0
                        )
                    )}
                </p>
            {/if}
        {/if}
        {#if company}
            <div class="mb-2">
                <CashAmountSlider
                    id="deal-license-fee"
                    label="License fee (optional)"
                    cashBalance={company.cash}
                    value={terms.licenseFee ?? 0}
                    onValueChange={(v) => (terms = { ...terms, licenseFee: v })}
                    {formatCurrency}
                    scaleTooltipMode={dealCurrencyScaleMode}
                />
            </div>
        {/if}
    {:else if selectedType === 'cross_license'}
        <p class="text-gray-400 mb-2">Exchange patent and milestone licenses with {selectedTargetCompany?.name}</p>
        {#if company && selectedTargetCompany}
            <div class="cross-license-panels mb-2">
                <CrossLicensePanel
                    companyName={company.name}
                    directionLabel={`Licenses to ${selectedTargetCompany.name}`}
                    licensables={getLicensables(company)}
                    selectedIds={terms.licensesFromInitiator ?? []}
                    getName={licensableName}
                    onToggle={(id, checked) => onToggleLicenseList('licensesFromInitiator', id, checked)}
                    feeLabel={`Optional fee (${company.name} pays ${selectedTargetCompany.name})`}
                    feeValue={getCrossLicenseFeeFromInitiator(terms)}
                    cashBalance={company.cash}
                    onFeeChange={(value) => (terms = { ...terms, crossLicenseFeeFromInitiator: value })}
                    {formatCurrency}
                    scaleTooltipMode={dealCurrencyScaleMode}
                    suggestedValue={getSuggestedLicensableTotal(
                        terms.licensesFromInitiator ?? [],
                        company,
                        selectedTargetCompany
                    )}
                />
                <CrossLicensePanel
                    companyName={selectedTargetCompany.name}
                    directionLabel={`Licenses to ${company.name}`}
                    licensables={getLicensables(selectedTargetCompany)}
                    selectedIds={terms.licensesFromRecipient ?? []}
                    getName={licensableName}
                    onToggle={(id, checked) => onToggleLicenseList('licensesFromRecipient', id, checked)}
                    feeLabel={`Optional fee (${selectedTargetCompany.name} pays ${company.name})`}
                    feeValue={getCrossLicenseFeeFromRecipient(terms)}
                    cashBalance={selectedTargetCompany.cash}
                    onFeeChange={(value) => (terms = { ...terms, crossLicenseFeeFromRecipient: value })}
                    {formatCurrency}
                    scaleTooltipMode={dealCurrencyScaleMode}
                    suggestedValue={getSuggestedLicensableTotal(
                        terms.licensesFromRecipient ?? [],
                        selectedTargetCompany,
                        company
                    )}
                />
            </div>
        {/if}
    {:else if selectedType === 'business_unit_sale'}
        <p class="text-gray-400 mb-2">Buy part of {selectedTargetCompany?.name}</p>
        {#if selectedTargetCompany && macro && terms.revenueSharePercent}
            <p class="text-xs text-gray-500 mb-2">
                Suggested value: {formatCurrency(
                    suggestedBusinessUnitValue(terms.revenueSharePercent, selectedTargetCompany, macro)
                )}
            </p>
        {/if}
        <label class="block mb-2">
            <span class="text-sm">Revenue share %</span>
            <input type="number" min="0" max="100" class="input" bind:value={terms.revenueSharePercent} />
        </label>
        <label class="block mb-2">
            <span class="text-sm">Workforce share %</span>
            <input type="number" min="0" max="100" class="input" bind:value={terms.workforceSharePercent} />
        </label>
        {#if company}
            <div class="mb-2">
                <CashAmountSlider
                    id="deal-business-unit-price"
                    label="Price"
                    cashBalance={company.cash}
                    value={terms.businessUnitPrice ?? 0}
                    onValueChange={(v) => (terms = { ...terms, businessUnitPrice: v })}
                    {formatCurrency}
                    scaleTooltipMode={dealCurrencyScaleMode}
                />
            </div>
        {/if}
    {:else}
        <p class="text-gray-400">Unsupported deal type in this flow.</p>
    {/if}
    <div class="mt-4 flex gap-2">
        <Button onclick={onBack}>Back</Button>
        <Button onclick={isCountering ? onSendCounter : onSendProposal} disabled={isSubmitting}>
            {isCountering ? 'Send counter' : 'Send proposal'}
        </Button>
    </div>
</div>

<style>
    .input {
        display: block;
        width: 100%;
        padding: 0.5rem;
        margin-top: 0.25rem;
        background: rgba(31, 41, 55, 0.8);
        border: 1px solid rgba(148, 163, 184, 0.3);
        border-radius: 0.375rem;
        color: #e2e8f0;
    }
    .cross-license-panels {
        display: flex;
        gap: 1rem;
        align-items: stretch;
    }
    @media (max-width: 900px) {
        .cross-license-panels {
            flex-direction: column;
        }
    }
    .cash-slider {
        width: 100%;
        cursor: pointer;
    }
</style>
