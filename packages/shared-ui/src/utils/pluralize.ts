/** Formats a count with its noun: "1 round", "2 rounds". */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
    return `${count} ${count === 1 ? singular : plural}`;
}
