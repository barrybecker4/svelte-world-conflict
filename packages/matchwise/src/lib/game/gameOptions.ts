import {
    DEFAULT_END_CONDITION,
    DEFAULT_FIRST_TO_N,
    DEFAULT_HINT_LEVEL,
    DEFAULT_MAX_PLAYERS,
    DEFAULT_TIMED_SECONDS,
    FIRST_TO_N_PRESETS,
    HINT_LEVELS,
    MAX_PLAYERS,
    MIN_PLAYERS,
    TIMED_SECONDS_PRESETS
} from './constants';
import type {
    EndCondition,
    FirstToNTarget,
    HintLevel,
    MatchwiseSettings,
    TimedSeconds
} from './types';

export function clampMaxPlayers(value: unknown): number {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return MIN_PLAYERS;
    return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(n)));
}

function isEndCondition(value: unknown): value is EndCondition {
    return value === 'classic' || value === 'timed' || value === 'firstToN';
}

function isHintLevel(value: unknown): value is HintLevel {
    return typeof value === 'string' && (HINT_LEVELS as string[]).includes(value);
}

function asFiniteNumber(value: unknown): number | undefined {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
        const n = Number(value);
        if (Number.isFinite(n)) return n;
    }
    return undefined;
}

function isTimedSeconds(value: unknown): value is TimedSeconds {
    const n = asFiniteNumber(value);
    return n !== undefined && (TIMED_SECONDS_PRESETS as number[]).includes(n);
}

function isFirstToN(value: unknown): value is FirstToNTarget {
    const n = asFiniteNumber(value);
    return n !== undefined && (FIRST_TO_N_PRESETS as number[]).includes(n);
}

export interface CreateGameOptionsInput {
    maxPlayers?: number;
    endCondition?: EndCondition;
    timedSeconds?: TimedSeconds;
    firstToN?: FirstToNTarget;
    hintLevel?: HintLevel;
    /** Legacy create-time flag; migrated to hintLevel. */
    showTriads?: boolean;
}

export interface ResolvedCreateGameOptions {
    maxPlayers: number;
    settings: MatchwiseSettings;
}

export function resolveHintLevel(body: CreateGameOptionsInput): HintLevel {
    if (isHintLevel(body.hintLevel)) return body.hintLevel;
    if (typeof body.showTriads === 'boolean') {
        return body.showTriads ? 'reveal' : 'off';
    }
    return DEFAULT_HINT_LEVEL;
}

export function resolveCreateGameOptions(body: CreateGameOptionsInput): ResolvedCreateGameOptions {
    const endCondition = isEndCondition(body.endCondition) ? body.endCondition : DEFAULT_END_CONDITION;
    const settings: MatchwiseSettings = {
        endCondition,
        hintLevel: resolveHintLevel(body)
    };

    if (endCondition === 'timed') {
        const secs = asFiniteNumber(body.timedSeconds);
        settings.timedSeconds =
            secs !== undefined && isTimedSeconds(secs) ? (secs as TimedSeconds) : DEFAULT_TIMED_SECONDS;
    }
    if (endCondition === 'firstToN') {
        const n = asFiniteNumber(body.firstToN);
        settings.firstToN = n !== undefined && isFirstToN(n) ? (n as FirstToNTarget) : DEFAULT_FIRST_TO_N;
    }

    return {
        maxPlayers: clampMaxPlayers(body.maxPlayers ?? DEFAULT_MAX_PLAYERS),
        settings
    };
}

/** Normalize persisted settings (including legacy showTriads). */
export function normalizeSettings(
    raw?: Partial<MatchwiseSettings> & { showTriads?: boolean } | null
): MatchwiseSettings {
    if (!raw) {
        return { endCondition: DEFAULT_END_CONDITION, hintLevel: DEFAULT_HINT_LEVEL };
    }
    return resolveCreateGameOptions({
        endCondition: raw.endCondition,
        timedSeconds: raw.timedSeconds,
        firstToN: raw.firstToN,
        hintLevel: raw.hintLevel,
        showTriads: raw.showTriads
    }).settings;
}
