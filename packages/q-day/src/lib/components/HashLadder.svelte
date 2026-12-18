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
    import { audioSystem, playSoundSafe, SOUNDS } from '#lib/client/audio/index.js';
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import RangeControl from './lab/RangeControl.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        ontaskcomplete?: (reused: boolean) => void;
    }

    let { ontaskcomplete }: Props = $props();

    const bits = 4;
    const keys = generateWotsKeys(new SeededRandom(DEMO_SEEDS.hashLadder), bits);
    const chainLabels = ['Digit 0', 'Digit 1', 'Checksum 0', 'Checksum 1'];

    let digits = $state([2, 1, 1, 2]);
    let message = $state('pay-alice');
    let signatures = $state<WotsSignature[]>([]);
    let status = $state('Sign a message to reveal a signature rung, then sign a second message to see reuse.');

    const forgeableList = $derived(signatures.length > 0 ? forgeableDigests(signatures, bits) : []);
    const reusedMultiple = $derived(forgeableList.length > 1);

    const legend = [
        { label: 'Revealed signature rung', color: '#fbbf24' },
        { label: 'Reachable upward (to public)', color: '#5eead4' },
        { label: 'Hidden secret below', color: '#334155', pattern: 'dashed' as const }
    ];

    function syncFromMessage() {
        digits = messageToDigits(bits, message);
        status = `Message "${message}" → digits [${digits.join(', ')}]`;
    }

    function recordSignature(text: string) {
        const signature = signWots(keys.secret, text);
        digits = [...signature.digits];
        const nextSignatures = [...signatures, signature];
        signatures = nextSignatures;
        const forgeableCount = forgeableDigests(nextSignatures, bits).length;
        if (nextSignatures.length === 1) {
            status = `Signed "${text}" (1 signature: ${forgeableCount} valid digest of ${1 << bits} — safe). Sign a different message to see reuse!`;
            playSoundSafe(audioSystem, SOUNDS.SIGN);
            ontaskcomplete?.(false);
        } else if (forgeableCount > 1) {
            status = `Reused ladder! ${nextSignatures.length} signatures leave ${forgeableCount} forgeable digests (of ${1 << bits}).`;
            playSoundSafe(audioSystem, SOUNDS.FORGED);
            ontaskcomplete?.(true);
        } else {
            status = `Signed "${text}" — same digest as before (${forgeableCount} forgeable). Try a different message like "pay-bob".`;
            playSoundSafe(audioSystem, SOUNDS.SIGN);
            ontaskcomplete?.(false);
        }
    }

    function signOnce() {
        recordSignature(message);
    }

    function signDifferentMessage() {
        const alt = message === 'pay-bob' ? 'pay-carol' : 'pay-bob';
        message = alt;
        recordSignature(alt);
    }

    function resetLadder() {
        signatures = [];
        digits = [2, 1, 1, 2];
        status = 'Ladder reset. Sign a message to reveal a signature rung.';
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

    <div class="checklist" aria-label="Exploration goals">
        <span class="step-pill" class:done={signatures.length >= 1}>
            {signatures.length >= 1 ? '✓' : '1.'} Sign one message
        </span>
        <span class="step-pill" class:done={reusedMultiple}>
            {reusedMultiple ? '✓' : '2.'} Reuse ladder on a 2nd message (bonus)
        </span>
    </div>

    <div class="controls">
        <label class="msg">
            Message
            <input data-testid="hash-ladder-message" bind:value={message} />
        </label>
        <button type="button" data-testid="hash-ladder-from-message" onclick={syncFromMessage}>
            Digits from message
        </button>
        <button type="button" data-testid="hash-ladder-sign" onclick={signOnce}>Sign</button>
        {#if signatures.length >= 1 && !reusedMultiple}
            <button type="button" class="warn-btn" data-testid="hash-ladder-reuse" onclick={signDifferentMessage}>
                Reuse with "{message === 'pay-bob' ? 'pay-carol' : 'pay-bob'}"
            </button>
        {/if}
        {#if signatures.length > 0}
            <button type="button" data-testid="hash-ladder-reset" onclick={resetLadder}>Reset</button>
        {/if}
    </div>

    <div class="digit-controls">
        {#each digits as _, chainIndex}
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

    {#if reusedMultiple}
        <p class="reuse-alert" data-testid="hash-ladder-reuse-alert">
            Reuse trap triggered: {forgeableList.length} of {1 << bits} digests can now be forged without the secret!
        </p>
    {/if}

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
    .warn-btn {
        border-color: #f59e0b;
        background: color-mix(in srgb, #92400e 65%, #0f172a);
        color: #fef3c7;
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
