import { normalizeCharacterGender, type CharacterGender } from '../characterOptions';

export type SubjectPronouns = { subject: string; object: string };

const PRONOUNS_BY_GENDER: Record<CharacterGender, SubjectPronouns> = {
    Male: { subject: 'he', object: 'him' },
    Female: { subject: 'she', object: 'her' }
};

export function pronounsForGender(gender: string): SubjectPronouns {
    const normalized = normalizeCharacterGender(gender);
    if (!normalized) return PRONOUNS_BY_GENDER.Male;
    return PRONOUNS_BY_GENDER[normalized];
}

export function formatPronounsLabel(gender: string): string {
    const { subject, object } = pronounsForGender(gender);
    return `${subject}/${object}`;
}

export function formatPronounInstruction(gender: string): string {
    const { subject, object } = pronounsForGender(gender);
    return `use ${subject}/${object}`;
}
