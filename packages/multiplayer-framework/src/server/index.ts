/**
 * Server-side utilities for multiplayer games
 */

export type { StorageAdapter, StorageInfo } from './storage/StorageAdapter';
export { KVStorageAdapter, type KVNamespace, type KVStorageInfo } from './storage/KVStorageAdapter';
export * from './email/emailService';
export { getEnv } from './envLoader';
export { handleFeedback, type FeedbackPlatform } from './feedback/feedbackHandler';
