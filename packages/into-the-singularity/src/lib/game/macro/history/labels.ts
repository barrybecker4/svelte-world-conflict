function getWeekNumber(date: Date): number {
    const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNumber = utcDate.getUTCDay() || 7;
    utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNumber);
    const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
    const dayOffset = (utcDate.getTime() - yearStart.getTime()) / 86400000 + 1;
    return Math.ceil(dayOffset / 7);
}

function formatDayLabel(date: Date): string {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatMonthLabel(date: Date): string {
    return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function formatDateLabel(
    date: Date,
    granularity: 'day' | 'week' | 'month' | 'year' | 'halfYear'
): string {
    if (granularity === 'day') return formatDayLabel(date);
    if (granularity === 'week') return `Week ${getWeekNumber(date)}`;
    if (granularity === 'month') return formatMonthLabel(date);
    if (granularity === 'year') return date.getFullYear().toString();
    if (granularity === 'halfYear') return formatMonthLabel(date);

    const exhaustive: never = granularity;
    throw new Error(`Unknown granularity: ${exhaustive}`);
}
