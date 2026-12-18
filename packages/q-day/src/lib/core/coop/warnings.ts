import type { SeededRandom } from '../random/seededRandom';
import type { CoopState, EpochEvent, WarningId } from './types';

export type { WarningId };

export type WarningActId = 'academic' | 'infrastructure' | 'onchain' | 'protocol';

export interface WarningSign {
    id: WarningId;
    act: WarningActId;
    /** 0–3 act order. */
    actIndex: number;
    /** Order within the full deck (and within the act). */
    order: number;
    headline: string;
    body: string;
    watchFor: string;
    imagePath: string;
}

export const WARNING_ACTS: Record<
    WarningActId,
    { id: WarningActId; index: number; label: string; shortLabel: string }
> = {
    academic: {
        id: 'academic',
        index: 0,
        label: 'Academic & AI research',
        shortLabel: 'Research'
    },
    infrastructure: {
        id: 'infrastructure',
        index: 1,
        label: 'Web2 & infrastructure',
        shortLabel: 'Infrastructure'
    },
    onchain: {
        id: 'onchain',
        index: 2,
        label: 'On-chain & markets',
        shortLabel: 'On-chain'
    },
    protocol: {
        id: 'protocol',
        index: 3,
        label: 'Bitcoin governance',
        shortLabel: 'Protocol'
    }
};

/** Progress of quantumLevel / qDayThreshold that unlocks each act (inclusive). */
const ACT_UNLOCK_THRESHOLDS = [0, 0.28, 0.52, 0.78] as const;

/** Chance to linger (quiet epoch or extra card in current act) instead of advancing. */
const LINGER_CHANCE = 0.35;

