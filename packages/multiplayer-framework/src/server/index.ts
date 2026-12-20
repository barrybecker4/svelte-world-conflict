/**
 * Server-side utilities for multiplayer games
 */

export type { StorageAdapter, StorageInfo } from './storage/StorageAdapter';
export { KVStorageAdapter, type KVNamespace, type KVStorageInfo } from './storage/KVStorageAdapter';
export { createKvStorageFromBinding, type PlatformWithEnv } from './storage/createKvStorageFromBinding';
export {
    applyLocalTickRoomCheckpoint,
    applyLocalTickRoomCompletion,
    checkpointLocalTickRoomGame,
    completeLocalTickRoomGame,
    createTickRoomPagesClient,
    createTickRoomPagesStorage,
    isRoomWorkerUnreachable,
    validateCheckpointLocalTickRoomBody,
    validateCompleteLocalTickRoomBody,
    type CheckpointLocalTickRoomResult,
    type CompleteLocalTickRoomResult,
    type LocalTickRoomGameRecord,
    type LocalTickRoomGameState,
    type LocalTickRoomGameStorage,
    type TickRoomPagesClient,
    type TickRoomPagesClientConfig,
    type TickRoomPagesGameRecord,
    type TickRoomPagesOnAfterSave,
    type TickRoomPagesRemoteStorePort,
    type TickRoomPagesStorage,
    type TickRoomPagesStorageConfig
} from './tickRoom';
export * from './email/emailService';
export { getEnv } from './envLoader';
export { jsonResponse } from './jsonResponse';
export { createRoomCodeLookupHandler } from './routes/roomCodeLookup';
export { requirePlatform } from './platform';
export { handleFeedback, type FeedbackPlatform } from './feedback/feedbackHandler';
export { normalizeVerifyRedirectLocation } from './auth/normalizeVerifyRedirect';
export { escapeHtml } from './htmlUtils';
export * from './routes';

export * from '../shared/auth/types';
export {
    AuthStorage,
    type AuthKV,
    normalizeUserRecord,
    emptyPlatformActivity,
    normalizePlatformActivity
} from './auth/AuthStorage';
export {
    getEntitlementForUser,
    isEntitlementActive,
    requireActiveEntitlement,
    parseAllowlistEmails
} from './auth/entitlement';
export {
    getAuthContext,
    handleLogout,
    parseSessionFromRequest,
    authContextToMeBody,
    requireAuthUser,
    sessionCookieIsSecure,
    buildSessionCookie,
    buildClearSessionCookie,
    buildClearSessionCookies,
    appendSetCookieHeaders,
    createSignedSession,
    sharedSessionCookies
} from './auth/sessionHandler';
export { acceptGameAuthHandoff, appendAuthCode, AUTH_HANDOFF_PARAM } from './auth/authHandoff';
export { type AuthPlatform } from './auth/authPlatform';
export {
    handleRequestMagicLink,
    handleVerifyMagicLink,
    resolveAppBaseUrl,
    buildMagicLinkCompletionHtml
} from './auth/magicLinkHandler';
export { parseAuthConfigFromEnv, isAuthDevBypass } from './auth/authEnv';
export { handleUpdateDisplayName, handleUpdateNewsletterOptIn } from './auth/profileHandler';
export { resolveAuthRedirect, isAbsoluteAuthRedirect } from './auth/safeAuthRedirect';
export {
    resolveProfileReturnTo,
    resolvePostVerifyLocation,
    canonicalGameOrigin,
    isExternalProfileReturn
} from './auth/profileReturn';
export {
    getAccountPlatformBaseUrl,
    buildAccountPlatformLoginUrl,
    accountPlatformRedirectOpts,
    absoluteReturnUrl
} from './auth/accountPlatformUrl';
export {
    createThinGameAuthConfig,
    buildPlatformSsoLayoutData,
    type PlatformSsoLayoutData,
    type PlatformSsoLayoutUser
} from './auth/thinPlatformSso';
export { recordPlatformPlay, recordPlatformPlayForUsers } from './auth/platformActivity';
export {
    derivePlatformMilestones,
    type PlatformMilestone,
    type PlatformMilestoneId
} from '../shared/auth/platformMilestones';
export {
    createResendAudienceClient,
    syncNewsletterOptInBestEffort,
    NoopResendAudienceClient,
    type ResendAudienceClient,
    type NewsletterContact
} from './email/resendAudiences';
export { handleCheckout, handleStripeWebhook, handleBillingPortal } from './billing/stripeHandlers';
