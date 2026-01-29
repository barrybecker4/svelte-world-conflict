<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import type { GameState, Company, Proposal, ProposalType, ProposalTerms, MacroState } from '$lib/game/types';
    import { calculateValuation, suggestedLicenseValue, suggestedBusinessUnitValue } from '$lib/game/formulas';
    import { SHARES_OUTSTANDING } from '$lib/game/constants/gameConstants';
    import { INDUSTRIES } from '$lib/game/constants';
    import { TECH_MILESTONES } from '$lib/game/techTree/techTreeMilestones';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';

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

    type Step = 'list' | 'select' | 'type' | 'terms' | 'view';
    let step = $state<Step>('list');
    let selectedTargetCompany = $state<Company | null>(null);
    let selectedType = $state<ProposalType>('trade');
    let terms = $state<ProposalTerms>({});
    let viewProposal = $state<Proposal | null>(null);
    let isCountering = $state(false);
    let error = $state<string | null>(null);
    let isSubmitting = $state(false);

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
                      p.toPlayerId === company.id
              )
            : []
    );
    const pendingFromMe = $derived(
        gameState && company
            ? Array.from(gameState.proposals.values()).filter(
                  (p) =>
                      p.status === 'pending' &&
                      p.fromPlayerId === company.id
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
            ? (terms.sharesRequested / SHARES_OUTSTANDING) *
              (selectedTargetCompany.valuation || 0)
            : 0
    );

    function reset() {
        step = 'list';
        selectedTargetCompany = null;
        selectedType = 'trade';
        terms = {};
        viewProposal = null;
        isCountering = false;
        error = null;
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
        const fromCompany = gameState?.companies.get(viewProposal.fromPlayerId);
        if (fromCompany) selectedTargetCompany = fromCompany;
        isCountering = true;
        step = 'terms';
    }

    async function submitProposal() {
        if (!gameId || !playerId || !company || !selectedTargetCompany) return;
        error = null;
        isSubmitting = true;
        try {
            const res = await fetch(`/api/game/${gameId}/proposal`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'create',
                    playerId,
                    proposal: {
                        toPlayerId: selectedTargetCompany.id,
                        fromCompanyId: company.id,
                        type: selectedType,
                        terms
                    }
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                error = (data as { error?: string }).error || 'Failed to send proposal';
                return;
            }
            onProposalSent?.();
            handleClose();
        } finally {
            isSubmitting = false;
        }
    }

    async function respond(response: 'accept' | 'decline' | 'counter') {
        if (!gameId || !playerId || !viewProposal) return;
        error = null;
        isSubmitting = true;
        try {
            const body: {
                action: string;
                playerId: string;
                response: {
                    proposalId: string;
                    response: 'accept' | 'decline' | 'counter';
                    counterTerms?: ProposalTerms;
                };
            } = {
                action: 'respond',
                playerId,
                response: {
                    proposalId: viewProposal.id,
                    response
                }
            };
            if (response === 'counter' && Object.keys(terms).length > 0) {
                body.response.counterTerms = terms;
            }
            const res = await fetch(`/api/game/${gameId}/proposal`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                error = (data as { error?: string }).error || 'Failed to respond';
                return;
            }
            onResponseSent?.();
            handleClose();
        } finally {
            isSubmitting = false;
        }
    }

    const PROPOSAL_TYPE_LABELS: Record<ProposalType, string> = {
        acquisition: 'Acquisition',
        stake_purchase: 'Stake purchase',
        alliance: 'Alliance',
        joint_venture: 'Joint venture',
        trade: 'Trade',
        patent_license: 'Patent license',
        cross_license: 'Cross-license',
        business_unit_sale: 'Business unit sale'
    };
</script>

<Modal
    isOpen={isOpen}
    title={step === 'view' ? 'Deal proposal' : 'Deals'}
    width="600px"
    height="85vh"
    onclose={handleClose}
>
    {#if step === 'list' && (pendingToMe.length > 0 || pendingFromMe.length > 0)}
        <div class="deal-list">
            {#if pendingToMe.length > 0}
                <p class="text-sm text-gray-400 mb-2">Incoming</p>
                <ul class="space-y-2 mb-4">
                    {#each pendingToMe as p}
                        {@const fromCompany = gameState?.companies.get(p.fromPlayerId)}
                        <li>
                            <button
                                type="button"
                                class="deal-row"
                                onclick={() => openView(p)}
                            >
                                <span>{fromCompany?.name ?? p.fromPlayerId}</span>
                                <span class="text-gray-400 text-sm">{PROPOSAL_TYPE_LABELS[p.type]}</span>
                            </button>
                        </li>
                    {/each}
                </ul>
            {/if}
            {#if pendingFromMe.length > 0}
                <p class="text-sm text-gray-400 mb-2">Outgoing</p>
                <ul class="space-y-2 mb-4">
                    {#each pendingFromMe as p}
                        {@const toCompany = gameState?.companies.get(p.toPlayerId)}
                        <li>
                            <div class="deal-row static">
                                <span>{toCompany?.name ?? p.toPlayerId}</span>
                                <span class="text-gray-400 text-sm">{PROPOSAL_TYPE_LABELS[p.type]}</span>
                            </div>
                        </li>
                    {/each}
                </ul>
            {/if}
            <Button onclick={startNewDeal}>Propose new deal</Button>
        </div>
    {:else if step === 'select' || step === 'list'}
        <div class="deal-step">
            <p class="text-gray-400 mb-3">Select a company to deal with</p>
            <div class="grid gap-2">
                {#each otherCompanies as c}
                    <button
                        type="button"
                        class="company-select-btn"
                        onclick={() => selectTarget(c)}
                    >
                        <span class="company-select-name">{INDUSTRIES[c.industry]?.name ?? c.industry} – {c.name}</span>
                        <span class="company-select-valuation">{formatCurrency(c.valuation)}</span>
                    </button>
                {/each}
            </div>
            <div class="mt-4 flex gap-2">
                <Button onclick={() => (step === 'list' ? handleClose() : (step = 'list'))}>Back</Button>
            </div>
        </div>
    {:else if step === 'type'}
        <div class="deal-step">
            <p class="text-gray-400 mb-3">Deal type</p>
            <div class="grid gap-2">
                {#each Object.entries(PROPOSAL_TYPE_LABELS) as [type, label]}
                    <button
                        type="button"
                        class="company-select-btn"
                        onclick={() => selectType(type as ProposalType)}
                    >
                        {label}
                    </button>
                {/each}
            </div>
            <div class="mt-4 flex gap-2">
                <Button onclick={() => (step = 'select')}>Back</Button>
            </div>
        </div>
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
                <label class="block mb-2">
                    <span class="text-sm">Price</span>
                    <input type="number" min="0" step="1000000" class="input" bind:value={terms.acquisitionPrice} />
                </label>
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
                    <input type="number" min="1" max={SHARES_OUTSTANDING} class="input" bind:value={terms.sharesRequested} />
                </label>
                <label class="block mb-2">
                    <span class="text-sm">Price per share</span>
                    <input type="number" min="0" step="0.01" class="input" bind:value={terms.pricePerShare} placeholder={selectedTargetCompany?.sharePrice?.toString()} />
                </label>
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
                <p class="text-gray-400 mb-2">License your milestones to {selectedTargetCompany?.name}</p>
                {#if company}
                    <p class="text-sm mb-2">Select milestones to license:</p>
                    <div class="flex flex-wrap gap-2 mb-2">
                        {#each company.techState.unlockedMilestones as mid}
                            {@const m = TECH_MILESTONES.find((x) => x.id === mid)}
                            {@const arr = terms.licensesFromInitiator ?? []}
                            <label class="inline-flex items-center gap-1">
                                <input type="checkbox" checked={arr.includes(mid)} onchange={(e) => {
                                    const list = [...(terms.licensesFromInitiator ?? [])];
                                    if ((e.target as HTMLInputElement).checked) list.push(mid);
                                    else list.splice(list.indexOf(mid), 1);
                                    terms = { ...terms, licensesFromInitiator: list };
                                }} />
                                <span>{m?.name ?? mid}</span>
                            </label>
                        {/each}
                    </div>
                    {#if (terms.licensesFromInitiator?.length ?? 0) > 0 && macro}
                        <p class="text-xs text-gray-500 mb-2">
                            Suggested total: {formatCurrency((terms.licensesFromInitiator ?? []).reduce((s, id) => s + suggestedLicenseValue(id, company, macro), 0))}
                        </p>
                    {/if}
                {/if}
                <label class="block mb-2">
                    <span class="text-sm">License fee (optional)</span>
                    <input type="number" min="0" class="input" bind:value={terms.licenseFee} />
                </label>
            {:else if selectedType === 'cross_license'}
                <p class="text-gray-400 mb-2">Exchange milestone licenses with {selectedTargetCompany?.name}</p>
                {#if company}
                    <p class="text-sm mb-2">Your milestones to license:</p>
                    <div class="flex flex-wrap gap-2 mb-2">
                        {#each company.techState.unlockedMilestones as mid}
                            {@const m = TECH_MILESTONES.find((x) => x.id === mid)}
                            {@const arr = terms.licensesFromInitiator ?? []}
                            <label class="inline-flex items-center gap-1">
                                <input type="checkbox" checked={arr.includes(mid)} onchange={(e) => {
                                    const list = [...(terms.licensesFromInitiator ?? [])];
                                    if ((e.target as HTMLInputElement).checked) list.push(mid);
                                    else list.splice(list.indexOf(mid), 1);
                                    terms = { ...terms, licensesFromInitiator: list };
                                }} />
                                <span>{m?.name ?? mid}</span>
                            </label>
                        {/each}
                    </div>
                {/if}
                {#if selectedTargetCompany}
                    <p class="text-sm mb-2">Their milestones to license to you:</p>
                    <div class="flex flex-wrap gap-2 mb-2">
                        {#each selectedTargetCompany.techState.unlockedMilestones as mid}
                            {@const m = TECH_MILESTONES.find((x) => x.id === mid)}
                            {@const arr = terms.licensesFromRecipient ?? []}
                            <label class="inline-flex items-center gap-1">
                                <input type="checkbox" checked={arr.includes(mid)} onchange={(e) => {
                                    const list = [...(terms.licensesFromRecipient ?? [])];
                                    if ((e.target as HTMLInputElement).checked) list.push(mid);
                                    else list.splice(list.indexOf(mid), 1);
                                    terms = { ...terms, licensesFromRecipient: list };
                                }} />
                                <span>{m?.name ?? mid}</span>
                            </label>
                        {/each}
                    </div>
                {/if}
                <label class="block mb-2">
                    <span class="text-sm">Optional fee (you pay them)</span>
                    <input type="number" min="0" class="input" bind:value={terms.licenseFee} />
                </label>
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
                <label class="block mb-2">
                    <span class="text-sm">Price</span>
                    <input type="number" min="0" class="input" bind:value={terms.businessUnitPrice} />
                </label>
            {:else}
                <p class="text-gray-400">Trade: use offering/requesting arrays (simplified UI not implemented).</p>
            {/if}
            <div class="mt-4 flex gap-2">
                <Button
                    onclick={() => {
                        if (isCountering) {
                            step = 'view';
                            isCountering = false;
                        } else {
                            step = 'type';
                        }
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
        {@const fromCompany = gameState?.companies.get(viewProposal.fromPlayerId)}
        <div class="deal-step">
            <p class="text-gray-400 mb-2">{fromCompany?.name ?? viewProposal.fromPlayerId} proposes: {PROPOSAL_TYPE_LABELS[viewProposal.type]}</p>
            <pre class="text-xs bg-gray-800 p-2 rounded mb-4 overflow-auto max-h-40">{JSON.stringify(viewProposal.terms, null, 2)}</pre>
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
    .deal-list {
        display: flex;
        flex-direction: column;
    }
    .deal-row {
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
    .deal-row:hover {
        background: rgba(55, 65, 81, 0.7);
    }
    .deal-row.static {
        cursor: default;
    }
    .deal-step {
        display: flex;
        flex-direction: column;
    }
    .company-select-btn {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
        padding: 0.75rem 1rem;
        background: rgba(55, 65, 81, 0.5);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 0.5rem;
        color: #e2e8f0;
        cursor: pointer;
        text-align: left;
    }
    .company-select-btn:hover {
        background: rgba(55, 65, 81, 0.7);
    }
    .company-select-name {
        flex: 1;
    }
    .company-select-valuation {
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
    .grid {
        display: grid;
    }
    .gap-2 {
        gap: 0.5rem;
    }
    .space-y-2 > * + * {
        margin-top: 0.5rem;
    }
    .mb-2 {
        margin-bottom: 0.5rem;
    }
    .mb-3 {
        margin-bottom: 0.75rem;
    }
    .mb-4 {
        margin-bottom: 1rem;
    }
    .mt-4 {
        margin-top: 1rem;
    }
    .flex {
        display: flex;
    }
    .flex-wrap {
        flex-wrap: wrap;
    }
    .inline-flex {
        display: inline-flex;
    }
    .items-center {
        align-items: center;
    }
    .gap-1 {
        gap: 0.25rem;
    }
    .block {
        display: block;
    }
    .text-sm {
        font-size: 0.875rem;
    }
    .text-xs {
        font-size: 0.75rem;
    }
    .text-gray-400 {
        color: #9ca3af;
    }
    .text-gray-500 {
        color: #6b7280;
    }
    .text-red-400 {
        color: #f87171;
    }
    .overflow-auto {
        overflow: auto;
    }
    .max-h-40 {
        max-height: 10rem;
    }
    .rounded {
        border-radius: 0.375rem;
    }
    .p-2 {
        padding: 0.5rem;
    }
    .bg-gray-800 {
        background-color: rgba(31, 41, 55, 0.8);
    }
</style>
