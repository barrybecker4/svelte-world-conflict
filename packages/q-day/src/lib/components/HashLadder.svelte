<script lang="ts">
    import {
        WOTS_CHAIN_COUNT,
        WOTS_CHAIN_LENGTH,
        WOTS_DIGIT_MAX,
        advanceChain,
        forgeableDigests,
        generateWotsKeys,
        messageToDigits,
        signWots,
        SeededRandom,
        type WotsSignature
    } from '#lib/core/index.js';
    import { DEMO_SEEDS } from './catalog/demoSeeds';
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import RangeControl from './lab/RangeControl.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    const bits = 4;
    const keys = generateWotsKeys(new SeededRandom(DEMO_SEEDS.hashLadder), bits);
    const chainLabels = ['Digit 0', 'Digit 1', 'Checksum 0', 'Checksum 1'];

    let digits = $state([2, 1, 1, 2]);
    let message = $state('pay-alice');
    let signatures = $state<WotsSignature[]>([]);
    let status = $state('Set digits or sign a message to reveal a signature rung.');

    const legend = [
        { label: 'Revealed signature rung', color: '#fbbf24' },
        { label: 'Reachable upward (to public)', color: '#5eead4' },
        { label: 'Hidden secret below', color: '#334155', pattern: 'dashed' as const }
    ];

    function syncFromMessage() {
        digits = messageToDigits(bits, message);
        status = `Message "${message}" → digits [${digits.join(', ')}]`;
    }

    function signOnce() {
        const signature = signWots(keys.secret, message);
        digits = [...signature.digits];
        const nextSignatures = [...signatures, signature];
        signatures = nextSignatures;
        const forgeableCount = forgeableDigests(nextSignatures, bits).length;
        if (nextSignatures.length === 1) {
            status = `Signed "${message}" (1 signature: ${forgeableCount} valid digest of ${1 << bits} — safe). Sign a different message to see reuse.`;
        } else {
            status = `Reused ladder! ${nextSignatures.length} signatures leave ${forgeableCount} forgeable digests (of ${1 << bits}).`;
        }
    }

    function resetLadder() {
        signatures = [];
        digits = [2, 1, 1, 2];
        status = 'Ladder reset. Set digits or sign a message to reveal a signature rung.';
    }

    function rungValue(chainIndex: number, step: number): number {
        return advanceChain(bits, keys.secret.chainStarts[chainIndex]!, chainIndex, 0, step);
    }
</script>

<div class="ladder" data-testid="hash-ladder">
    <header class="head">
        <ToyBadge />
        <h3>Hash ladder (WOTS)</h3>
        <ExplainTip
            text="WOTS (Winternitz One-Time Signature): each chain is a one-way hash ladder from secret (s0) up to public (s3). Signing reveals one rung; an attacker can hash upward to the public end, never downward to the secret."
            testid="hash-ladder-tip"
        />
    </header>

    <div class="controls">
        <label class="msg">
            Message
            <input data-testid="hash-ladder-message" bind:value={message} />
        </label>
        <button type="button" data-testid="hash-ladder-from-message" onclick={syncFromMessage}>
            Digits from message
        </button>
        <button type="button" data-testid="hash-ladder-sign" onclick={signOnce}>Sign</button>
        {#if signatures.length > 0}
            <button type="button" data-testid="hash-ladder-reset" onclick={resetLadder}>Reset</button>
        {/if}
    </div>

    <div class="digit-controls">
        {#each digits as digit, chainIndex}
            <RangeControl
                label={chainLabels[chainIndex]!}
                min={0}
                max={WOTS_DIGIT_MAX}
                bind:value={digits[chainIndex]}
                tip={chainIndex >= 2
                    ? 'Checksum digits catch edits to the message digits.'
                    : 'Message digit for this chain (0–3).'}
                testid={`hash-ladder-digit-${chainIndex}`}
            />
        {/each}
    </div>

    <div class="chains" aria-label="Four WOTS hash chains">
        {#each Array(WOTS_CHAIN_COUNT) as _, chainIndex}
            <div class="chain" data-testid={`hash-ladder-chain-${chainIndex}`}>
                <span class="chain-label">{chainLabels[chainIndex]}</span>
                {#each Array(WOTS_CHAIN_LENGTH + 1) as __, step}
                    {@const revealed = step === digits[chainIndex]!}
                    {@const reachable = step > digits[chainIndex]!}
                    {@const visible = revealed || reachable}
                    <div
                        class="rung"
                        class:revealed
                        class:reachable
                        title={visible
                            ? `Chain ${chainIndex} step ${step}: ${rungValue(chainIndex, step)}`
                            : `Chain ${chainIndex} step ${step}: hidden below revealed rung`}
                    >
                        <span class="step">
                            {step === 0 ? 's0 (sec)' : step === WOTS_CHAIN_LENGTH ? `s${step} (pub)` : `s${step}`}
                        </span>
                        <span class="val">{visible ? rungValue(chainIndex, step) : '·'}</span>
                    </div>
                {/each}
            </div>
        {/each}
    </div>

    <PlotLegend items={legend} testid="hash-ladder-legend" />
    <p class="status" data-testid="hash-ladder-status" aria-live="polite">{status}</p>
</div>

<style>
    .ladder {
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
    .controls,
    .digit-controls {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        align-items: end;
    }
    .msg {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 0.85rem;
        color: #cbd5e1;
    }
    .msg input {
        min-height: 44px;
        padding: 0.4rem 0.6rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #f8fafc;
    }
    button {
        min-height: 44px;
        padding: 0.4rem 0.85rem;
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
    .chains {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 0.5rem;
    }
    .chain {
        display: flex;
        flex-direction: column-reverse;
        gap: 0.25rem;
        padding: 0.4rem;
        border-radius: 0.4rem;
        background: #0f172a;
        border: 1px solid #334155;
    }
    .chain-label {
        font-size: 0.7rem;
        font-weight: 700;
        color: #94a3b8;
        text-align: center;
        margin-bottom: 0.25rem;
    }
    .rung {
        display: flex;
        justify-content: space-between;
        gap: 0.25rem;
        padding: 0.35rem 0.4rem;
        border-radius: 0.25rem;
        border: 1px dashed #475569;
        color: #64748b;
        font-size: 0.75rem;
    }
    .rung.revealed {
        border-style: solid;
        border-color: #fbbf24;
        background: color-mix(in srgb, #fbbf24 18%, #0f172a);
        color: #fef3c7;
    }
    .rung.reachable {
        border-style: solid;
        border-color: #5eead4;
        background: color-mix(in srgb, #5eead4 16%, #0f172a);
        color: #ccfbf1;
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
    @media (max-width: 640px) {
        .chains {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }
</style>
