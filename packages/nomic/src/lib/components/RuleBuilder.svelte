<script lang="ts">
    import type { RuleNode, ThenEffect, WhenTrigger, WhoSubject, StandingRule } from '$lib/game/dsl/types';
    import type { ProposalKind } from '$lib/game/types';
    import { describeRuleSentence } from '$lib/game/dsl/descriptors';

    const { rules, onSubmit } = $props<{
        rules: StandingRule[];
        onSubmit: (title: string, kind: ProposalKind) => void;
    }>();

    let tab = $state<'add' | 'repeal' | 'amend' | 'flip' | 'execute'>('add');
    let title = $state('');
    let mutable = $state(true);

    let whenType = $state<WhenTrigger['type']>('proposalPassed');
    let turnKind = $state<'any' | 'player'>('any');
    let turnSlot = $state(0);
    let reachN = $state(10);
    let reachCmp = $state<'>=' | '<='>('>=');
    let deltaDir = $state<'earn' | 'lose'>('earn');
    let deltaMin = $state(1);
    let diceFaces = $state(6);

    let whoType = $state<WhoSubject['type']>('proposer');

    let thenType = $state<ThenEffect['type']>('adjustPoints');
    let pointsDelta = $state(1);
    let rollFaces = $state(6);
    let turnMode = $state<'forward' | 'reverse' | 'randomOnce'>('forward');
    let voteTh = $state<'majority' | 'unanimous' | 'any'>('majority');

    let targetRuleId = $state('');
    let amendTitle = $state('');
    let flipTo = $state(true);

    function buildWhen(): WhenTrigger {
        switch (whenType) {
            case 'turnOf':
                return { type: 'turnOf', kind: turnKind, playerSlotIndex: turnSlot };
            case 'playerReachedPoints':
                return { type: 'playerReachedPoints', n: reachN, comparison: reachCmp };
            case 'pointsDelta':
                return { type: 'pointsDelta', direction: deltaDir, minAbsN: deltaMin };
            case 'diceRolled':
                return { type: 'diceRolled', faces: diceFaces };
            default:
                return { type: whenType };
        }
    }

    function buildWho(): WhoSubject {
        switch (whoType) {
            case 'proposer':
                return { type: 'proposer' };
            case 'votersFor':
                return { type: 'votersFor' };
            case 'votersAgainst':
                return { type: 'votersAgainst' };
            case 'currentPlayer':
                return { type: 'currentPlayer' };
            case 'pointsLeader':
                return { type: 'pointsLeader' };
            case 'pointsTrailer':
                return { type: 'pointsTrailer' };
            default:
                return { type: 'proposer' };
        }
    }

    function buildThen(): ThenEffect[] {
        switch (thenType) {
            case 'adjustPoints':
                return [{ type: 'adjustPoints', delta: pointsDelta }];
            case 'setPointsLockUntil':
                return [{ type: 'setPointsLockUntil', condition: { type: 'untilProposalPasses' } }];
            case 'clearPointsLock':
                return [{ type: 'clearPointsLock' }];
            case 'setTurnOrder':
                return [{ type: 'setTurnOrder', mode: turnMode }];
            case 'setVotingThreshold':
                return [{ type: 'setVotingThreshold', threshold: voteTh }];
            case 'rollDice':
                return [{ type: 'rollDice', faces: rollFaces }];
            default:
                return [{ type: 'adjustPoints', delta: 0 }];
        }
    }

    function buildRuleNode(): RuleNode {
        return { when: buildWhen(), who: buildWho(), then: buildThen() };
    }

    const preview = $derived.by(() => {
        try {
            return describeRuleSentence(buildWhen(), buildWho(), buildThen());
        } catch {
            return '';
        }
    });

    function handleSubmit() {
        const t = title.trim() || 'Untitled proposal';
        if (tab === 'add') {
            onSubmit(t, { type: 'addRule', title: t, mutable, dsl: buildRuleNode() });
            return;
        }
        if (tab === 'repeal') {
            if (!targetRuleId) return;
            onSubmit(`Repeal ${targetRuleId}`, { type: 'repealRule', targetRuleId });
            return;
        }
        if (tab === 'amend') {
            if (!targetRuleId || !amendTitle.trim()) return;
            onSubmit(amendTitle.trim(), {
                type: 'amendRule',
                targetRuleId,
                title: amendTitle.trim(),
                dsl: buildRuleNode()
            });
            return;
        }
        if (tab === 'flip') {
            if (!targetRuleId) return;
            onSubmit(`Mutability: ${targetRuleId}`, { type: 'flipMutable', targetRuleId, mutable: flipTo });
            return;
        }
        onSubmit(t, { type: 'executeEffects', title: t, effects: buildThen() });
    }
