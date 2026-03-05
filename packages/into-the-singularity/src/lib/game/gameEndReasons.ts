/**
 * Human-readable game end reason labels (shared by server event log and client dialogs).
 */

export const GAME_END_REASON_LABELS: Record<string, string> = {
    last_standing:
        'Only one company remained (all others went bankrupt or quit).',
    end_year:
        'The game reached the configured end year; winner by highest net worth.',
    tie:
        'All companies went bankrupt.',
    singularity:
        'The technological singularity was reached; winner by highest net worth at that time.',
    humanity_wipeout:
        'Humanity was wiped out; no winner.',
    all_humans_out:
        'All human players went bankrupt or left; the game has ended.'
};

export function getGameEndReasonText(reason: string | undefined): string {
    if (!reason) return 'The game ended.';
    const label = GAME_END_REASON_LABELS[reason];
    if (label != null) return label;
    return `Game ended (${reason}).`;
}
