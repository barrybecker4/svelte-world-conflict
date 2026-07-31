import { letterValue } from '../constants';
import { hasLegalPlay } from '../hints/moveFinder';
import type {
    EndReason,
    EndgamePlayerAdjustment,
    EndgameSummary,
    GameRecord,
    MoveRecord,
    Tile
} from '../types';
import { coerceSlotIndex } from './slot';
import { namedSlots } from './turn';

/** Time budget for end-of-game "any legal play?" scan across all seats. */
const NO_MOVES_BUDGET_MS = 800;

function remainingTilePoints(rack: Tile[]): number {
    return rack.reduce((sum, t) => sum + letterValue(t.letter, t.letter === ' '), 0);
}

function rackLetters(rack: Tile[]): string[] {
    return rack.map(t => t.letter);
}

function countEndingPassStreak(history: MoveRecord[], namedCount: number): {
    timeoutCount: number;
    passCount: number;
} {
    let timeoutCount = 0;
    let passCount = 0;
    for (let i = history.length - 1; i >= 0 && timeoutCount + passCount < namedCount; i--) {
        const kind = history[i]?.kind;
        if (kind === 'timeout') timeoutCount += 1;
        else if (kind === 'pass') passCount += 1;
        else break;
    }
    return { timeoutCount, passCount };
}

function passedSlotSet(game: GameRecord): Set<number> {
    const raw = game.babble.passedSinceLastPlay ?? [];
    const set = new Set<number>();
    for (const s of raw) {
        const n = coerceSlotIndex(s);
        if (n != null) set.add(n);
    }
    return set;
}

function applyRackPenaltyEnd(
    game: GameRecord,
    reason: Exclude<EndReason, 'went_out'>,
    adjustments: EndgamePlayerAdjustment[],
    scoresBefore: Record<string, number>,
    slots: number[]
): void {
    const b = game.babble;
    for (const s of slots) {
        const rack = b.racks[String(s)] ?? [];
        const pts = remainingTilePoints(rack);
        const before = scoresBefore[String(s)] ?? 0;
        b.scores[String(s)] = before - pts;
        adjustments.push({
            slotIndex: s,
            rackPoints: pts,
            rackLetters: rackLetters(rack),
            scoreDelta: -pts,
            scoreBefore: before,
            scoreAfter: before - pts
        });
    }
    const streak =
        reason === 'consecutive_passes'
            ? countEndingPassStreak(b.moveHistory, slots.length)
            : { timeoutCount: 0, passCount: 0 };
    b.endSummary = {
        reason,
        wentOutSlot: null,
        timeoutCount: streak.timeoutCount,
        passCount: streak.passCount,
        adjustments
    } satisfies EndgameSummary;
}

export function applyEndgameScoring(
    game: GameRecord,
    reasonHint: EndReason = 'consecutive_passes'
): void {
    const b = game.babble;
    const slots = namedSlots(game).map(s => coerceSlotIndex(s) ?? s);
    const emptied = slots.find(s => (b.racks[String(s)] ?? []).length === 0 && b.bag.length === 0);

    const scoresBefore: Record<string, number> = {};
    for (const s of slots) {
        scoresBefore[String(s)] = b.scores[String(s)] ?? 0;
    }

    const adjustments: EndgamePlayerAdjustment[] = [];

    if (emptied != null) {
        let bonus = 0;
        for (const s of slots) {
            if (s === emptied) continue;
            const rack = b.racks[String(s)] ?? [];
            const pts = remainingTilePoints(rack);
            const before = scoresBefore[String(s)] ?? 0;
            b.scores[String(s)] = before - pts;
            bonus += pts;
            adjustments.push({
                slotIndex: s,
                rackPoints: pts,
                rackLetters: rackLetters(rack),
                scoreDelta: -pts,
                scoreBefore: before,
                scoreAfter: before - pts
            });
        }
        const emptiedBefore = scoresBefore[String(emptied)] ?? 0;
        b.scores[String(emptied)] = emptiedBefore + bonus;
        adjustments.unshift({
            slotIndex: emptied,
            rackPoints: 0,
            rackLetters: [],
            scoreDelta: bonus,
            scoreBefore: emptiedBefore,
            scoreAfter: emptiedBefore + bonus
        });

        b.endSummary = {
            reason: 'went_out',
            wentOutSlot: emptied,
            timeoutCount: 0,
            passCount: 0,
            adjustments
        };
    } else {
        const reason: Exclude<EndReason, 'went_out'> =
            reasonHint === 'no_legal_plays' ? 'no_legal_plays' : 'consecutive_passes';
        applyRackPenaltyEnd(game, reason, adjustments, scoresBefore, slots);
    }

    let best = -Infinity;
    const winners: number[] = [];
    for (const s of slots) {
        const sc = b.scores[String(s)] ?? 0;
        if (sc > best) {
            best = sc;
            winners.length = 0;
            winners.push(s);
        } else if (sc === best) {
            winners.push(s);
        }
    }
    b.winners = winners;
    game.status = 'COMPLETED';
    b.turnEndsAt = null;
}

export function shouldEndAfterPass(game: GameRecord): boolean {
    const slots = namedSlots(game).map(s => coerceSlotIndex(s)).filter((s): s is number => s != null);
    const b = game.babble;
    if (slots.length === 0) return false;
    if (b.playMode === 'turn') {
        return b.consecutivePasses >= slots.length;
    }
    const passed = passedSlotSet(game);
    return slots.every(s => passed.has(s));
}

export function shouldEndAfterPlace(game: GameRecord, slot: number): boolean {
    const b = game.babble;
    const rack = b.racks[String(slot)] ?? [];
    return b.bag.length === 0 && rack.length === 0;
}

/** Bag empty and no named seat has a legal placement (hint move-finder). */
export function shouldEndWhenNoLegalPlays(game: GameRecord): boolean {
    const b = game.babble;
    if (b.bag.length > 0) return false;
    const slots = namedSlots(game);
    if (slots.length === 0) return false;

    const budgetPerSeat = Math.max(100, Math.floor(NO_MOVES_BUDGET_MS / slots.length));
    for (const s of slots) {
        const rack = b.racks[String(s)] ?? [];
        if (hasLegalPlay(b.board, b.premiums, rack, budgetPerSeat)) {
            return false;
        }
    }
    return true;
}

/** Record a pass for async end tracking; always stores numeric slot indexes. */
export function recordAsyncPass(game: GameRecord, slot: number): void {
    const b = game.babble;
    const slotNum = coerceSlotIndex(slot) ?? slot;
    const passed = passedSlotSet(game);
    passed.add(slotNum);
    b.passedSinceLastPlay = [...passed];
}