export const WARNING_SIGNS: readonly WarningSign[] = [
    {
        id: 'key-breaking-records',
        act: 'academic',
        actIndex: 0,
        order: 0,
        headline: 'Shorter key-breaking records',
        body: 'Labs publish peer-reviewed factoring of larger RSA integers, or solve smaller elliptic-curve discrete log problems. Cracking a 128-bit or 160-bit curve — still far below Bitcoin’s 256-bit secp256k1 — would show the scaling math works in practice.',
        watchFor: 'Peer-reviewed papers or lab announcements that raise the largest broken classical key size.',
        imagePath: '/images/warnings/key-breaking-records.jpg'
    },
    {
        id: 'logical-qubit-leaps',
        act: 'academic',
        actIndex: 0,
        order: 1,
        headline: 'Logical qubit & error-correction leaps',
        body: 'Physical qubit counts are noisy; logical (error-corrected) qubits are the real readiness metric. Crossing from dozens of logical qubits into the hundreds or low thousands — especially with algorithm work that shrinks Shor’s overhead — signals hardware catching up.',
        watchFor: 'Credible claims of many logical qubits plus lower qubit cost for factoring or ECDLP.',
        imagePath: '/images/warnings/logical-qubit-leaps.jpg'
    },
    {
        id: 'ai-curve-shortcuts',
        act: 'academic',
        actIndex: 0,
        order: 2,
        headline: 'AI proofs & non-quantum shortcuts',
        body: 'If AI systems find structural weaknesses in standard curves (NIST P-256, secp256k1) or related proof systems, cryptographers and agencies may urge immediate migration even without a large quantum machine.',
        watchFor: 'Coordinated disclosures from AI labs, cryptographers, and standards bodies urging urgent migration.',
        imagePath: '/images/warnings/ai-curve-shortcuts.jpg'
    },
    {
        id: 'emergency-cert-deprecation',
        act: 'infrastructure',
        actIndex: 1,
        order: 3,
        headline: 'Emergency certificate revocations',
        body: 'Banks and governments move carefully, but cloud and browser vendors can ship out-of-band updates overnight. Emergency deprecation of classical TLS certificates ahead of planned 2027–2030 timelines would mean the Web2 stack is treating classical crypto as already unsafe.',
        watchFor: 'Cloud providers or browser vendors forcing classical certificate retirement early.',
        imagePath: '/images/warnings/emergency-cert-deprecation.jpg'
    },
    {
        id: 'harvest-now-decrypt-later',
        act: 'infrastructure',
        actIndex: 1,
        order: 4,
        headline: '“Harvest now, decrypt later” leaks',
        body: 'Adversaries can store encrypted traffic for years and wait for better decryption. Public leaks of old diplomatic or corporate communications that were intercepted long ago would prove someone already holds a working decryption capability in secret.',
        watchFor: 'Sudden publication of years-old intercepted traffic that was previously unreadable.',
        imagePath: '/images/warnings/harvest-now-decrypt-later.jpg'
    },
    {
        id: 'canary-wallets-moving',
        act: 'onchain',
        actIndex: 2,
        order: 5,
        headline: 'Canary wallets & forgotten dust moving',
        body: 'Researchers keep small “canary” addresses meant to be cracked first. Even more telling: long-dormant low-value P2PK outputs or early block rewards consolidating into modern SegWit or Taproot addresses without fanfare — before anyone touches Satoshi-scale holdings.',
        watchFor: 'Quiet movement of canary or 2009–2011 dust into fresh modern address types.',
        imagePath: '/images/warnings/canary-wallets-moving.jpg'
    },
    {
        id: 'exposed-key-consolidation',
        act: 'onchain',
        actIndex: 2,
        order: 6,
        headline: 'Spike in exposed-key consolidation',
        body: 'Millions of BTC sit where the public key is already visible on-chain (old P2PK or reused addresses). A sudden fee surge as institutions and whales sweep into fresh unexposed P2TR addresses would mean large players believe the migration window is closing.',
        watchFor: 'Massive fee-driven sweeps from reused or P2PK addresses into new Taproot outputs.',
        imagePath: '/images/warnings/exposed-key-consolidation.jpg'
    },
    {
        id: 'mempool-front-running',
        act: 'onchain',
        actIndex: 2,
        order: 7,
        headline: 'Mempool front-running & fee anomalies',
        body: 'Spending from a standard modern address reveals the public key in the mempool for about ten minutes. An ultra-fast attacker could forge a competing higher-fee spend before confirmation. Mysterious replacements hijacking valid spends would mean Q-Day has effectively arrived for in-flight transactions.',
        watchFor: 'High-fee replacement transactions that steal spends while they wait in the mempool.',
        imagePath: '/images/warnings/mempool-front-running.jpg'
    },
    {
        id: 'emergency-soft-fork',
        act: 'protocol',
        actIndex: 3,
        order: 8,
        headline: 'Emergency soft-fork proposals',
        body: 'Bitcoin upgrades are famously slow. If core developers suddenly rally around a fast-tracked BIP for post-quantum signatures (lattice-based or hash-based), the threat is no longer treated as theoretical.',
        watchFor: 'Emergency BIPs that prioritize post-quantum signature schemes over the usual caution.',
        imagePath: '/images/warnings/emergency-soft-fork.jpg'
    },
    {
        id: 'burn-vs-freeze',
        act: 'protocol',
        actIndex: 3,
        order: 9,
        headline: 'The “burn vs freeze” civil war',
        body: 'Lost coins cannot migrate. The network may face a bitter choice: let a quantum forger steal millions of coins, or invalidate old unspent outputs by freezing or burning them — breaking a core immutability principle either way.',
        watchFor: 'Intense debate over freezing or burning Satoshi-era and lost coins to stop a quantum forger.',
        imagePath: '/images/warnings/burn-vs-freeze.jpg'
    }
] as const;

const BY_ID = new Map(WARNING_SIGNS.map(sign => [sign.id, sign]));

export function getWarningSign(id: WarningId): WarningSign {
    const sign = BY_ID.get(id);
    if (!sign) throw new Error(`Unknown warning id: ${id}`);
    return sign;
}

export function warningLogDetail(sign: WarningSign): string {
    const act = WARNING_ACTS[sign.act];
    return `${act.shortLabel}: ${sign.headline}`;
}

export function warningsSeen(state: CoopState): WarningId[] {
    const ids: WarningId[] = [];
    for (const entry of state.log) {
        if (entry.kind === 'warning' && entry.warningId) {
            ids.push(entry.warningId);
        }
    }
    return ids;
}

export function highestActSeen(seen: readonly WarningId[]): number {
    let max = -1;
    for (const id of seen) {
        const sign = BY_ID.get(id);
        if (sign && sign.actIndex > max) max = sign.actIndex;
    }
    return max;
}

