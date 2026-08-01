import type {
    AttrValue,
    GameRecord,
    MatchwiseCard,
    MatchwiseFoundMatch,
    MatchwiseGameState,
    MatchwiseSettings
} from './types';
import {
    CARDS_PER_REFILL,
    INITIAL_VISIBLE_CARDS,
    MAX_VISIBLE_CARDS,
    RECENT_CLAIMS_CAP
} from './constants';
import { normalizeSettings } from './gameOptions';
import { isTimedExpired } from './timer';
import { formatTraitValues, TRAIT_KEYS, TRAIT_LABELS } from './traitLabels';

export function encodeCardId(count: AttrValue, glyph: AttrValue, hue: AttrValue, fill: AttrValue): string {
    return `${count}${glyph}${hue}${fill}`;
}

export function createFullDeck(): MatchwiseCard[] {
    const cards: MatchwiseCard[] = [];
    for (let count = 0; count < 3; count++) {
        for (let glyph = 0; glyph < 3; glyph++) {
            for (let hue = 0; hue < 3; hue++) {
                for (let fill = 0; fill < 3; fill++) {
                    const c = count as AttrValue;
                    const g = glyph as AttrValue;
                    const h = hue as AttrValue;
                    const f = fill as AttrValue;
                    cards.push({ id: encodeCardId(c, g, h, f), count: c, glyph: g, hue: h, fill: f });
                }
            }
        }
    }
    return cards;
}

export function shuffleIds(ids: string[], random: () => number = Math.random): string[] {
    const out = [...ids];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
}

export function isMatch(cards: [MatchwiseCard, MatchwiseCard, MatchwiseCard]): boolean {
    const attrs: Array<keyof Pick<MatchwiseCard, 'count' | 'glyph' | 'hue' | 'fill'>> = [
        'count',
        'glyph',
        'hue',
        'fill'
    ];
    for (const attr of attrs) {
        const a = cards[0][attr];
        const b = cards[1][attr];
        const c = cards[2][attr];
        const allSame = a === b && b === c;
        const allDifferent = a !== b && b !== c && a !== c;
        if (!allSame && !allDifferent) return false;
    }
    return true;
}

const INVALID_MATCH_SUFFIX = 'Each trait must be all alike or all different.';

export function describeInvalidMatch(cards: [MatchwiseCard, MatchwiseCard, MatchwiseCard]): string | null {
    if (isMatch(cards)) return null;

    const failures: string[] = [];
    for (const attr of TRAIT_KEYS) {
        const values = [cards[0][attr], cards[1][attr], cards[2][attr]] as [AttrValue, AttrValue, AttrValue];
        const allSame = values[0] === values[1] && values[1] === values[2];
        const allDifferent = values[0] !== values[1] && values[1] !== values[2] && values[0] !== values[2];
        if (!allSame && !allDifferent) {
            const label = TRAIT_LABELS[attr];
            failures.push(`${label.charAt(0).toUpperCase()}${label.slice(1)} is mixed (${formatTraitValues(attr, values)})`);
        }
    }

    if (failures.length === 0) return null;
    return `${failures.join('; ')}. ${INVALID_MATCH_SUFFIX}`;
}

export interface InvalidTraitFailure {
    trait: (typeof TRAIT_KEYS)[number];
    label: string;
    valuesLabel: string;
}

export function listInvalidTraitFailures(
    cards: [MatchwiseCard, MatchwiseCard, MatchwiseCard]
): InvalidTraitFailure[] {
    if (isMatch(cards)) return [];
    const failures: InvalidTraitFailure[] = [];
    for (const attr of TRAIT_KEYS) {
        const values = [cards[0][attr], cards[1][attr], cards[2][attr]] as [AttrValue, AttrValue, AttrValue];
        const allSame = values[0] === values[1] && values[1] === values[2];
        const allDifferent = values[0] !== values[1] && values[1] !== values[2] && values[0] !== values[2];
        if (!allSame && !allDifferent) {
            failures.push({
                trait: attr,
                label: TRAIT_LABELS[attr],
                valuesLabel: formatTraitValues(attr, values)
            });
        }
    }
    return failures;
}

export function countVisibleCards(state: MatchwiseGameState): number {
    return state.visibleCardIds.filter((id): id is string => id !== null).length;
}

export function getOccupiedSlotIndices(state: MatchwiseGameState): number[] {
    const indices: number[] = [];
    for (let i = 0; i < state.visibleCardIds.length; i++) {
        if (state.visibleCardIds[i] !== null) indices.push(i);
    }
    return indices;
}

