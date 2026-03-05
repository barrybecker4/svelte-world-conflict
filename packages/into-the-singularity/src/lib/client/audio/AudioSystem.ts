/**
 * Audio system for Into the Singularity
 * Tech/singularity themed synthesized sounds via Web Audio API.
 * Some sounds (e.g. explosion) can use optional audio files from static/sounds/.
 */

import { logger } from 'multiplayer-framework/shared';
import { SOUNDS, type SoundType } from './sounds';
import { SOUND_CONFIGS } from './soundConfigs';
import { SOUND_FILE_URLS } from './soundFiles';
import { BaseAudioSystem } from 'multiplayer-framework/shared';

export class AudioSystem extends BaseAudioSystem {
    constructor() {
        super();
    }

    /**
     * Play a sound from a URL (e.g. /sounds/explosion.mp3). Uses the same volume as synthesized sounds.
     * Returns true if played, false if fetch/decode failed.
     */
    async playSoundFromUrl(url: string): Promise<boolean> {
        if (!this.audioContext) return false;
        try {
            const res = await fetch(url);
            if (!res.ok) return false;
            const arrayBuffer = await res.arrayBuffer();
            const decoded = await this.audioContext.decodeAudioData(arrayBuffer);
            const source = this.audioContext.createBufferSource();
            source.buffer = decoded;
            const gain = this.audioContext.createGain();
            gain.gain.value = this.volume;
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

        const urls = SOUND_FILE_URLS[soundType as SoundType];
        if (urls?.length) {
            for (const url of urls) {
                if (await this.playSoundFromUrl(url)) return;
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
