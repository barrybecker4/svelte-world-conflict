import type { ColorIndex, PegMark, ScoreCounts, ScoringMode } from './types';

/**
 * Classic black-and-white peg scoring with duplicates:
 * blacks first (exact position), then whites from remaining multisets.
 */
export function scoreCounts(secret: ColorIndex[], guess: ColorIndex[]): ScoreCounts {
    const n = secret.length;
    if (guess.length !== n) {
        throw new Error(`Guess length ${guess.length} !== secret length ${n}`);
    }
    const secretUsed = new Array(n).fill(false);
    const guessUsed = new Array(n).fill(false);
    let black = 0;
    for (let i = 0; i < n; i++) {
        if (guess[i] === secret[i]) {
            black++;
            secretUsed[i] = true;
            guessUsed[i] = true;
        }
    }
    let white = 0;
    for (let i = 0; i < n; i++) {
        if (guessUsed[i]) continue;
        for (let j = 0; j < n; j++) {
            if (secretUsed[j]) continue;
            if (guess[i] === secret[j]) {
                white++;
                secretUsed[j] = true;
                break;
            }
        }
    }
    return { black, white };
}

/**
 * Easy scoring: black if exact; else white if that peg participates in classic leftover matching; else none.
 */
export function scorePegMarks(secret: ColorIndex[], guess: ColorIndex[]): PegMark[] {
    const n = secret.length;
    if (guess.length !== n) {
        throw new Error(`Guess length ${guess.length} !== secret length ${n}`);
    }
    const marks: PegMark[] = new Array(n).fill('none');
    const secretUsed = new Array(n).fill(false);
    const guessUsed = new Array(n).fill(false);

    for (let i = 0; i < n; i++) {
        if (guess[i] === secret[i]) {
            marks[i] = 'black';
            secretUsed[i] = true;
            guessUsed[i] = true;
        }
    }
    for (let i = 0; i < n; i++) {
        if (guessUsed[i]) continue;
        for (let j = 0; j < n; j++) {
            if (secretUsed[j]) continue;
            if (guess[i] === secret[j]) {
                marks[i] = 'white';
                secretUsed[j] = true;
                break;
            }
        }
    }
    return marks;
}

export function countsFromPegMarks(marks: PegMark[]): ScoreCounts {
    let black = 0;
    let white = 0;
    for (const m of marks) {
        if (m === 'black') black++;
        else if (m === 'white') white++;
    }
    return { black, white };
}

export function scoreGuess(
    secret: ColorIndex[],
    guess: ColorIndex[],
    _mode: ScoringMode
): { counts: ScoreCounts; pegMarks: PegMark[] } {
    const pegMarks = scorePegMarks(secret, guess);
    const counts = scoreCounts(secret, guess);
    return { counts, pegMarks };
}

export function isPerfectScore(counts: ScoreCounts, positions: number): boolean {
    return counts.black === positions;
}

/** Whether `candidate` would produce the same feedback as recorded for `guess` vs an unknown secret. */
export function feedbackMatches(
    candidateSecret: ColorIndex[],
    guess: ColorIndex[],
    expected: ScoreCounts,
    pegMarks: PegMark[] | null,
    mode: ScoringMode
): boolean {
    if (mode === 'easy' && pegMarks) {
        const marks = scorePegMarks(candidateSecret, guess);
        if (marks.length !== pegMarks.length) return false;
        for (let i = 0; i < marks.length; i++) {
            if (marks[i] !== pegMarks[i]) return false;
        }
        return true;
    }
    const c = scoreCounts(candidateSecret, guess);
    return c.black === expected.black && c.white === expected.white;
}

export function codesEqual(a: ColorIndex[], b: ColorIndex[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}