export function getVisibleCards(state: MatchwiseGameState): MatchwiseCard[] {
    return state.visibleCardIds
        .filter((id): id is string => id !== null)
        .map(id => state.cardsById[id])
        .filter((c): c is MatchwiseCard => !!c);
}

export function getBoardSlots(state: MatchwiseGameState): (MatchwiseCard | null)[] {
    return state.visibleCardIds.map(id => (id !== null ? (state.cardsById[id] ?? null) : null));
}

export function hasMatchOnBoard(state: MatchwiseGameState): boolean {
    return findFirstMatch(state) !== null;
}

export function findFirstMatch(state: MatchwiseGameState): [string, string, string] | null {
    return findAllMatches(state)[0] ?? null;
}

export function findAllMatches(state: MatchwiseGameState): Array<[string, string, string]> {
    const visible = getVisibleCards(state);
    const matches: Array<[string, string, string]> = [];
    for (let i = 0; i < visible.length; i++) {
        for (let j = i + 1; j < visible.length; j++) {
            for (let k = j + 1; k < visible.length; k++) {
                const triad: [MatchwiseCard, MatchwiseCard, MatchwiseCard] = [visible[i]!, visible[j]!, visible[k]!];
                if (isMatch(triad)) {
                    matches.push([triad[0].id, triad[1].id, triad[2].id]);
                }
            }
        }
    }
    return matches;
}

function findNextEmptySlotIndex(state: MatchwiseGameState): number | null {
    for (let i = 0; i < state.visibleCardIds.length; i++) {
        if (state.visibleCardIds[i] === null) return i;
    }
    return null;
}

function dealFromDeck(state: MatchwiseGameState, count: number): number {
    let dealt = 0;
    while (dealt < count && state.deckCardIds.length > 0 && countVisibleCards(state) < MAX_VISIBLE_CARDS) {
        const next = state.deckCardIds.shift();
        if (!next) break;
        const emptyIndex = findNextEmptySlotIndex(state);
        if (emptyIndex !== null) {
            state.visibleCardIds[emptyIndex] = next;
        } else {
            state.visibleCardIds.push(next);
        }
        dealt++;
    }
    return dealt;
}

function collapseBoardToBaseIfMatched(state: MatchwiseGameState): void {
    if (!hasMatchOnBoard(state)) return;

    while (state.visibleCardIds.length > INITIAL_VISIBLE_CARDS) {
        const extraIndex = state.visibleCardIds.length - 1;
        const id = state.visibleCardIds[extraIndex];
        if (id !== null) {
            state.deckCardIds.unshift(id);
        }
        state.visibleCardIds.pop();
    }

    while (countVisibleCards(state) < INITIAL_VISIBLE_CARDS && state.deckCardIds.length > 0) {
        dealFromDeck(state, 1);
    }
}

export function autoDealIfNoMatch(state: MatchwiseGameState): void {
    while (
        countVisibleCards(state) < MAX_VISIBLE_CARDS &&
        state.deckCardIds.length > 0 &&
        !hasMatchOnBoard(state)
    ) {
        const dealt = dealFromDeck(state, CARDS_PER_REFILL);
        if (dealt === 0) break;
    }
}

/** Classic deck-exhaustion end (also used as first-to-N fallback). */
export function isClassicBoardExhausted(state: MatchwiseGameState): boolean {
    return state.deckCardIds.length === 0 && !hasMatchOnBoard(state);
}

export function isGameOver(state: MatchwiseGameState, now = Date.now()): boolean {
    if (isTimedExpired(state.endsAt, now)) return true;
    const target = state.targetMatches;
    if (target != null) {
        for (const count of Object.values(state.validClaimsBySlot)) {
            if (count >= target) return true;
        }
        return isClassicBoardExhausted(state);
    }
    return isClassicBoardExhausted(state);
}

export function determineWinnerSlots(game: GameRecord): number[] {
    let best = -1;
    const winners: number[] = [];
    for (const player of game.players) {
        if (!player.name.trim()) continue;
        const score = game.matchwise.scores[String(player.slotIndex)] ?? 0;
        if (score > best) {
            best = score;
            winners.length = 0;
            winners.push(player.slotIndex);
        } else if (score === best && best >= 0) {
            winners.push(player.slotIndex);
        }
    }
    return winners;
}

export function completeGameByScore(game: GameRecord): void {
    game.status = 'COMPLETED';
    game.matchwise.winnerSlots = determineWinnerSlots(game);
}

