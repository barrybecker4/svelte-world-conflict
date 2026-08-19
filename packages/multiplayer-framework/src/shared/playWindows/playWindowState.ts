import {
    PLAY_WINDOW_ACTIVE_DURATION_MS,
    PLAY_WINDOW_DEFAULT_TIMEZONE,
    type PlayWindowSchedule,
    type PlayWindowState
} from './types';
import { addLocalDays, getLocalYmdHm, zonedLocalToUtc } from './timezone';

const SLOT_PATTERN = /^([01]?\d|2[0-3]):([03]0)$/;

export function parsePlayWindowSlot(slot: string): { hour: number; minute: number } {
    const match = SLOT_PATTERN.exec(slot.trim());
    if (!match) {
        throw new Error(`Invalid play window slot "${slot}" (expected HH:00 or HH:30)`);
    }
    return { hour: Number(match[1]), minute: Number(match[2]) };
}

function buildAnchorsForLocalDay(
    localDay: { year: number; month: number; day: number },
    slots: readonly string[],
    timeZone: string
): { anchorAt: number; slotIndex: number }[] {
    return slots.map((slot, slotIndex) => {
        const { hour, minute } = parsePlayWindowSlot(slot);
        return {
            anchorAt: zonedLocalToUtc({ ...localDay, hour, minute }, timeZone),
            slotIndex
        };
    });
}

export function getPlayWindowState(
    schedule: PlayWindowSchedule,
    now: Date = new Date(),
    activeDurationMs: number = PLAY_WINDOW_ACTIVE_DURATION_MS
): PlayWindowState {
    const timeZone = schedule.timezone ?? PLAY_WINDOW_DEFAULT_TIMEZONE;
    const nowMs = now.getTime();
    const local = getLocalYmdHm(now, timeZone);
    const localDay = { year: local.year, month: local.month, day: local.day };

    const anchors = [
        ...buildAnchorsForLocalDay(localDay, schedule.slots, timeZone),
        ...buildAnchorsForLocalDay(addLocalDays(localDay, 1), schedule.slots, timeZone)
    ].sort((a, b) => a.anchorAt - b.anchorAt);

    for (const anchor of anchors) {
        const windowEndsAt = anchor.anchorAt + activeDurationMs;
        if (nowMs >= anchor.anchorAt && nowMs < windowEndsAt) {
            return {
                phase: 'active',
                anchorAt: anchor.anchorAt,
                windowEndsAt,
                countdownMs: windowEndsAt - nowMs,
                slotIndex: anchor.slotIndex
            };
        }
    }

    const next = anchors.find(anchor => anchor.anchorAt > nowMs) ?? anchors[0]!;
    return {
        phase: 'between',
        anchorAt: next.anchorAt,
        windowEndsAt: next.anchorAt + activeDurationMs,
        countdownMs: next.anchorAt - nowMs,
        slotIndex: next.slotIndex
    };
}

export function formatPlayWindowLocal(instantMs: number, viewerTimeZone?: string): string {
    const timeZone = viewerTimeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    return new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone
    }).format(new Date(instantMs));
}

export function formatPlayWindowCountdown(countdownMs: number): string {
    const totalMinutes = Math.max(0, Math.ceil(countdownMs / 60_000));
    if (totalMinutes >= 60) {
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
    }
    if (totalMinutes <= 1) {
        return '< 1 min';
    }
    return `${totalMinutes} min`;
}

/** Remaining time copy for an active peak-play window. */
export function formatPlayWindowRemaining(countdownMs: number): string {
    const totalMinutes = Math.max(0, Math.ceil(countdownMs / 60_000));
    if (totalMinutes >= 60) {
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        if (minutes > 0) {
            return `${hours}h ${minutes}m more`;
        }
        return `${hours}h more`;
    }
    if (totalMinutes <= 1) {
        return '< 1 more min';
    }
    return `${totalMinutes} more min`;
}
