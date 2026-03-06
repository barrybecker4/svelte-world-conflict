import {
    GAME_END_REASON_LABELS,
    getGameEndReasonText as getGameEndReasonTextImpl
} from '$lib/game/gameEndReasons';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toDate(value: Date | string): Date {
    if (typeof value === 'string') return new Date(value);
    return value;
}

export { GAME_END_REASON_LABELS };

export function getGameEndReasonText(reason: string | undefined): string {
    return getGameEndReasonTextImpl(reason);
}

export function formatGameEndDate(date: Date | string | undefined): string | null {
    if (!date) return null;

    const dateValue = toDate(date);
    if (Number.isNaN(dateValue.getTime())) return null;

    const month = MONTH_NAMES[dateValue.getMonth()];
    const day = dateValue.getDate();
    const year = dateValue.getFullYear();
    return `${month} ${day}, ${year}`;
}