export function completeGameWithWinners(game: GameRecord, winnerSlots: number[]): void {
    game.status = 'COMPLETED';
    game.matchwise.winnerSlots = winnerSlots;
}

/** Complete a timed game if the deadline has passed. Returns true if completed. */
export function expireTimedGameIfNeeded(game: GameRecord, now = Date.now()): boolean {
    if (game.status !== 'ACTIVE') return false;
    if (!isTimedExpired(game.matchwise.endsAt, now)) return false;
    completeGameByScore(game);
    return true;
}

export function createInitialMatchwiseState(settings?: Partial<MatchwiseSettings>): MatchwiseGameState {
    const resolved = normalizeSettings(settings);
    return {
        settings: resolved,
        cardsById: {},
        visibleCardIds: [],
        deckCardIds: [],
        scores: {},
        validClaimsBySlot: {},
        invalidClaimsBySlot: {},
        lastScorerSlot: null,
        winnerSlots: null,
        claimSeq: 0,
        lastClaim: null,
        recentClaims: [],
        foundMatchesBySlot: {},
        endsAt: null,
        targetMatches: null
    };
}

export function beginMatchwiseGame(game: GameRecord, now = Date.now()): void {
    const deck = createFullDeck();
    const cardsById: Record<string, MatchwiseCard> = {};
    for (const card of deck) {
        cardsById[card.id] = card;
    }
    const shuffled = shuffleIds(deck.map(c => c.id));
    const visibleCardIds: (string | null)[] = shuffled.slice(0, INITIAL_VISIBLE_CARDS);
    const deckCardIds = shuffled.slice(INITIAL_VISIBLE_CARDS);
    const scores: Record<string, number> = {};
    const validClaimsBySlot: Record<string, number> = {};
    const invalidClaimsBySlot: Record<string, number> = {};
    for (const player of game.players) {
        if (player.name.trim()) {
            const key = String(player.slotIndex);
            scores[key] = 0;
            validClaimsBySlot[key] = 0;
            invalidClaimsBySlot[key] = 0;
        }
    }
    const settings = normalizeSettings(game.matchwise.settings);
    let endsAt: number | null = null;
    let targetMatches: number | null = null;
    if (settings.endCondition === 'timed') {
        const seconds = settings.timedSeconds ?? 300;
        endsAt = now + seconds * 1000;
    }
    if (settings.endCondition === 'firstToN') {
        targetMatches = settings.firstToN ?? 7;
    }

    const state: MatchwiseGameState = {
        settings,
        cardsById,
        visibleCardIds,
        deckCardIds,
        scores,
        validClaimsBySlot,
        invalidClaimsBySlot,
        lastScorerSlot: null,
        winnerSlots: null,
        claimSeq: 0,
        lastClaim: null,
        recentClaims: [],
        foundMatchesBySlot: {},
        endsAt,
        targetMatches
    };
    autoDealIfNoMatch(state);
    game.matchwise = state;
}

export type ClaimResult =
    | { ok: true; pointsDelta: 1; reason?: undefined }
    | { ok: false; pointsDelta: 0 | -1; reason: string };

function recordClaimEvent(
    state: MatchwiseGameState,
    slotIndex: number,
    cardIds: [string, string, string],
    valid: boolean,
    slotsBefore: (string | null)[]
): void {
    state.claimSeq += 1;
    const event = {
        seq: state.claimSeq,
        slotIndex,
        cardIds,
        valid,
        at: Date.now(),
        slotsBefore: [...slotsBefore]
    };
    state.lastClaim = event;
    const recent = state.recentClaims ?? [];
    recent.push(event);
    while (recent.length > RECENT_CLAIMS_CAP) {
        recent.shift();
    }
    state.recentClaims = recent;
}

function appendFoundMatch(state: MatchwiseGameState, slotIndex: number, cardIds: [string, string, string]): void {
    const key = String(slotIndex);
    const entry = { cardIds, at: Date.now() };
    state.foundMatchesBySlot[key] = [entry, ...(state.foundMatchesBySlot[key] ?? [])];
}

function nullOutClaimedSlots(state: MatchwiseGameState, cardIds: Set<string>): number[] {
    const vacated: number[] = [];
    for (let i = 0; i < state.visibleCardIds.length; i++) {
        const id = state.visibleCardIds[i];
        if (id !== null && cardIds.has(id)) {
            state.visibleCardIds[i] = null;
            vacated.push(i);
        }
    }
    return vacated;
}

