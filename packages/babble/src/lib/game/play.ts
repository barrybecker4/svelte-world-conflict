import { BINGO_BONUS, letterValue } from './constants';
import { validateAndScorePlacement } from './placement';
import { fillRack, shuffle } from './tiles';
import type { GameRecord, PlacementTile, Tile } from './types';

export type PlayOutcome =
    | { ok: true; game: GameRecord }
    | { ok: false; reason: string; invalidWords?: string[] };

function namedSlots(game: GameRecord): number[] {
    return game.players.filter(p => p.name.trim()).map(p => p.slotIndex);
}

function nextTurnSlot(game: GameRecord, fromSlot: number): number {
    const slots = namedSlots(game).sort((a, b) => a - b);
    if (slots.length === 0) return fromSlot;
    const idx = slots.indexOf(fromSlot);
    const next = slots[(idx + 1) % slots.length];
    return next;
}

function armTurnTimer(game: GameRecord, now: number): void {
    const b = game.babble;
    if (b.playMode !== 'turn' || b.turnSeconds == null) {
        b.turnEndsAt = null;
        return;
    }
    b.turnEndsAt = now + b.turnSeconds * 1000;
}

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

function shouldEndAfterPass(game: GameRecord): boolean {
    const slots = namedSlots(game);
    const b = game.babble;
    if (b.playMode === 'turn') {
        return b.consecutivePasses >= slots.length;
    }
    return slots.every(s => b.passedSinceLastPlay.includes(s));
}

function shouldEndAfterPlace(game: GameRecord, slot: number): boolean {
    const b = game.babble;
    const rack = b.racks[String(slot)] ?? [];
    return b.bag.length === 0 && rack.length === 0;
}

export function applyPlace(
    game: GameRecord,
    slot: number,
    placements: PlacementTile[],
    now: number
): PlayOutcome {
    const b = game.babble;
    if (game.status !== 'ACTIVE') return { ok: false, reason: 'Game is not active' };
    if (b.playMode === 'turn' && b.currentPlayerSlot !== slot) {
        return { ok: false, reason: 'Not your turn' };
    }

    const rack = b.racks[String(slot)] ?? [];
    const result = validateAndScorePlacement(b.board, b.premiums, rack, placements, BINGO_BONUS);
    if (!result.ok) {
        return { ok: false, reason: result.reason, invalidWords: result.invalidWords };
    }

    b.board = result.board;
    b.scores[String(slot)] = (b.scores[String(slot)] ?? 0) + result.totalScore;
    b.racks[String(slot)] = rack.filter(t => !result.usedTileIds.includes(t.id));
    const filled = fillRack(b.racks[String(slot)], b.bag);
    b.racks[String(slot)] = filled.rack;
    b.bag = filled.bag;

    b.consecutivePasses = 0;
    b.passedSinceLastPlay = [];
    b.moveHistory.push({
        slotIndex: slot,
        kind: 'place',
        words: result.words,
        score: result.totalScore,
        at: now
    });

    if (shouldEndAfterPlace(game, slot)) {
        applyEndgameScoring(game);
        return { ok: true, game };
    }

    if (b.playMode === 'turn') {
        b.currentPlayerSlot = nextTurnSlot(game, slot);
        armTurnTimer(game, now);
    }

    return { ok: true, game };
}

export function applyPass(game: GameRecord, slot: number, now: number): PlayOutcome {
    const b = game.babble;
    if (game.status !== 'ACTIVE') return { ok: false, reason: 'Game is not active' };
    if (b.playMode === 'turn' && b.currentPlayerSlot !== slot) {
        return { ok: false, reason: 'Not your turn' };
    }

    b.consecutivePasses += 1;
    if (!b.passedSinceLastPlay.includes(slot)) {
        b.passedSinceLastPlay = [...b.passedSinceLastPlay, slot];
    }
    b.moveHistory.push({ slotIndex: slot, kind: 'pass', at: now });

    if (shouldEndAfterPass(game)) {
        applyEndgameScoring(game);
        return { ok: true, game };
    }

    if (b.playMode === 'turn') {
        b.currentPlayerSlot = nextTurnSlot(game, slot);
        armTurnTimer(game, now);
    }

    return { ok: true, game };
}

export function applyExchange(
    game: GameRecord,
    slot: number,
    tileIds: string[],
    now: number
): PlayOutcome {
    const b = game.babble;
    if (game.status !== 'ACTIVE') return { ok: false, reason: 'Game is not active' };
    if (b.playMode === 'turn' && b.currentPlayerSlot !== slot) {
        return { ok: false, reason: 'Not your turn' };
    }
    if (b.bag.length === 0) return { ok: false, reason: 'Bag is empty' };
    if (tileIds.length === 0) return { ok: false, reason: 'Select tiles to exchange' };
    if (tileIds.length > b.bag.length) {
        return { ok: false, reason: 'Not enough tiles in the bag' };
    }

    const rack = b.racks[String(slot)] ?? [];
    const toReturn: Tile[] = [];
    const keep: Tile[] = [];
    const idSet = new Set(tileIds);
    for (const t of rack) {
        if (idSet.has(t.id)) toReturn.push(t);
        else keep.push(t);
    }
    if (toReturn.length !== tileIds.length) {
        return { ok: false, reason: 'Tile not on your rack' };
    }

    const { drawn, bag: afterDraw } = (() => {
        const drawn = b.bag.slice(0, tileIds.length);
        return { drawn, bag: b.bag.slice(tileIds.length) };
    })();

    b.bag = shuffle([...afterDraw, ...toReturn]);
    b.racks[String(slot)] = [...keep, ...drawn];
    b.consecutivePasses = 0;
    b.passedSinceLastPlay = [];
    b.moveHistory.push({ slotIndex: slot, kind: 'exchange', at: now });

    if (b.playMode === 'turn') {
        b.currentPlayerSlot = nextTurnSlot(game, slot);
        armTurnTimer(game, now);
    }

    return { ok: true, game };
}

export function applyTurnTimeoutPass(game: GameRecord, now: number): PlayOutcome | null {
    const b = game.babble;
    if (game.status !== 'ACTIVE' || b.playMode !== 'turn') return null;
    if (b.turnEndsAt == null || now < b.turnEndsAt) return null;
    return applyPass(game, b.currentPlayerSlot, now);
}
