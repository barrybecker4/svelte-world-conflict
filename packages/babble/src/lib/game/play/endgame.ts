import { letterValue } from '../constants';
import type {
    EndgamePlayerAdjustment,
    EndgameSummary,
    GameRecord,
    MoveRecord,
    Tile
} from '../types';
import { namedSlots } from './turn';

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

export function applyEndgameScoring(game: GameRecord): void {
    const b = game.babble;
    const slots = namedSlots(game);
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
        const streak = countEndingPassStreak(b.moveHistory, slots.length);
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
        b.endSummary = {
            reason: 'consecutive_passes',
            wentOutSlot: null,
            timeoutCount: streak.timeoutCount,
            passCount: streak.passCount,
            adjustments
        } satisfies EndgameSummary;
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
    const slots = namedSlots(game);
    const b = game.babble;
    if (b.playMode === 'turn') {
        return b.consecutivePasses >= slots.length;
    }
    return slots.every(s => b.passedSinceLastPlay.includes(s));
}

export function shouldEndAfterPlace(game: GameRecord, slot: number): boolean {
    const b = game.babble;
    const rack = b.racks[String(slot)] ?? [];
    return b.bag.length === 0 && rack.length === 0;
}
