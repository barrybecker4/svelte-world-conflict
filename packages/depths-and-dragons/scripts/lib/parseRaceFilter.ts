import {
    normalizeCharacterRace,
    type CharacterRace
} from '../../src/lib/game/character/characterOptions';

const FLAGS = ['--race', '-r'] as const;

export type RaceFilterResult = {
    /** Race the user requested. Undefined when no flag was passed. */
    race: CharacterRace | undefined;
    /** True when the user passed a race flag, even with an invalid/missing value. */
    requested: boolean;
};

export function extractRaceArg(argv: readonly string[]): string | undefined {
    for (const arg of argv) {
        if (arg.startsWith('--race=')) return arg.slice('--race='.length);
    }
    for (let i = 0; i < argv.length; i++) {
        if (FLAGS.includes(argv[i] as (typeof FLAGS)[number]) && argv[i + 1]) {
            return argv[i + 1];
        }
    }
    return undefined;
}

function wasRequested(argv: readonly string[]): boolean {
    return argv.some((a) => a.startsWith('--race=') || a === '--race' || a === '-r');
}

/** Parse --race/--race=/-r from argv. Pure: takes argv explicitly so it is unit-testable. */
export function parseRaceFilter(argv: readonly string[] = process.argv): RaceFilterResult {
    const raw = extractRaceArg(argv);
    return {
        race: raw ? normalizeCharacterRace(raw) : undefined,
        requested: wasRequested(argv)
    };
}
