import { letterValue } from '../constants';
import type { GameRecord, Tile } from '../types';
import { namedSlots } from './turn';

function remainingTilePoints(rack: Tile[]): number {
    return rack.reduce((sum, t) => sum + letterValue(t.letter, t.letter === ' '), 0);
}

export function applyEndgameScoring(game: GameRecord): void {
    const b = game.babble;
    const slots = namedSlots(game);
    const emptied = slots.find(s => (b.racks[String(s)] ?? []).length === 0 && b.bag.length === 0);

    if (emptied != null) {
        let bonus = 0;
        for (const s of slots) {
            if (s === emptied) continue;
            const pts = remainingTilePoints(b.racks[String(s)] ?? []);
            b.scores[String(s)] = (b.scores[String(s)] ?? 0) - pts;
            bonus += pts;
        }
        b.scores[String(emptied)] = (b.scores[String(emptied)] ?? 0) + bonus;
    } else {
        for (const s of slots) {
            const pts = remainingTilePoints(b.racks[String(s)] ?? []);
            b.scores[String(s)] = (b.scores[String(s)] ?? 0) - pts;
        }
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
