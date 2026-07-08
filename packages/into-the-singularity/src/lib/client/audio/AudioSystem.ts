/**
 * Audio system for Into the Singularity
 * Tech/singularity themed synthesized sounds via Web Audio API.
 * Some sounds (e.g. explosion) can use optional audio files from static/sounds/.
 */

import { logger, VOLUME_LEVELS, BaseAudioSystem, primeSpeechSynthesisFromUserGesture } from 'multiplayer-framework/shared';
import { SOUNDS, type SoundType } from './sounds';
import { SOUND_CONFIGS } from './soundConfigs';
import { SOUND_FILE_URLS } from './soundFiles';

/** Matches getExplosionSoundConfig / getAlarmBellSoundConfig volume so file playback aligns with synth fallbacks. */
const FILE_URL_CONFIG_VOLUME: Partial<Record<SoundType, number>> = {
    [SOUNDS.BLACK_SWAN_EXPLOSION]: VOLUME_LEVELS.VICTORY * 1.1,
    [SOUNDS.BLACK_SWAN_ALARM_BELL]: VOLUME_LEVELS.EFFECT * 1.2
};

export class AudioSystem extends BaseAudioSystem {
    constructor() {
        super({ onUserGesture: primeSpeechSynthesisFromUserGesture });
    }

    /**
     * Play a sound from a URL (e.g. /sounds/explosion.mp3).
     * Gain uses preset-aligned config volume * master (same formula as synthesized fallbacks).
     * Returns true if played, false if fetch/decode failed.
     */
    async playSoundFromUrl(url: string, soundType: SoundType): Promise<boolean> {
        if (!this.audioContext) return false;
        try {
            const res = await fetch(url);
            if (!res.ok) return false;
            const arrayBuffer = await res.arrayBuffer();
            const decoded = await this.audioContext.decodeAudioData(arrayBuffer);
            const source = this.audioContext.createBufferSource();
            source.buffer = decoded;
            const gain = this.audioContext.createGain();
            const configVolume = FILE_URL_CONFIG_VOLUME[soundType] ?? 1;
            gain.gain.value = configVolume * this.volume;
            source.connect(gain);
            gain.connect(this.audioContext.destination);
            source.start(0);
            return true;
        } catch {
            return false;
        }
    }

    async playSound(soundType: SoundType | string): Promise<void> {
        if (!this.getIsEnabled()) return;

        await this.initializeAudio();

        const st = soundType as SoundType;
        const urls = SOUND_FILE_URLS[st];
        if (urls?.length) {
            for (const url of urls) {
                if (await this.playSoundFromUrl(url, st)) return;
            }
        }

        const config = SOUND_CONFIGS[soundType as SoundType];
        if (config) {
            this.playSoundConfig(config);
        } else {
            logger.debug(`Unknown sound type: ${soundType}`);
        }
    }
}

export const audioSystem = new AudioSystem();
