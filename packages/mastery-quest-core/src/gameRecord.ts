export {
    MIN_STUDENTS,
    MAX_STUDENTS,
    MIN_EXPIRATION_DAYS,
    MAX_EXPIRATION_DAYS,
    DEFAULT_EXPIRATION_DAYS,
    GRACE_PERIOD_MS
} from './classroom/constants';

export {
    derivedMaxObservers,
    clampMaxStudents,
    clampExpirationDays,
    buildClassroomSeats
} from './classroom/seats';

export {
    assignSlotClaim,
    getSlotClaim,
    setSlotConnected,
    claimedSlotKeys,
    isSlotClaimed,
    countClaimedStudents,
    hasOpenStudentSeat,
    hasOpenObserverSeat,
    findFirstUnclaimedObserverSlot
} from './classroom/claims';

export {
    createNewGameRecord,
    isExpired,
    isPastGrace,
    applyExpiration,
    isJoinableStatus,
    canJoinAsStudent,
    canJoinAsObserver,
    isListedInPublicLobby,
    activateOnFirstStudent
} from './classroom/lifecycle';
export type { CreateGameOptions } from './classroom/lifecycle';

export {
    resolveInviteToken,
    claimedSlotsFrom,
    stripInviteSecretsForStudent
} from './classroom/secrets';
