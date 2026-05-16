/** Count nouns where the prompt already makes the unit obvious — skip "Unit: …" above the slider. */
const REDUNDANT_COUNT_UNITS = new Set([
    'people',
    'stars',
    'planets',
    'trees',
    'grains',
    'articles',
    'subscribers',
    'balls',
    'beats',
    'cells',
    'species',
    'galaxies',
    'black holes',
    'titles',
    'items',
    'passengers',
    'orderings',
    'subsets',
    'lexemes',
    'meanings',
    'atoms',
    'molecules',
    'addresses',
    'hashes'
]);

export function shouldShowQuestionUnit(unit: string | undefined): boolean {
    const u = unit?.trim();
    if (!u) return false;
    if (u.includes('/')) return true;
    return !REDUNDANT_COUNT_UNITS.has(u.toLowerCase());
}
