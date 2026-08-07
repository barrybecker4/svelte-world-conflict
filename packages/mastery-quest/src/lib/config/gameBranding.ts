export const GAME_TITLE = 'Mastery Quest';
export const GAME_IDENTIFIER = 'mastery-quest';
export {
    MIN_STUDENTS,
    MAX_STUDENTS,
    MIN_EXPIRATION_DAYS,
    MAX_EXPIRATION_DAYS,
    DEFAULT_EXPIRATION_DAYS,
    GRACE_PERIOD_MS
} from '@mastery-quest/game-core/gameRecord';
export { DEFAULT_MASTERY_THRESHOLD } from '@mastery-quest/game-core/mastery';

/** @deprecated Observers are derived as maxStudents + 1 */
export const MAX_OBSERVERS = 13;
