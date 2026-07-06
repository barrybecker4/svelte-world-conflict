import type { DndGameState } from './types';

export type NarrativeVerbosity = 'terse' | 'normal' | 'expressive';

export const NARRATIVE_VERBOSITIES: NarrativeVerbosity[] = ['terse', 'normal', 'expressive'];

export const DEFAULT_NARRATIVE_VERBOSITY: NarrativeVerbosity = 'terse';

export function parseNarrativeVerbosity(value: unknown): NarrativeVerbosity | null {
    if (value === 'terse' || value === 'normal' || value === 'expressive') return value;
    return null;
}

/** Missing field means default (terse) — safe for in-progress saves. */
export function resolveNarrativeVerbosity(dnd: Pick<DndGameState, 'narrativeVerbosity'>): NarrativeVerbosity {
    return dnd.narrativeVerbosity ?? DEFAULT_NARRATIVE_VERBOSITY;
}

export function narrativeVerbosityLabel(v: NarrativeVerbosity): string {
    switch (v) {
        case 'terse':
            return 'Terse';
        case 'normal':
            return 'Normal';
        case 'expressive':
            return 'Expressive';
    }
}
