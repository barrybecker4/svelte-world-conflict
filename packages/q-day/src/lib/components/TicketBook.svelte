<script lang="ts">
    import {
        DEFAULT_TOY_DIAL,
        restoreFromBackup,
        SeededRandom,
        shrincsScheme,
        type ShrincsSecret,
        type WalletPolicy
    } from '#lib/core/index.js';
    import { DEMO_SEEDS } from './catalog/demoSeeds';
    import { audioSystem, playSoundSafe, SOUNDS } from '#lib/client/audio/index.js';
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        ontaskcomplete?: (carefulBonus?: boolean) => void;
    }

    let { ontaskcomplete }: Props = $props();

    function freshSecret(): ShrincsSecret {
        return shrincsScheme.generateKeys(new SeededRandom(DEMO_SEEDS.ticketBook), {
            ...DEFAULT_TOY_DIAL,
            ticketCount: 4
        }).secret;
    }

    let secret = $state<ShrincsSecret>(freshSecret());
    let used = $state<number[]>([]);
    let reused = $state<number[]>([]);
    let lastKind = $state<'stateful' | 'fallback' | null>(null);
    let sawCarefulFallback = $state(false);
    let status = $state('Spend a ticket with Sign, then test Naive vs Careful restore from backup.');

    const legend = [
        { label: 'Unused', color: '#5eead4' },
        { label: 'Used', color: '#fbbf24' },
        { label: 'Burned / reused', color: '#f87171', pattern: 'dashed' as const }
    ];

    function ticketState(index: number): 'unused' | 'used' | 'burned' | 'reused' {
        if (reused.includes(index)) return 'reused';
        if (!secret.device.stateTrusted && secret.device.policy === 'careful') return 'burned';
        if (used.includes(index) || index < secret.device.nextTicket) return 'used';
        return 'unused';
    }

    function signTicket() {
        const signed = shrincsScheme.sign(
            secret,
            `pay-${used.length + reused.length}`,
            new SeededRandom(9 + used.length)
        );
        secret = signed.secret;
        lastKind = signed.signature.kind;
        if (signed.signature.kind === 'stateful') {
            const idx = signed.signature.ticketIndex;
            if (used.includes(idx)) {
                if (!reused.includes(idx)) reused = [...reused, idx];
                status = `Ticket ${idx} REUSED after naive restore! Two signatures on one ticket let an attacker forge.`;
                playSoundSafe(audioSystem, SOUNDS.FORGED);
                ontaskcomplete?.(sawCarefulFallback);
                return;
            }
            used = [...used, idx];
            status = `Stateful signature with ticket ${idx} (compact path).`;
            playSoundSafe(audioSystem, SOUNDS.SIGN);
            return;
        }
        if (secret.device.stateTrusted) {
            status =
                'Tickets exhausted — the stateless fallback works even without a restore. Try Careful restore, then Sign.';
            playSoundSafe(audioSystem, SOUNDS.SIGN);
            return;
        }
        if (used.length === 0) {
            status =
                'Careful restore used the fallback. Reset and spend a ticket before restoring to compare the paths.';
            playSoundSafe(audioSystem, SOUNDS.SIGN);
            return;
        }
        sawCarefulFallback = true;
        status = 'Careful restore used the larger stateless fallback to avoid ticket reuse.';
        playSoundSafe(audioSystem, SOUNDS.SIGN);
        ontaskcomplete?.(true);
    }

    function restore(policy: WalletPolicy) {
        secret = restoreFromBackup(secret, policy);
        if (policy === 'naive') {
            status = 'Naive restore reset nextTicket to 0 — press Sign to see what happens!';
            return;
        }
        status = 'Careful restore marked state untrusted — press Sign to use the safe fallback path.';
    }

    function resetBook() {
        secret = freshSecret();
        used = [];
        reused = [];
        lastKind = null;
        sawCarefulFallback = false;
        status = 'Fresh ticket book ready. Spend a ticket, then test a backup restore.';
    }
</script>

