/**
 * Shared audio utilities for synthesized game sounds
 */

export * from './audioTypes';
export * from './envelopeUtils';
export { BaseAudioSystem, type BaseAudioSystemOptions } from './BaseAudioSystem';
export { getExplosionSoundConfig, getAlarmBellSoundConfig } from './soundPresets';
