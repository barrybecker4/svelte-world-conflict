<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import type {
        GameState,
        Company,
        Proposal,
        ProposalType,
        ProposalTerms,
        MacroState,
        AcquisitionImpactReport
    } from '#lib/game/types.js';
    import { calculateValuation } from '#lib/game/company/formulas.js';
    import { PROPOSAL_TYPE_LABELS } from '#lib/game/constants/dealConstants.js';
    import { SHARES_OUTSTANDING } from '#lib/game/constants/gameConstants.js';
    import { licensableName, toggleLicenseList } from '#lib/game/deal/dealLicensableUtils.js';
    import { sendProposal, respondToProposal } from '#lib/client/dealApi.js';
    import {
        getCrossLicenseFeeFromInitiator,
        getCrossLicenseFeeFromRecipient
    } from '#lib/client/deal/dealModalTermsUtils.js';
    import { getCounterTermsPayload, resolvePendingCounterProposal } from '#lib/client/deal/dealModalActions.js';
    import DealStepAiOutcome from './deal/DealStepAiOutcome.svelte';
    import DealStepList from './deal/DealStepList.svelte';
    import DealStepSelect from './deal/DealStepSelect.svelte';
    import DealStepType from './deal/DealStepType.svelte';
    import DealTermsStep from './deal/DealTermsStep.svelte';
    import AcquisitionImpactModal from './AcquisitionImpactModal.svelte';

    function onToggleLicenseList(key: 'licensesFromInitiator' | 'licensesFromRecipient', id: string, checked: boolean) {
        terms = toggleLicenseList(terms, key, id, checked);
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
        /** When the player completes an acquisition via AI accept, pass the deal event id for deduping with WebSocket updates. */
        onAcquisitionImpactShown?: (eventId: string | null) => void;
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
        onResponseSent,
        onAcquisitionImpactShown
    }: Props = $props();

    type Step = 'list' | 'select' | 'type' | 'terms' | 'view' | 'aiOutcome' | 'acquisitionImpact';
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
    let pendingAcquisitionImpact = $state<AcquisitionImpactReport | null>(null);

    const companiesArray = $derived(gameState ? Array.from(gameState.companies.values()) : []);
    const otherCompanies = $derived(companiesArray.filter(c => c.id !== company?.id && c.status === 'active'));
    const pendingToMe = $derived(
        gameState && company
            ? Array.from(gameState.proposals.values()).filter(
                  p => p.status === 'pending' && p.toCompanyId === company.id
              )
            : []
    );
    const pendingFromMe = $derived(
        gameState && company
            ? Array.from(gameState.proposals.values()).filter(
                  p => p.status === 'pending' && p.fromCompanyId === company.id
              )
            : []
    );

    const targetValuation = $derived(
        selectedTargetCompany && macro ? calculateValuation(selectedTargetCompany, macro) : 0
    );
    const suggestedStakeValue = $derived(
        selectedTargetCompany && terms.sharesRequested
            ? (terms.sharesRequested / (selectedTargetCompany.sharesOutstanding || SHARES_OUTSTANDING)) *
                  (selectedTargetCompany.valuation || 0)
            : 0
    );
    const modalWidth = $derived(
        (step === 'terms' && selectedType === 'cross_license') ||
            (step === 'view' && viewProposal?.type === 'cross_license')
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
        pendingAcquisitionImpact = null;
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
        const counter = pendingCounterProposal ?? pendingToMe.find(p => p.fromCompanyId === selectedTargetCompany?.id);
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

    function dismissAcquisitionImpact() {
        pendingAcquisitionImpact = null;
        step = 'aiOutcome';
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
            if (response === 'accept' && selectedType === 'acquisition' && result.acquisitionImpact) {
                if (result.playerDealEventId) {
                    onAcquisitionImpactShown?.(result.playerDealEventId);
                }
                pendingAcquisitionImpact = result.acquisitionImpact;
                aiOutcome = response;
                aiOutcomeTargetName = selectedTargetCompany.name;
                step = 'acquisitionImpact';
                return;
            }
            aiOutcome = response;
            aiOutcomeTargetName = selectedTargetCompany.name;
            if (response === 'counter') {
                pendingCounterProposal = resolvePendingCounterProposal(result, gameState?.proposals);
            }
            step = 'aiOutcome';
        } finally {
            isSubmitting = false;
        }
    }

    async function respond(response: 'accept' | 'decline' | 'counter') {
        if (!gameId || !playerId || !viewProposal) return;
        error = null;
        isSubmitting = true;
        try {
            const counterPayload = getCounterTermsPayload(response, terms);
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
    isOpen={isOpen && step !== 'acquisitionImpact'}
    title={step === 'aiOutcome' ? 'Deal response' : step === 'view' ? 'Deal proposal' : 'Deals'}
    width={modalWidth}
    height="85vh"
    onclose={handleClose}
>
    {#if step === 'aiOutcome' && aiOutcome}
        <DealStepAiOutcome {aiOutcome} {aiOutcomeTargetName} {error} onDismiss={dismissAiOutcome} />
    {:else if step === 'list' && (pendingToMe.length > 0 || pendingFromMe.length > 0)}
        <DealStepList {pendingToMe} {pendingFromMe} {gameState} onOpenView={openView} onStartNewDeal={startNewDeal} />
    {:else if step === 'select' || step === 'list'}
        <DealStepSelect
            {otherCompanies}
            {formatCurrency}
            onSelectTarget={selectTarget}
            onBack={() => (step === 'list' ? handleClose() : (step = 'list'))}
            isListStep={step === 'list'}
        />
    {:else if step === 'type'}
        <DealStepType onSelectType={selectType} onBack={() => (step = 'select')} />
    {:else if step === 'terms'}
        <DealTermsStep
            bind:terms
            {selectedType}
            {company}
            {selectedTargetCompany}
            {macro}
            {formatCurrency}
            {error}
            {isCountering}
            {isSubmitting}
            {suggestedStakeValue}
            {onToggleLicenseList}
            onBack={() => {
                if (isCountering) {
                    step = 'view';
                    isCountering = false;
                    return;
                }
                step = 'type';
            }}
            onSendProposal={submitProposal}
            onSendCounter={() => respond('counter')}
        />
    {:else if step === 'view' && viewProposal}
        {@const fromCompany = gameState?.companies.get(viewProposal.fromCompanyId)}
        {@const toCompany = gameState?.companies.get(viewProposal.toCompanyId)}
        {@const t = viewProposal.terms}
        <div class="deal-step">
            <p class="mb-2 text-gray-400">
                {fromCompany?.name ?? viewProposal.fromCompanyId} proposes: {PROPOSAL_TYPE_LABELS[viewProposal.type]}
            </p>
            <div class="terms-display mb-4">
                {#if viewProposal.type === 'acquisition'}
                    <div class="terms-row">
                        <span class="terms-label">Price</span><span class="terms-value"
                            >{formatCurrency(t.acquisitionPrice ?? 0)}</span
                        >
                    </div>
                    <div class="terms-row">
                        <span class="terms-label">Stock vs cash</span><span class="terms-value"
                            >{(t.stockVsCash ?? 0) * 100}% stock</span
                        >
                    </div>
                {:else if viewProposal.type === 'stake_purchase'}
                    <div class="terms-row">
                        <span class="terms-label">Shares</span><span class="terms-value">{t.sharesRequested ?? 0}</span>
                    </div>
                    <div class="terms-row">
                        <span class="terms-label">Price per share</span><span class="terms-value"
                            >{formatCurrency(t.pricePerShare ?? 0)}</span
                        >
                    </div>
                {:else if viewProposal.type === 'alliance'}
                    <div class="terms-row">
                        <span class="terms-label">Duration</span><span class="terms-value"
                            >{t.allianceDuration ?? 0} days</span
                        >
                    </div>
                    <div class="terms-row">
                        <span class="terms-label">Shared research</span><span class="terms-value"
                            >{t.sharedResearch ? 'Yes' : 'No'}</span
                        >
                    </div>
                    <div class="terms-row">
                        <span class="terms-label">Non-aggression</span><span class="terms-value"
                            >{t.nonAggression ? 'Yes' : 'No'}</span
                        >
                    </div>
                    <div class="terms-row">
                        <span class="terms-label">Trade benefits</span><span class="terms-value"
                            >{t.tradeBenefits ? 'Yes' : 'No'}</span
                        >
                    </div>
                {:else if viewProposal.type === 'patent_license'}
                    {#if (t.licensesFromInitiator?.length ?? 0) > 0}
                        <div class="terms-row"><span class="terms-label">Patents and milestones licensed</span></div>
                        <ul class="terms-list mb-2">
                            {#each t.licensesFromInitiator ?? [] as id}
                                <li class="terms-list-item">{licensableName(id)}</li>
                            {/each}
                        </ul>
                    {/if}
                    <div class="terms-row">
                        <span class="terms-label">License fee</span><span class="terms-value"
                            >{formatCurrency(t.licenseFee ?? 0)}</span
                        >
                    </div>
                {:else if viewProposal.type === 'cross_license'}
                    {#if (t.licensesFromInitiator?.length ?? 0) > 0}
                        <div class="terms-row">
                            <span class="terms-label"
                                >{fromCompany?.name ?? viewProposal.fromCompanyId} licenses to {toCompany?.name ??
                                    viewProposal.toCompanyId}</span
                            >
                        </div>
                        <ul class="terms-list mb-2">
                            {#each t.licensesFromInitiator ?? [] as id}
                                <li class="terms-list-item">{licensableName(id)}</li>
                            {/each}
                        </ul>
                    {/if}
                    {#if (t.licensesFromRecipient?.length ?? 0) > 0}
                        <div class="terms-row">
                            <span class="terms-label"
                                >{toCompany?.name ?? viewProposal.toCompanyId} licenses to {fromCompany?.name ??
                                    viewProposal.fromCompanyId}</span
                            >
                        </div>
                        <ul class="terms-list mb-2">
                            {#each t.licensesFromRecipient ?? [] as id}
                                <li class="terms-list-item">{licensableName(id)}</li>
                            {/each}
                        </ul>
                    {/if}
                    <div class="terms-row">
                        <span class="terms-label"
                            >{fromCompany?.name ?? viewProposal.fromCompanyId} cash contribution</span
                        >
                        <span class="terms-value">{formatCurrency(getCrossLicenseFeeFromInitiator(t))}</span>
                    </div>
                    <div class="terms-row">
                        <span class="terms-label">{toCompany?.name ?? viewProposal.toCompanyId} cash contribution</span>
                        <span class="terms-value">{formatCurrency(getCrossLicenseFeeFromRecipient(t))}</span>
                    </div>
                {:else if viewProposal.type === 'business_unit_sale'}
                    <div class="terms-row">
                        <span class="terms-label">Revenue share</span><span class="terms-value"
                            >{t.revenueSharePercent ?? 0}%</span
                        >
                    </div>
                    <div class="terms-row">
                        <span class="terms-label">Workforce share</span><span class="terms-value"
                            >{t.workforceSharePercent ?? 0}%</span
                        >
                    </div>
                    <div class="terms-row">
                        <span class="terms-label">Price</span><span class="terms-value"
                            >{formatCurrency(t.businessUnitPrice ?? 0)}</span
                        >
                    </div>
                {:else}
                    <p class="text-sm text-gray-500">Trade terms</p>
                    {#if (t.offering?.length ?? 0) > 0}
                        <div class="terms-row"><span class="terms-label">Offering</span></div>
                        <ul class="terms-list mb-2">
                            {#each t.offering ?? [] as item}
                                <li class="terms-list-item">
                                    {item.type}: {item.amount}{item.assetName ? ` (${item.assetName})` : ''}
                                </li>
                            {/each}
                        </ul>
                    {/if}
                    {#if (t.requesting?.length ?? 0) > 0}
                        <div class="terms-row"><span class="terms-label">Requesting</span></div>
                        <ul class="terms-list mb-2">
                            {#each t.requesting ?? [] as item}
                                <li class="terms-list-item">
                                    {item.type}: {item.amount}{item.assetName ? ` (${item.assetName})` : ''}
                                </li>
                            {/each}
                        </ul>
                    {/if}
                {/if}
            </div>
            {#if error}
                <p class="mb-2 text-sm text-red-400">{error}</p>
            {/if}
            <div class="flex gap-2">
                <Button onclick={() => respond('accept')} disabled={isSubmitting}>Accept</Button>
                <Button onclick={() => respond('decline')} disabled={isSubmitting}>Decline</Button>
                <Button onclick={startCounter}>Counter</Button>
            </div>
        </div>
    {/if}
</Modal>

<AcquisitionImpactModal
    isOpen={isOpen && step === 'acquisitionImpact' && pendingAcquisitionImpact !== null}
    report={pendingAcquisitionImpact}
    {macro}
    {currencyMode}
    onclose={dismissAcquisitionImpact}
/>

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
</style>