<div class="book" data-testid="ticket-book">
    <header class="head">
        <ToyBadge />
        <h3>Ticket book (SHRINCS)</h3>
        <ExplainTip
            text="Each ticket is a one-time key. Using a ticket twice lets an attacker forge. Careful restore refuses stateful tickets."
            testid="ticket-book-tip"
        />
    </header>

    <div class="checklist" aria-label="Exploration goals">
        <span class="step-pill" class:done={used.length >= 1}>
            {used.length >= 1 ? '✓' : '1.'} Spend ≥1 ticket
        </span>
        <span class="step-pill" class:done={sawCarefulFallback}>
            {sawCarefulFallback ? '✓' : '2.'} Careful restore → Sign fallback (bonus)
        </span>
        <span class="step-pill" class:done={reused.length > 0}>
            {reused.length > 0 ? '✓' : '3.'} Or see Naive restore reuse trap
        </span>
    </div>

    <div class="grid" role="list" aria-label="Tickets">
        {#each Array(secret.ticketCount) as _, index}
            {@const state = ticketState(index)}
            <div class="ticket {state}" role="listitem" data-testid={`ticket-${index}`}>
                <span class="index">Ticket {index}</span>
                <span class="state">{state === 'reused' ? 'REUSED!' : state}</span>
            </div>
        {/each}
    </div>

    <PlotLegend items={legend} testid="ticket-book-legend" />

    <div class="actions">
        <button type="button" data-testid="ticket-sign" onclick={signTicket}>Sign</button>
        <span class="action-with-tip">
            <button type="button" data-testid="ticket-restore-naive" onclick={() => restore('naive')}>
                Naive restore
            </button>
            <ExplainTip
                text="Resets the counter. Old used tickets look fresh — classic reuse trap."
                testid="ticket-naive-tip"
            />
        </span>
        <span class="action-with-tip">
            <button type="button" data-testid="ticket-restore-careful" onclick={() => restore('careful')}>
                Careful restore
            </button>
            <ExplainTip
                text="Keeps counting but distrusts state, so only the large fallback path is used."
                testid="ticket-careful-tip"
            />
        </span>
        {#if used.length > 0 || secret.device.policy === 'naive' || !secret.device.stateTrusted}
            <button type="button" class="ghost-btn" data-testid="ticket-reset" onclick={resetBook}>Reset</button>
        {/if}
    </div>

    {#if reused.length > 0}
        <p class="reuse-alert" data-testid="ticket-reuse-alert">
            Naive restore reused Ticket {reused.join(', ')} — reset, spend a ticket, then try Careful restore and Sign.
        </p>
    {/if}

    <p class="meta">
        nextTicket={secret.device.nextTicket} · trusted={String(secret.device.stateTrusted)} · last={lastKind ?? '—'}
    </p>
    <p class="status" data-testid="ticket-book-status" aria-live="polite">{status}</p>
</div>

<style>
    .book {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .head {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    .head h3 {
        margin: 0;
        font-size: 1.05rem;
    }
    .checklist {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
    }
    .step-pill {
        font-size: 0.76rem;
        font-weight: 600;
        padding: 0.2rem 0.55rem;
        border-radius: 999px;
        border: 1px solid #334155;
        background: #0f172a;
        color: #94a3b8;
    }
    .step-pill.done {
        border-color: color-mix(in srgb, #14b8a6 60%, transparent);
        background: color-mix(in srgb, #14b8a6 18%, #0f172a);
        color: #5eead4;
    }
    .grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 0.5rem;
    }
    .ticket {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        padding: 0.75rem;
        border-radius: 0.4rem;
        border: 2px solid;
        min-height: 64px;
        background: #0f172a;
    }
    .ticket.unused {
        border-color: #5eead4;
        color: #ccfbf1;
    }
    .ticket.used {
        border-color: #fbbf24;
        color: #fef3c7;
    }
    .ticket.burned {
        border-color: #f87171;
        border-style: dashed;
        color: #fecaca;
    }
    .ticket.reused {
        border-color: #ef4444;
        background: color-mix(in srgb, #7f1d1d 35%, #0f172a);
        color: #fecaca;
    }
    .index {
        font-weight: 700;
        font-size: 0.85rem;
    }
    .state {
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
    }
    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        align-items: center;
    }
    .action-with-tip {
        display: inline-flex;
        align-items: center;
        gap: 0.15rem;
    }
    button {
        display: inline-flex;
        align-items: center;
        gap: 0.15rem;
        min-height: 44px;
        padding: 0.4rem 0.75rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: var(--game-accent-800);
        color: #ecfeff;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
    }
    .ghost-btn {
        border-color: #475569;
        background: #0f172a;
        color: #cbd5e1;
    }
    button:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .reuse-alert {
        margin: 0;
        padding: 0.55rem 0.75rem;
        border-radius: 0.4rem;
        border: 1px solid color-mix(in srgb, #ef4444 65%, transparent);
        background: color-mix(in srgb, #7f1d1d 35%, #0f172a);
        color: #fecaca;
        font-size: 0.85rem;
        font-weight: 600;
    }
    .meta,
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
