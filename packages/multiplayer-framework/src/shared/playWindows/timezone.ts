export function getTimezoneOffsetMs(instant: Date, timeZone: string): number {
    const dtf = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
    const parts: Record<string, string> = {};
    for (const part of dtf.formatToParts(instant)) {
        if (part.type !== 'literal') {
            parts[part.type] = part.value;
        }
    }
    const asUtc = Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day),
        Number(parts.hour),
        Number(parts.minute),
        Number(parts.second)
    );
    return asUtc - instant.getTime();
}

export function zonedLocalToUtc(
    local: { year: number; month: number; day: number; hour: number; minute: number },
    timeZone: string
): number {
    const utcGuess = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, 0, 0);
    return utcGuess - getTimezoneOffsetMs(new Date(utcGuess), timeZone);
}

export function getLocalYmdHm(
    instant: Date,
    timeZone: string
): { year: number; month: number; day: number; hour: number; minute: number } {
    const dtf = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    });
    const parts: Record<string, string> = {};
    for (const part of dtf.formatToParts(instant)) {
        if (part.type !== 'literal') {
            parts[part.type] = part.value;
        }
    }
    return {
        year: Number(parts.year),
        month: Number(parts.month),
        day: Number(parts.day),
        hour: Number(parts.hour) % 24,
        minute: Number(parts.minute)
    };
}

export function addLocalDays(
    localDay: { year: number; month: number; day: number },
    days: number
): { year: number; month: number; day: number } {
    const date = new Date(Date.UTC(localDay.year, localDay.month - 1, localDay.day + days));
    return {
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        day: date.getUTCDate()
    };
}
