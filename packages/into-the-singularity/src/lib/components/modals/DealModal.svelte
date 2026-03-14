<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import { CashAmountSlider } from 'shared-ui';
    import type { GameState, Company, Proposal, ProposalType, ProposalTerms, MacroState } from '$lib/game/types';
    import { calculateValuation, suggestedLicensableValue, suggestedBusinessUnitValue } from '$lib/game/company/formulas';
    import { PROPOSAL_TYPE_LABELS } from '$lib/game/constants/dealConstants';
    import { SHARES_OUTSTANDING } from '$lib/game/constants/gameConstants';
    import { INDUSTRIES } from '$lib/game/constants';
    import { licensableName, getLicensables, toggleLicenseList } from '$lib/game/deal/dealLicensableUtils';
    import { sendProposal, respondToProposal } from '$lib/client/dealApi';
    import LicensableCheckboxes from './LicensableCheckboxes.svelte';
    import DealStepAiOutcome from './deal/DealStepAiOutcome.svelte';
    import CrossLicensePanel from './deal/CrossLicensePanel.svelte';
    import DealStepList from './deal/DealStepList.svelte';
    import DealStepSelect from './deal/DealStepSelect.svelte';
    import DealStepType from './deal/DealStepType.svelte';

    function onToggleLicenseList(
        key: 'licensesFromInitiator' | 'licensesFromRecipient',
        id: string,
        checked: boolean
    ) {
        terms = toggleLicenseList(terms, key, id, checked);
    }

    function getCrossLicenseFeeFromInitiator(currentTerms: ProposalTerms): number {
        return currentTerms.crossLicenseFeeFromInitiator ?? currentTerms.licenseFee ?? 0;
    }

    function getCrossLicenseFeeFromRecipient(currentTerms: ProposalTerms): number {
        return currentTerms.crossLicenseFeeFromRecipient ?? 0;
    }

    function getSuggestedLicensableTotal(
        ids: string[],
        licensor: Company | null,
        licensee: Company | null
    ): number {
        if (!licensor) return 0;

        return ids.reduce((sum, id) => {
            return sum + suggestedLicensableValue(id, licensor, licensee);
        }, 0);
    }

    interface Props {
        isOpen: boolean;
        gameId: string | null;
        playerId: string | null;
        company: Company | null;
        gameState: GameState | null;
        macro: MacroState | null;
        currencyMode: 'fiat' | 'bitcoin';
        formatCurrency: (amount: number | null | undefined) => string;
        onclose: () => void;
        onProposalSent?: () => void;
        onResponseSent?: () => void;
    }

    let {
        isOpen,
        gameId,
        playerId,
        company,
        gameState,
        macro,
        currencyMode,
        formatCurrency,
        onclose,
        onProposalSent,
        onResponseSent
    }: Props = $props();

    type Step = 'list' | 'select' | 'type' | 'terms' | 'view' | 'aiOutcome';
    let step = $state<Step>('list');
    let selectedTargetCompany = $state<Company | null>(null);
    let selectedType = $state<ProposalType>('trade');
    let terms = $state<ProposalTerms>({});
    let viewProposal = $state<Proposal | null>(null);
    let isCountering = $state(false);
    let error = $state<string | null>(null);
    let isSubmitting = $state(false);
    let aiOutcome = $state<'accept' | 'decline' | 'counter' | null>(null);
    let aiOutcomeTargetName = $state<string>('');
    let pendingCounterProposal = $state<Proposal | null>(null);

    const companiesArray = $derived(
        gameState ? Array.from(gameState.companies.values()) : []
    );
    const otherCompanies = $derived(
        companiesArray.filter(
            (c) => c.id !== company?.id && c.status === 'active'
        )
    );
    const pendingToMe = $derived(
        gameState && company
            ? Array.from(gameState.proposals.values()).filter(
                  (p) =>
                      p.status === 'pending' &&
                      p.toCompanyId === company.id
              )
            : []
    );
    const pendingFromMe = $derived(
        gameState && company
            ? Array.from(gameState.proposals.values()).filter(
                  (p) =>
                      p.status === 'pending' &&
                      p.fromCompanyId === company.id
              )
            : []
    );

    const targetValuation = $derived(
        selectedTargetCompany && macro
            ? calculateValuation(selectedTargetCompany, macro)
            : 0
    );
    const suggestedStakeValue = $derived(
        selectedTargetCompany && terms.sharesRequested
            ? (terms.sharesRequested / (selectedTargetCompany.sharesOutstanding || SHARES_OUTSTANDING)) *
              (selectedTargetCompany.valuation || 0)
            : 0
    );
    const modalWidth = $derived(
        (
            (step === 'terms' && selectedType === 'cross_license') ||
            (step === 'view' && viewProposal?.type === 'cross_license')
        )
            ? '960px'
            : '600px'
    );

    function reset() {
        step = 'list';
        selectedTargetCompany = null;
        selectedType = 'trade';
        terms = {};
        viewProposal = null;
        isCountering = false;
        error = null;
        aiOutcome = null;
        aiOutcomeTargetName = '';
        pendingCounterProposal = null;
    }

    function handleClose() {
        reset();
        onclose();
    }

    function startNewDeal() {
        reset();
        step = 'select';
    }

    function selectTarget(c: Company) {
        selectedTargetCompany = c;
        step = 'type';
        terms = {};
    }

    function selectType(t: ProposalType) {
        selectedType = t;
        step = 'terms';
        terms = {};
        if (t === 'business_unit_sale') {
            terms = { revenueSharePercent: 10, businessUnitPrice: 0 };
        }
    }

    function openView(p: Proposal) {
        viewProposal = p;
        step = 'view';
        error = null;
    }

    function startCounter() {
        if (!viewProposal) return;
        terms = { ...viewProposal.terms };
        selectedType = viewProposal.type;
        const companies = gameState?.companies;
        const fromCompany = companies ? companies.get(viewProposal.fromCompanyId) : undefined;
        if (fromCompany) selectedTargetCompany = fromCompany;
        isCountering = true;
        step = 'terms';
    }

    function dismissAiOutcome() {
        if (aiOutcome !== 'counter') {
            aiOutcome = null;
            aiOutcomeTargetName = '';
            pendingCounterProposal = null;
            if (step !== 'view') handleClose();
            return;
        }
        const counter = pendingCounterProposal ?? pendingToMe.find((p) => p.fromCompanyId === selectedTargetCompany?.id);
        if (counter) {
            viewProposal = counter;
            step = 'view';
            aiOutcome = null;
            aiOutcomeTargetName = '';
            pendingCounterProposal = null;
            return;
        }
        if (error) {
            handleClose();
            return;
        }
        error = 'Counter proposal not found.';
    }

    async function submitProposal() {
        if (!gameId || !playerId || !company || !selectedTargetCompany) return;
        error = null;
        isSubmitting = true;
        try {
            const result = await sendProposal({
                gameId,
                playerId,
                fromCompanyId: company.id,
                toPlayerId: selectedTargetCompany.id,
                type: selectedType,
                terms
            });
            if (!result.ok) {
                error = result.error;
                return;
            }
            onProposalSent?.();
            const response = result.aiResponse;
            if (!response) {
                handleClose();
                return;
            }
            aiOutcome = response;
            aiOutcomeTargetName = selectedTargetCompany.name;
            if (response === 'counter') {
                const fromResult = result.counterProposal;
                if (fromResult) pendingCounterProposal = fromResult;
                const newId = result.newProposalId;
                const proposals = gameState?.proposals;
                if (newId && proposals) {
                    const fromMap = proposals.get(newId);
                    if (fromMap) pendingCounterProposal = fromMap;
                }
            }
            step = 'aiOutcome';
        } finally {
            isSubmitting = false;
        }
    }

    function getCounterTermsPayload(response: 'accept' | 'decline' | 'counter') {
        if (response !== 'counter') return {};
        const termKeys = Object.keys(terms);
        if (termKeys.length === 0) return {};
        return { counterTerms: terms };
    }

    async function respond(response: 'accept' | 'decline' | 'counter') {
        if (!gameId || !playerId || !viewProposal) return;
        error = null;
        isSubmitting = true;
        try {
            const counterPayload = getCounterTermsPayload(response);
            const result = await respondToProposal({
                gameId,
                playerId,
                proposalId: viewProposal.id,
                response,
                ...counterPayload
            });
            if (!result.ok) {
                error = result.error;
                return;
            }
            onResponseSent?.();
            handleClose();
        } finally {
            isSubmitting = false;
        }
    }
