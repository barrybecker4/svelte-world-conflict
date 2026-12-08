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
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    const keys = shrincsScheme.generateKeys(new SeededRandom(DEMO_SEEDS.ticketBook), {
        ...DEFAULT_TOY_DIAL,
        ticketCount: 4
    });

    let secret = $state<ShrincsSecret>(keys.secret);
    let used = $state<number[]>([]);
    let lastKind = $state<'stateful' | 'fallback' | null>(null);
    let status = $state('Unused tickets ready. Sign uses the next ticket.');

    const legend = [
        { label: 'Unused', color: '#5eead4' },
        { label: 'Used', color: '#fbbf24' },
        { label: 'Burned / untrusted', color: '#f87171', pattern: 'dashed' as const }
    ];

    function ticketState(index: number): 'unused' | 'used' | 'burned' {
        if (!secret.device.stateTrusted && secret.device.policy === 'careful') return 'burned';
        if (used.includes(index) || index < secret.device.nextTicket) return 'used';
        return 'unused';
    }

    function signTicket() {
        const signed = shrincsScheme.sign(secret, `pay-${used.length}`, new SeededRandom(9));
        secret = signed.secret;
        lastKind = signed.signature.kind;
        if (signed.signature.kind === 'stateful') {
            used = [...used, signed.signature.ticketIndex];
            status = `Stateful signature with ticket ${signed.signature.ticketIndex}.`;
            return;
        }
        status = 'Fallback signature (stateless path) — state was not trusted.';
    }

    function restore(policy: WalletPolicy) {
        secret = restoreFromBackup(secret, policy);
        if (policy === 'naive') {
            status = 'Naive restore reset nextTicket to 0 — reuse risk!';
            return;
        }
        status = 'Careful restore marked state untrusted — fallback only.';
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

    <div class="grid" role="list" aria-label="Tickets">
        {#each Array(secret.ticketCount) as _, index}
            {@const state = ticketState(index)}
            <div class="ticket {state}" role="listitem" data-testid={`ticket-${index}`}>
                <span class="index">Ticket {index}</span>
                <span class="state">{state}</span>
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
    </div>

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
    button:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .meta,
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
