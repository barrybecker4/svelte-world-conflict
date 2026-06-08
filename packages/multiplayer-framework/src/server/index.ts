/**
 * Server-side utilities for multiplayer games
 */

export type { StorageAdapter, StorageInfo } from './storage/StorageAdapter';
export { KVStorageAdapter, type KVNamespace, type KVStorageInfo } from './storage/KVStorageAdapter';
export * from './email/emailService';
export { getEnv } from './envLoader';
export { handleFeedback, type FeedbackPlatform } from './feedback/feedbackHandler';

export * from '../shared/auth/types';
export { AuthStorage, type AuthKV } from './auth/AuthStorage';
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
    buildSessionCookie,
    buildClearSessionCookie,
    createSignedSession
} from './auth/sessionHandler';
export { type AuthPlatform } from './auth/authPlatform';
export {
    handleRequestMagicLink,
    handleVerifyMagicLink,
    resolveAppBaseUrl
} from './auth/magicLinkHandler';
export { parseAuthConfigFromEnv, isAuthDevBypass } from './auth/authEnv';
export { handleCheckout, handleStripeWebhook, handleBillingPortal } from './billing/stripeHandlers';