export function unlockedActIndex(quantumLevel: number, qDayThreshold: number): number {
    if (qDayThreshold <= 0) return WARNING_ACTS.protocol.index;
    const progress = quantumLevel / qDayThreshold;
    let unlocked = 0;
    for (let i = 0; i < ACT_UNLOCK_THRESHOLDS.length; i++) {
        if (progress >= ACT_UNLOCK_THRESHOLDS[i]!) unlocked = i;
    }
    return unlocked;
}

function nextInAct(seen: readonly WarningId[], actIndex: number): WarningSign | null {
    const seenSet = new Set(seen);
    for (const sign of WARNING_SIGNS) {
        if (sign.actIndex !== actIndex) continue;
        if (!seenSet.has(sign.id)) return sign;
    }
    return null;
}

function nextUnseenOverall(seen: readonly WarningId[]): WarningSign | null {
    const seenSet = new Set(seen);
    for (const sign of WARNING_SIGNS) {
        if (!seenSet.has(sign.id)) return sign;
    }
    return null;
}

function isFinalApproach(quantumLevel: number, qDayThreshold: number): boolean {
    return quantumLevel >= qDayThreshold - 1;
}

function hasProtocolAlarm(seen: readonly WarningId[]): boolean {
    return seen.some(id => {
        const sign = BY_ID.get(id);
        return sign?.act === 'protocol';
    });
}

/**
 * Pick the next illustrative Q-Day warning for this epoch, or null for a quiet tick.
 * Mutates nothing; caller appends the log entry. Deterministic given `random` + state.
 * Never opens act N+1 before act N has shown at least one card.
 */
export function drawWarning(state: CoopState, random: SeededRandom): WarningSign | null {
    const seen = warningsSeen(state);
    const unlocked = unlockedActIndex(state.quantumLevel, state.qDayThreshold);
    const highestSeen = highestActSeen(seen);
    const protocolIndex = WARNING_ACTS.protocol.index;
    const finalApproach = isFinalApproach(state.quantumLevel, state.qDayThreshold);
    const qDayTick = state.quantumLevel >= state.qDayThreshold;

    // Catch up any missed act before unlocking further (and before a protocol force).
    if (unlocked >= highestSeen + 2) {
        const catchUpAct = Math.max(0, highestSeen + 1);
        const forced = nextInAct(seen, catchUpAct);
        if (forced) return forced;
    }

    // Last steps: ensure a protocol alarm, but open missed acts first unless Q-Day itself.
    if (!hasProtocolAlarm(seen) && (finalApproach || qDayTick)) {
        if (!qDayTick && highestSeen + 1 < protocolIndex) {
            const catchUp = nextInAct(seen, highestSeen + 1);
            if (catchUp) return catchUp;
        }
        const protocol = nextInAct(seen, protocolIndex);
        if (protocol) return protocol;
        return WARNING_SIGNS.find(s => s.act === 'protocol') ?? null;
    }

    // Linger: quiet epoch or one more card in the current (already-opened) act.
    if (!finalApproach && random.next() < LINGER_CHANCE) {
        if (highestSeen < 0) {
            if (unlocked >= 0 && random.next() < 0.5) {
                return nextInAct(seen, 0);
            }
            return null;
        }
        const lingerCard = nextInAct(seen, highestSeen);
        if (lingerCard && random.next() < 0.55) return lingerCard;
        return null;
    }

    // Advance at most one act ahead of what has been shown.
    const targetAct = Math.min(unlocked, Math.max(0, highestSeen + 1));
    const fromTarget = nextInAct(seen, targetAct);
    if (fromTarget) return fromTarget;

    if (unlocked > targetAct) {
        const nextAct = Math.min(unlocked, targetAct + 1);
        const fromNext = nextInAct(seen, nextAct);
        if (fromNext) return fromNext;
    }
    return nextUnseenOverall(seen);
}

export function warningEvent(state: CoopState, sign: WarningSign): EpochEvent {
    return {
        epoch: state.epoch,
        kind: 'warning',
        warningId: sign.id,
        detail: warningLogDetail(sign)
    };
}
