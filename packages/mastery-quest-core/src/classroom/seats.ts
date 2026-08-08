import type { PlayerRole } from '../types';
import {
    DEFAULT_EXPIRATION_DAYS,
    MAX_EXPIRATION_DAYS,
    MAX_STUDENTS,
    MIN_EXPIRATION_DAYS,
    MIN_STUDENTS
} from './constants';

export function derivedMaxObservers(maxStudents: number): number {
    return maxStudents + 1;
}

export function clampMaxStudents(n: number): number {
    return Math.max(MIN_STUDENTS, Math.min(MAX_STUDENTS, Math.floor(n)));
}

export function clampExpirationDays(days: number): number {
    return Math.max(MIN_EXPIRATION_DAYS, Math.min(MAX_EXPIRATION_DAYS, Math.floor(days)));
}

/** Build empty student + observer seats; host claims observer slot 0. */
export function buildClassroomSeats(
    maxStudents: number,
    maxObservers: number,
    hostName: string
): Array<{ name: string; role: PlayerRole }> {
    const seats: Array<{ name: string; role: PlayerRole }> = [];
    for (let i = 0; i < maxObservers; i++) {
        seats.push({ name: i === 0 ? hostName : '', role: 'observer' });
    }
    for (let i = 0; i < maxStudents; i++) {
        seats.push({ name: '', role: 'student' });
    }
    return seats;
}

export function resolveExpirationDays(days: number | undefined): number {
    return clampExpirationDays(days ?? DEFAULT_EXPIRATION_DAYS);
}
