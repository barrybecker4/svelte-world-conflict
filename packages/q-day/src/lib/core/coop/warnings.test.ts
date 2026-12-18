import { describe, expect, it } from 'vitest';
import { createFourAiGame } from './createGame';
import { DIFFICULTY_PRESETS, type Difficulty } from './difficulty';
import { resolveEpoch } from './epoch';
import type { CoopState } from './types';
import {
    WARNING_ACTS,
    WARNING_SIGNS,
    drawWarning,
    getWarningSign,
    highestActSeen,
    unlockedActIndex,
    warningsSeen
} from './warnings';
import { SeededRandom } from '../random/seededRandom';

function advanceUntilDone(state: CoopState): CoopState {
    let next = state;
    while (next.phase === 'planning' || next.phase === 'resolving') {
        next = resolveEpoch(next);
        if (next.epoch > 40) break;
    }
    return next;
}

function warningIdsFromRun(state: CoopState): string[] {
    return warningsSeen(state);
}

describe('warning catalog', () => {
    it('has ten signs in four acts with stable order', () => {
        expect(WARNING_SIGNS).toHaveLength(10);
        for (let i = 1; i < WARNING_SIGNS.length; i++) {
            expect(WARNING_SIGNS[i]!.order).toBeGreaterThan(WARNING_SIGNS[i - 1]!.order);
            expect(WARNING_SIGNS[i]!.actIndex).toBeGreaterThanOrEqual(WARNING_SIGNS[i - 1]!.actIndex);
        }
        expect(WARNING_SIGNS.filter(s => s.act === 'academic')).toHaveLength(3);
        expect(WARNING_SIGNS.filter(s => s.act === 'infrastructure')).toHaveLength(2);
        expect(WARNING_SIGNS.filter(s => s.act === 'onchain')).toHaveLength(3);
        expect(WARNING_SIGNS.filter(s => s.act === 'protocol')).toHaveLength(2);
    });

    it('unlocks all four acts before Q-Day on every difficulty', () => {
        for (const difficulty of Object.keys(DIFFICULTY_PRESETS) as Difficulty[]) {
            const { qDayThreshold } = DIFFICULTY_PRESETS[difficulty];
            expect(unlockedActIndex(qDayThreshold, qDayThreshold)).toBe(WARNING_ACTS.protocol.index);
            expect(unlockedActIndex(Math.ceil(qDayThreshold * 0.28), qDayThreshold)).toBeGreaterThanOrEqual(1);
            expect(unlockedActIndex(Math.ceil(qDayThreshold * 0.52), qDayThreshold)).toBeGreaterThanOrEqual(2);
            expect(unlockedActIndex(Math.ceil(qDayThreshold * 0.78), qDayThreshold)).toBeGreaterThanOrEqual(3);
        }
    });
});