</script>

<Modal
    isOpen={isOpen}
    title={step === 'aiOutcome' ? 'Deal response' : step === 'view' ? 'Deal proposal' : 'Deals'}
    width={modalWidth}
    height="85vh"
    onclose={handleClose}
>
    {#if step === 'aiOutcome' && aiOutcome}
        <DealStepAiOutcome
            aiOutcome={aiOutcome}
            aiOutcomeTargetName={aiOutcomeTargetName}
            error={error}
            onDismiss={dismissAiOutcome}
        />
    {:else if step === 'list' && (pendingToMe.length > 0 || pendingFromMe.length > 0)}
        <DealStepList
            pendingToMe={pendingToMe}
            pendingFromMe={pendingFromMe}
            gameState={gameState}
            onOpenView={openView}
            onStartNewDeal={startNewDeal}
        />
    {:else if step === 'select' || step === 'list'}
        <DealStepSelect
            otherCompanies={otherCompanies}
            formatCurrency={formatCurrency}
            onSelectTarget={selectTarget}
            onBack={() => (step === 'list' ? handleClose() : (step = 'list'))}
            isListStep={step === 'list'}
        />
    {:else if step === 'type'}
        <DealStepType
            onSelectType={selectType}
            onBack={() => (step = 'select')}
        />
    {:else if step === 'terms'}
        <div class="deal-step">
            {#if error}
                <p class="text-red-400 text-sm mb-2">{error}</p>
            {/if}
            {#if selectedType === 'acquisition'}
                <p class="text-gray-400 mb-2">Acquire {selectedTargetCompany?.name}</p>
                {#if selectedTargetCompany && macro}
                    <p class="text-xs text-gray-500 mb-2">Suggested value: {formatCurrency(calculateValuation(selectedTargetCompany, macro))}</p>
                {/if}
                {#if company}
                    <div class="mb-2">
                        <CashAmountSlider
                            id="deal-acquisition-price"
                            label="Price"
                            cashBalance={company.cash}
                            value={terms.acquisitionPrice ?? 0}
                            onValueChange={(v) => (terms = { ...terms, acquisitionPrice: v })}
                            formatCurrency={formatCurrency}
                        />
                    </div>
                {/if}
                <label class="block mb-2">
                    <span class="text-sm">Stock vs cash (0 = all cash, 1 = all stock)</span>
                    <input type="number" min="0" max="1" step="0.1" class="input" bind:value={terms.stockVsCash} />
                </label>
            {:else if selectedType === 'stake_purchase'}
                <p class="text-gray-400 mb-2">Buy shares in {selectedTargetCompany?.name}</p>
                {#if selectedTargetCompany && terms.sharesRequested}
                    <p class="text-xs text-gray-500 mb-2">Fair value for {terms.sharesRequested} shares: {formatCurrency(suggestedStakeValue)}</p>
                {/if}
                <label class="block mb-2">
                    <span class="text-sm">Shares</span>
                    <input type="number" min="1" max={selectedTargetCompany?.sharesOutstanding ?? SHARES_OUTSTANDING} class="input" bind:value={terms.sharesRequested} />
                </label>
                {#if company && (terms.sharesRequested ?? 0) > 0}
                    <div class="mb-2">
                        <CashAmountSlider
                            id="deal-stake-total"
                            label="Total offer"
                            cashBalance={company.cash}
                            value={((terms.sharesRequested ?? 1) * (terms.pricePerShare ?? 0))}
                            onValueChange={(v) => (terms = { ...terms, pricePerShare: v / (terms.sharesRequested ?? 1) })}
                            formatCurrency={formatCurrency}
                        />
                        <p class="text-xs text-gray-500 mt-1">Price per share: {formatCurrency((terms.pricePerShare ?? 0))}</p>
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
                            Suggested total: {formatCurrency((terms.licensesFromInitiator ?? []).reduce((s, id) => s + suggestedLicensableValue(id, company, selectedTargetCompany), 0))}
                        </p>
                    {:else if (terms.licensesFromInitiator?.length ?? 0) > 0 && macro}
                        <p class="text-xs text-gray-500 mb-2">
                            Suggested total: {formatCurrency((terms.licensesFromInitiator ?? []).reduce((s, id) => s + suggestedLicensableValue(id, company, null), 0))}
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
                            formatCurrency={formatCurrency}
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
                            suggestedValue={getSuggestedLicensableTotal(terms.licensesFromInitiator ?? [], company, selectedTargetCompany)}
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
                            suggestedValue={getSuggestedLicensableTotal(terms.licensesFromRecipient ?? [], selectedTargetCompany, company)}
                        />
                    </div>
                {/if}
            {:else if selectedType === 'business_unit_sale'}
                <p class="text-gray-400 mb-2">Buy part of {selectedTargetCompany?.name}</p>
                {#if selectedTargetCompany && macro && terms.revenueSharePercent}
                    <p class="text-xs text-gray-500 mb-2">Suggested value: {formatCurrency(suggestedBusinessUnitValue(terms.revenueSharePercent, selectedTargetCompany, macro))}</p>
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
                            formatCurrency={formatCurrency}
                        />
                    </div>
                {/if}
            {:else}
                <p class="text-gray-400">Trade: use offering/requesting arrays (simplified UI not implemented).</p>
            {/if}
            <div class="mt-4 flex gap-2">
                <Button
                    onclick={() => {
                        if (isCountering) {
                            step = 'view';
                            isCountering = false;
                            return;
                        }
                        step = 'type';
                    }}
                >
                    Back
                </Button>
                <Button
                    onclick={isCountering ? () => respond('counter') : submitProposal}
                    disabled={isSubmitting}
                >
                    {isCountering ? 'Send counter' : 'Send proposal'}
                </Button>
            </div>
        </div>
    {:else if step === 'view' && viewProposal}
        {@const fromCompany = gameState?.companies.get(viewProposal.fromCompanyId)}
        {@const toCompany = gameState?.companies.get(viewProposal.toCompanyId)}
        {@const t = viewProposal.terms}
        <div class="deal-step">
            <p class="text-gray-400 mb-2">{fromCompany?.name ?? viewProposal.fromCompanyId} proposes: {PROPOSAL_TYPE_LABELS[viewProposal.type]}</p>
            <div class="terms-display mb-4">
                {#if viewProposal.type === 'acquisition'}
                    <div class="terms-row"><span class="terms-label">Price</span><span class="terms-value">{formatCurrency(t.acquisitionPrice ?? 0)}</span></div>
                    <div class="terms-row"><span class="terms-label">Stock vs cash</span><span class="terms-value">{(t.stockVsCash ?? 0) * 100}% stock</span></div>
                {:else if viewProposal.type === 'stake_purchase'}
                    <div class="terms-row"><span class="terms-label">Shares</span><span class="terms-value">{t.sharesRequested ?? 0}</span></div>
                    <div class="terms-row"><span class="terms-label">Price per share</span><span class="terms-value">{formatCurrency(t.pricePerShare ?? 0)}</span></div>
                {:else if viewProposal.type === 'alliance'}
                    <div class="terms-row"><span class="terms-label">Duration</span><span class="terms-value">{t.allianceDuration ?? 0} days</span></div>
                    <div class="terms-row"><span class="terms-label">Shared research</span><span class="terms-value">{t.sharedResearch ? 'Yes' : 'No'}</span></div>
                    <div class="terms-row"><span class="terms-label">Non-aggression</span><span class="terms-value">{t.nonAggression ? 'Yes' : 'No'}</span></div>
                    <div class="terms-row"><span class="terms-label">Trade benefits</span><span class="terms-value">{t.tradeBenefits ? 'Yes' : 'No'}</span></div>
                {:else if viewProposal.type === 'patent_license'}
                    {#if (t.licensesFromInitiator?.length ?? 0) > 0}
                        <div class="terms-row"><span class="terms-label">Patents and milestones licensed</span></div>
                        <ul class="terms-list mb-2">
                            {#each (t.licensesFromInitiator ?? []) as id}
                                <li class="terms-list-item">{licensableName(id)}</li>
                            {/each}
                        </ul>
                    {/if}
                    <div class="terms-row"><span class="terms-label">License fee</span><span class="terms-value">{formatCurrency(t.licenseFee ?? 0)}</span></div>
                {:else if viewProposal.type === 'cross_license'}
                    {#if (t.licensesFromInitiator?.length ?? 0) > 0}
                        <div class="terms-row">
                            <span class="terms-label">{fromCompany?.name ?? viewProposal.fromCompanyId} licenses to {toCompany?.name ?? viewProposal.toCompanyId}</span>
                        </div>
                        <ul class="terms-list mb-2">
                            {#each (t.licensesFromInitiator ?? []) as id}
                                <li class="terms-list-item">{licensableName(id)}</li>
                            {/each}
                        </ul>
                    {/if}
                    {#if (t.licensesFromRecipient?.length ?? 0) > 0}
                        <div class="terms-row">
                            <span class="terms-label">{toCompany?.name ?? viewProposal.toCompanyId} licenses to {fromCompany?.name ?? viewProposal.fromCompanyId}</span>
                        </div>
                        <ul class="terms-list mb-2">
                            {#each (t.licensesFromRecipient ?? []) as id}
                                <li class="terms-list-item">{licensableName(id)}</li>
                            {/each}
                        </ul>
                    {/if}
                    <div class="terms-row">
                        <span class="terms-label">{fromCompany?.name ?? viewProposal.fromCompanyId} cash contribution</span>
                        <span class="terms-value">{formatCurrency(getCrossLicenseFeeFromInitiator(t))}</span>
                    </div>
                    <div class="terms-row">
                        <span class="terms-label">{toCompany?.name ?? viewProposal.toCompanyId} cash contribution</span>
                        <span class="terms-value">{formatCurrency(getCrossLicenseFeeFromRecipient(t))}</span>
                    </div>
                {:else if viewProposal.type === 'business_unit_sale'}
                    <div class="terms-row"><span class="terms-label">Revenue share</span><span class="terms-value">{t.revenueSharePercent ?? 0}%</span></div>
                    <div class="terms-row"><span class="terms-label">Workforce share</span><span class="terms-value">{t.workforceSharePercent ?? 0}%</span></div>
                    <div class="terms-row"><span class="terms-label">Price</span><span class="terms-value">{formatCurrency(t.businessUnitPrice ?? 0)}</span></div>
                {:else}
                    <p class="text-gray-500 text-sm">Trade terms</p>
                    {#if (t.offering?.length ?? 0) > 0}
                        <div class="terms-row"><span class="terms-label">Offering</span></div>
                        <ul class="terms-list mb-2">
                            {#each (t.offering ?? []) as item}
                                <li class="terms-list-item">{item.type}: {item.amount}{item.assetName ? ` (${item.assetName})` : ''}</li>
                            {/each}
                        </ul>
                    {/if}
                    {#if (t.requesting?.length ?? 0) > 0}
                        <div class="terms-row"><span class="terms-label">Requesting</span></div>
                        <ul class="terms-list mb-2">
                            {#each (t.requesting ?? []) as item}
                                <li class="terms-list-item">{item.type}: {item.amount}{item.assetName ? ` (${item.assetName})` : ''}</li>
                            {/each}
                        </ul>
                    {/if}
                {/if}
            </div>
            {#if error}
                <p class="text-red-400 text-sm mb-2">{error}</p>
            {/if}
            <div class="flex gap-2">
                <Button onclick={() => respond('accept')} disabled={isSubmitting}>Accept</Button>
                <Button onclick={() => respond('decline')} disabled={isSubmitting}>Decline</Button>
                <Button onclick={startCounter}>Counter</Button>
            </div>
        </div>
    {/if}
</Modal>

<style>
    :global(.deal-list) {
        display: flex;
        flex-direction: column;
    }
    :global(.deal-row) {
        display: flex;
        justify-content: space-between;
        align-items: center;
        width: 100%;
        padding: 0.75rem 1rem;
        background: rgba(55, 65, 81, 0.5);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 0.5rem;
        color: #e2e8f0;
        cursor: pointer;
        text-align: left;
    }
    :global(.deal-row:hover) {
        background: rgba(55, 65, 81, 0.7);
    }
    :global(.deal-row.static) {
        cursor: default;
    }
    :global(.deal-step) {
        display: flex;
        flex-direction: column;
    }
    :global(.company-list-scroll) {
        display: grid;
        gap: 0.375rem;
        max-height: min(50vh, 320px);
        overflow-y: auto;
        overflow-x: hidden;
    }
    :global(.company-select-btn) {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
        padding: 0.5rem 0.75rem;
        background: rgba(55, 65, 81, 0.5);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 0.375rem;
        color: #e2e8f0;
        cursor: pointer;
        text-align: left;
        font-size: 0.875rem;
    }
    :global(.company-select-btn:hover) {
        background: rgba(55, 65, 81, 0.7);
    }
    :global(.company-select-name) {
        flex: 1;
    }
    :global(.company-select-valuation) {
        color: #9ca3af;
        font-variant-numeric: tabular-nums;
    }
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
    :global(.grid) {
        display: grid;
    }
    :global(.gap-2) {
        gap: 0.5rem;
    }
    :global(.space-y-2 > * + *) {
        margin-top: 0.5rem;
    }
    :global(.mb-2) {
        margin-bottom: 0.5rem;
    }
    :global(.mb-3) {
        margin-bottom: 0.75rem;
    }
    :global(.mb-4) {
        margin-bottom: 1rem;
    }
    :global(.mt-4) {
        margin-top: 1rem;
    }
    :global(.flex) {
        display: flex;
    }
    :global(.block) {
        display: block;
    }
    :global(.text-sm) {
        font-size: 0.875rem;
    }
    :global(.text-xs) {
        font-size: 0.75rem;
    }
    :global(.text-gray-400) {
        color: #9ca3af;
    }
    :global(.text-gray-500) {
        color: #6b7280;
    }
    :global(.text-red-400) {
        color: #f87171;
    }
    :global(.text-green-400) {
        color: #4ade80;
    }
    :global(.text-amber-400) {
        color: #fbbf24;
    }
    .terms-display {
        background: rgba(31, 41, 55, 0.6);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 0.5rem;
        padding: 1rem;
    }
    .terms-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 0.5rem 0;
        border-bottom: 1px solid rgba(148, 163, 184, 0.1);
    }
    .terms-row:last-child {
        border-bottom: none;
    }
    .terms-label {
        color: #9ca3af;
        font-size: 0.875rem;
    }
    .terms-value {
        color: #e2e8f0;
        font-variant-numeric: tabular-nums;
    }
    .terms-list {
        list-style: none;
        padding-left: 0;
        margin: 0.25rem 0 0 0;
    }
    .terms-list-item {
        padding: 0.25rem 0;
        color: #e2e8f0;
        font-size: 0.875rem;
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
</style>