</script>

<div class="builder">
    <h3>New proposal</h3>
    <div class="tabs">
        <button type="button" class:active={tab === 'add'} onclick={() => (tab = 'add')}>Add rule</button>
        <button type="button" class:active={tab === 'repeal'} onclick={() => (tab = 'repeal')}>Repeal</button>
        <button type="button" class:active={tab === 'amend'} onclick={() => (tab = 'amend')}>Amend</button>
        <button type="button" class:active={tab === 'flip'} onclick={() => (tab = 'flip')}>Flip mutable</button>
        <button type="button" class:active={tab === 'execute'} onclick={() => (tab = 'execute')}>Effects only</button>
    </div>

    {#if tab === 'add' || tab === 'amend' || tab === 'execute'}
        <label class="field">
            <span>Title</span>
            <input type="text" bind:value={title} placeholder="Short title" />
        </label>
    {/if}

    {#if tab === 'add'}
        <label class="inline">
            <input type="checkbox" bind:checked={mutable} />
            Mutable (can be changed without meta proposal)
        </label>
    {/if}

    {#if tab === 'repeal' || tab === 'amend' || tab === 'flip'}
        <label class="field">
            <span>Target rule</span>
            <select bind:value={targetRuleId}>
                <option value="">— pick —</option>
                {#each rules as r (r.id)}
                    <option value={r.id}>{r.title} ({r.id}){r.mutable ? '' : ' · immutable'}</option>
                {/each}
            </select>
        </label>
    {/if}

    {#if tab === 'amend'}
        <label class="field">
            <span>New title</span>
            <input type="text" bind:value={amendTitle} />
        </label>
    {/if}

    {#if tab === 'flip'}
        <label class="inline">
            <input type="checkbox" bind:checked={flipTo} />
            Set mutable to true (off = immutable)
        </label>
    {/if}

    {#if tab === 'add' || tab === 'amend' || tab === 'execute'}
        {#if tab !== 'execute'}
            <fieldset>
                <legend>When</legend>
                <select bind:value={whenType}>
                    <option value="proposalPassed">Proposal passes</option>
                    <option value="proposalFailed">Proposal fails</option>
                    <option value="turnOf">Turn</option>
                    <option value="playerReachedPoints">Player reaches N points</option>
                    <option value="pointsDelta">Points earned / lost</option>
                    <option value="diceRolled">Dice rolled</option>
                </select>
                {#if whenType === 'turnOf'}
                    <label class="inline"
                        ><input type="radio" bind:group={turnKind} value="any" /> Any player</label
                    >
                    <label class="inline"
                        ><input type="radio" bind:group={turnKind} value="player" /> Slot</label
                    >
                    {#if turnKind === 'player'}
                        <input type="number" min="0" max="7" bind:value={turnSlot} class="num" />
                    {/if}
                {/if}
                {#if whenType === 'playerReachedPoints'}
                    <input type="number" bind:value={reachN} class="num" />
                    <select bind:value={reachCmp}>
                        <option value=">=">&gt;=</option>
                        <option value="<=">&lt;=</option>
                    </select>
                {/if}
                {#if whenType === 'pointsDelta'}
                    <select bind:value={deltaDir}>
                        <option value="earn">Earn</option>
                        <option value="lose">Lose</option>
                    </select>
                    <span>min |Δ|</span>
                    <input type="number" min="0" bind:value={deltaMin} class="num" />
                {/if}
                {#if whenType === 'diceRolled'}
                    <span>Faces</span>
                    <input type="number" min="2" bind:value={diceFaces} class="num" />
                {/if}
            </fieldset>

            <fieldset>
                <legend>Who</legend>
                <select bind:value={whoType}>
                    <option value="proposer">Proposer</option>
                    <option value="votersFor">Voted For</option>
                    <option value="votersAgainst">Voted Against</option>
                    <option value="currentPlayer">Current player</option>
                    <option value="pointsLeader">Most points</option>
                    <option value="pointsTrailer">Fewest points</option>
                </select>
            </fieldset>
        {/if}

        <fieldset>
            <legend>Then</legend>
            <select bind:value={thenType}>
                <option value="adjustPoints">Adjust points</option>
                <option value="setPointsLockUntil">Lock earning until next pass</option>
                <option value="clearPointsLock">Clear points lock</option>
                <option value="setTurnOrder">Turn order</option>
                <option value="setVotingThreshold">Voting threshold</option>
                <option value="rollDice">Roll dice</option>
            </select>
            {#if thenType === 'adjustPoints'}
                <input type="number" bind:value={pointsDelta} class="num" />
            {/if}
            {#if thenType === 'setTurnOrder'}
                <select bind:value={turnMode}>
                    <option value="forward">Forward seat order</option>
                    <option value="reverse">Reverse</option>
                    <option value="randomOnce">Randomize once</option>
                </select>
            {/if}
            {#if thenType === 'setVotingThreshold'}
                <select bind:value={voteTh}>
                    <option value="majority">Majority</option>
                    <option value="unanimous">Unanimous</option>
                    <option value="any">Any single For</option>
                </select>
            {/if}
            {#if thenType === 'rollDice'}
                <input type="number" min="2" bind:value={rollFaces} class="num" />
            {/if}
        </fieldset>

        {#if tab !== 'execute'}
            <p class="preview">{preview}</p>
        {:else}
            <p class="preview">One-shot effects on pass (no standing rule).</p>
        {/if}
    {/if}

    <button type="button" class="submit" onclick={handleSubmit}>Submit proposal</button>
</div>

<style>
    .builder {
        border: 1px solid #3f3f46;
        border-radius: 0.75rem;
        padding: 1rem;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        max-width: 36rem;
    }
    h3 {
        margin: 0;
        font-size: 1.1rem;
    }
    .tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
    }
    .tabs button {
        background: #27272a;
        border: 1px solid #52525b;
        color: #e4e4e7;
        padding: 0.35rem 0.6rem;
        border-radius: 0.35rem;
        cursor: pointer;
        font-size: 0.8rem;
    }
    .tabs button.active {
        border-color: #a78bfa;
        color: #ddd6fe;
    }
    .field {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 0.85rem;
    }
    .field input,
    .field select,
    fieldset select,
    fieldset input.num {
        padding: 0.35rem 0.5rem;
        border-radius: 0.35rem;
        border: 1px solid #52525b;
        background: #18181b;
        color: #fafafa;
    }
    fieldset {
        border: 1px solid #3f3f46;
        border-radius: 0.5rem;
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        align-items: center;
    }
    legend {
        font-size: 0.75rem;
        color: #a1a1aa;
    }
    .inline {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        font-size: 0.85rem;
    }
    .preview {
        font-size: 0.8rem;
        color: #a78bfa;
        margin: 0;
    }
    .submit {
        align-self: flex-start;
        background: #7c3aed;
        color: white;
        border: none;
        padding: 0.5rem 1rem;
        border-radius: 0.5rem;
        cursor: pointer;
        font-weight: 600;
    }
    .submit:hover {
        background: #6d28d9;
    }
</style>
