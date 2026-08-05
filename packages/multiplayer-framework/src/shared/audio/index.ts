/**
 * Shared audio utilities for synthesized game sounds
 */

export * from './audioTypes';
export * from './envelopeUtils';
export {
    BaseAudioSystem,
    ensurePlaybackAudioSession,
    type BaseAudioSystemOptions
} from './BaseAudioSystem';
export {
    ConfigDrivenAudioSystem,
    createConfigDrivenAudioSystem,
    type ConfigDrivenAudioSystemOptions
} from './configDrivenAudioSystem';
export { getExplosionSoundConfig, getAlarmBellSoundConfig } from './soundPresets';