function maybeCompleteAfterValidClaim(game: GameRecord, claimerSlot: number): void {
    const state = game.matchwise;
    const target = state.targetMatches;
    if (target != null) {
        const validCount = state.validClaimsBySlot[String(claimerSlot)] ?? 0;
        if (validCount >= target) {
            completeGameWithWinners(game, [claimerSlot]);
            return;
        }
        if (isClassicBoardExhausted(state)) {
            completeGameByScore(game);
        }
        return;
    }
    if (isClassicBoardExhausted(state)) {
        completeGameByScore(game);
    }
}

export function claimMatch(game: GameRecord, slotIndex: number, cardIds: string[], now = Date.now()): ClaimResult {
    if (game.status !== 'ACTIVE') {
        return { ok: false, pointsDelta: 0, reason: 'Game is not active' };
    }

    if (expireTimedGameIfNeeded(game, now)) {
        return { ok: false, pointsDelta: 0, reason: 'Time is up' };
    }

    const state = game.matchwise;
    const key = String(slotIndex);
    const triadIds = cardIds as [string, string, string];

    if (cardIds.length !== 3) {
        return applyWrongClaim(state, key, 'Select exactly three cards');
    }

    const unique = new Set(cardIds);
    if (unique.size !== 3) {
        return applyWrongClaim(state, key, 'Cards must be distinct');
    }

    const visibleSet = new Set(state.visibleCardIds.filter((id): id is string => id !== null));
    if (!cardIds.every(id => visibleSet.has(id))) {
        return { ok: false, pointsDelta: 0, reason: 'Already taken' };
    }

    const cards = cardIds.map(id => state.cardsById[id]).filter((c): c is MatchwiseCard => !!c);
    if (cards.length !== 3) {
        return { ok: false, pointsDelta: 0, reason: 'Already taken' };
    }

    const triad = cards as [MatchwiseCard, MatchwiseCard, MatchwiseCard];
    if (!isMatch(triad)) {
        const slotsBefore = [...state.visibleCardIds];
        const result = applyWrongClaim(state, key, 'Not a match');
        recordClaimEvent(state, slotIndex, triadIds, false, slotsBefore);
        return result;
    }

    const slotsBefore = [...state.visibleCardIds];
    nullOutClaimedSlots(state, unique);
    dealFromDeck(state, CARDS_PER_REFILL);
    collapseBoardToBaseIfMatched(state);
    autoDealIfNoMatch(state);

    state.scores[key] = (state.scores[key] ?? 0) + 1;
    state.validClaimsBySlot[key] = (state.validClaimsBySlot[key] ?? 0) + 1;
    state.lastScorerSlot = slotIndex;
    recordClaimEvent(state, slotIndex, triadIds, true, slotsBefore);
    appendFoundMatch(state, slotIndex, triadIds);

    maybeCompleteAfterValidClaim(game, slotIndex);

    return { ok: true, pointsDelta: 1 };
}

function applyWrongClaim(state: MatchwiseGameState, key: string, reason: string): ClaimResult {
    state.invalidClaimsBySlot[key] = (state.invalidClaimsBySlot[key] ?? 0) + 1;
    const current = state.scores[key] ?? 0;
    if (current > 0) {
        state.scores[key] = current - 1;
        return { ok: false, pointsDelta: -1, reason };
    }
    state.scores[key] = 0;
    return { ok: false, pointsDelta: 0, reason };
}

function backfillValidClaimsBySlot(
    foundMatchesBySlot: Record<string, MatchwiseFoundMatch[]>
): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const [key, matches] of Object.entries(foundMatchesBySlot)) {
        counts[key] = matches.length;
    }
    return counts;
}

export function normalizeMatchwiseState(state: MatchwiseGameState): MatchwiseGameState {
    const lastClaim = state.lastClaim ?? null;
    let recentClaims = state.recentClaims ?? [];
    if (recentClaims.length === 0 && lastClaim) {
        recentClaims = [lastClaim];
    }
    const foundMatchesBySlot = state.foundMatchesBySlot ?? {};
    return {
        ...state,
        settings: normalizeSettings(state.settings),
        claimSeq: state.claimSeq ?? 0,
        lastClaim,
        recentClaims,
        foundMatchesBySlot,
        validClaimsBySlot: state.validClaimsBySlot ?? backfillValidClaimsBySlot(foundMatchesBySlot),
        invalidClaimsBySlot: state.invalidClaimsBySlot ?? {},
        endsAt: state.endsAt ?? null,
        targetMatches: state.targetMatches ?? null
    };
}

export function isPracticeGame(game: GameRecord): boolean {
    return game.players.filter(p => p.name.trim()).length === 1;
}