describe('drawWarning', () => {
    it('can deal every story on Standard, without repeats, locked acts or rewinding', () => {
        const dealt = new Set<string>();
        for (let seed = 0; seed < 64; seed++) {
            const final = advanceUntilDone(createFourAiGame(seed, 'standard'));
            const seen = new Set<string>();
            let lastAct = -1;
            for (const event of final.log) {
                if (!event.warningId) continue;
                const sign = getWarningSign(event.warningId);
                expect(seen.has(sign.id)).toBe(false);
                expect(sign.actIndex).toBeGreaterThanOrEqual(lastAct);
                expect(sign.actIndex).toBeLessThanOrEqual(unlockedActIndex(event.epoch, final.qDayThreshold));
                lastAct = sign.actIndex;
                seen.add(sign.id);
                dealt.add(sign.id);
            }
        }
        expect(dealt).toEqual(new Set(WARNING_SIGNS.map(sign => sign.id)));
    });

    it('goes quiet when the current act is exhausted instead of unlocking a future act', () => {
        const state = createFourAiGame(1);
        state.quantumLevel = 1;
        for (const sign of WARNING_SIGNS.filter(sign => sign.act === 'academic')) {
            state.log.push({ kind: 'warning', epoch: 1, warningId: sign.id, detail: sign.headline });
        }
        expect(drawWarning(state, new SeededRandom(1))).toBeNull();
    });

    it('is deterministic for the same seed and epoch', () => {
        let a = createFourAiGame(99);
        let b = createFourAiGame(99);
        for (let i = 0; i < 8; i++) {
            a = resolveEpoch(a);
            b = resolveEpoch(b);
        }
        expect(warningsSeen(a)).toEqual(warningsSeen(b));
        expect(a.log).toEqual(b.log);
        expect(resolveEpoch(a)).toBe(a);
    });

    it('keeps act order: never shows act N+1 before act N has appeared', () => {
        for (let seed = 1; seed <= 24; seed++) {
            let state = createFourAiGame(seed);
            const seenActs: number[] = [];
            while (state.phase === 'planning' || state.phase === 'resolving') {
                state = resolveEpoch(state);
                const ids = warningsSeen(state);
                for (const id of ids) {
                    const act = getWarningSign(id).actIndex;
                    if (!seenActs.includes(act)) {
                        if (seenActs.length > 0) {
                            expect(act).toBeLessThanOrEqual(Math.max(...seenActs) + 1);
                        }
                        seenActs.push(act);
                    }
                }
                // Within the sequence of warning ids, act index is non-decreasing.
                for (let i = 1; i < ids.length; i++) {
                    expect(getWarningSign(ids[i]!).actIndex).toBeGreaterThanOrEqual(
                        getWarningSign(ids[i - 1]!).actIndex
                    );
                }
                if (state.epoch > 40) break;
            }
        }
    });

    it('varies across seeds (different cards or quiet epochs)', () => {
        const traces = new Set<string>();
        for (let seed = 1; seed <= 20; seed++) {
            const final = advanceUntilDone(createFourAiGame(seed));
            traces.add(warningIdsFromRun(final).join(','));
        }
        expect(traces.size).toBeGreaterThan(1);
    });

    it('reaches a protocol alarm when the quantum clock runs to Q-Day', () => {
        for (const difficulty of ['easy', 'standard', 'hard'] as Difficulty[]) {
            for (let seed = 1; seed <= 8; seed++) {
                const final = advanceUntilDone(createFourAiGame(seed, difficulty));
                const ids = warningsSeen(final);
                expect(
                    ids.some(id => getWarningSign(id).act === 'protocol'),
                    `expected a protocol warning on ${difficulty} seed ${seed} (got ${ids.join(',')})`
                ).toBe(true);
            }
        }
    });

    it('does not change wallets, bytes, or scheme health beyond the mechanical event', () => {
        let state = createFourAiGame(11);
        // Snapshot mechanics after mechanical draw by comparing two resolve paths:
        // drawWarning itself must not mutate.
        const random = new SeededRandom(state.seed + 997);
        // Burn the mechanical event roll the same way resolveEpoch does.
        random.nextInt(4);
        const before = structuredClone({
            wallets: state.wallets,
            blockBytesRemaining: state.blockBytesRemaining,
            blockBytesPerEpoch: state.blockBytesPerEpoch,
            schemeHealth: state.schemeHealth,
            logLength: state.log.length
        });
        const advanced = {
            ...state,
            epoch: 1,
            quantumLevel: 1,
            sequence: 1
        };
        drawWarning(advanced, random);
        expect(state.wallets).toEqual(before.wallets);
        expect(state.blockBytesRemaining).toBe(before.blockBytesRemaining);
        expect(state.blockBytesPerEpoch).toBe(before.blockBytesPerEpoch);
        expect(state.schemeHealth).toEqual(before.schemeHealth);
        expect(state.log.length).toBe(before.logLength);
    });

    it('catches up missed acts on final approach, then forces protocol on Q-Day', () => {
        let state = createFourAiGame(3, 'hard');
        state = {
            ...state,
            epoch: state.qDayThreshold - 1,
            quantumLevel: state.qDayThreshold - 1,
            sequence: 5,
            log: [
                ...state.log.filter(e => e.kind !== 'warning'),
                {
                    epoch: 1,
                    kind: 'warning',
                    warningId: 'key-breaking-records',
                    detail: 'Research: Shorter key-breaking records'
                },
                {
                    epoch: 2,
                    kind: 'warning',
                    warningId: 'emergency-cert-deprecation',
                    detail: 'Infrastructure: Emergency certificate revocations'
                },
                {
                    epoch: 3,
                    kind: 'warning',
                    warningId: 'canary-wallets-moving',
                    detail: 'On-chain: Canary wallets & forgotten dust moving'
                }
            ]
        };
        const random = new SeededRandom(state.seed + 997);
        const next = {
            ...state,
            epoch: state.epoch + 1,
            quantumLevel: state.quantumLevel + 1,
            sequence: state.sequence + 1
        };
        const sign = drawWarning(next, random);
        expect(sign).not.toBeNull();
        expect(sign!.act).toBe('protocol');
    });

    it('opens the next missed act before jumping to protocol on final approach', () => {
        let state = createFourAiGame(3, 'hard');
        state = {
            ...state,
            epoch: state.qDayThreshold - 1,
            quantumLevel: state.qDayThreshold - 1,
            sequence: 5,
            log: state.log.filter(e => e.kind !== 'warning')
        };
        const random = new SeededRandom(state.seed + 997);
        const next = {
            ...state,
            epoch: state.epoch + 1,
            quantumLevel: state.quantumLevel + 1,
            sequence: state.sequence + 1
        };
        const sign = drawWarning(next, random);
        expect(sign).not.toBeNull();
        expect(sign!.act).toBe('academic');
    });

    it('highestActSeen tracks the latest act in the log', () => {
        expect(highestActSeen([])).toBe(-1);
        expect(highestActSeen(['key-breaking-records'])).toBe(0);
        expect(highestActSeen(['key-breaking-records', 'emergency-cert-deprecation'])).toBe(1);
        expect(highestActSeen(['burn-vs-freeze'])).toBe(3);
    });
});
