import { SOUND_CONFIGS, type SoundType } from './sounds';
import { SOUND_FILE_URLS, SOUND_FILE_VOLUME } from './soundFiles';
import { ConfigDrivenAudioSystem } from 'multiplayer-framework/shared';

export class AudioSystem extends ConfigDrivenAudioSystem<SoundType> {
    private sampleCache = new Map<string, AudioBuffer>();

    constructor() {
        super(SOUND_CONFIGS, { resumeIfSuspended: true });
    }

    private async loadSample(url: string): Promise<AudioBuffer | null> {
        const cached = this.sampleCache.get(url);
        if (cached) return cached;
        if (!this.audioContext) return null;
        try {
            const res = await fetch(url);
            if (!res.ok) return null;
            const decoded = await this.audioContext.decodeAudioData(await res.arrayBuffer());
            this.sampleCache.set(url, decoded);
            return decoded;
        } catch {
            return null;
        }
    }

    private playSample(buffer: AudioBuffer, volume: number): void {
        if (!this.audioContext) return;
        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        const gain = this.audioContext.createGain();
        gain.gain.value = volume * this.volume;
        source.connect(gain);
        gain.connect(this.audioContext.destination);
        source.start(0);
    }

    async playSound(soundType: SoundType | string): Promise<void> {
        if (!this.getIsEnabled()) return;

        await this.initializeAudio();

        if (this.audioContext?.state === 'suspended') {
            try {
                await this.audioContext.resume();
            } catch {
                return;
            }
        }

        const st = soundType as SoundType;
        const urls = SOUND_FILE_URLS[st];
        if (urls?.length) {
            for (const url of urls) {
                const buffer = await this.loadSample(url);
                if (buffer) {
                    this.playSample(buffer, SOUND_FILE_VOLUME[st] ?? 1);
                    return;
                }
            }
        }

        await super.playSound(soundType);
    }
}

export const audioSystem = new AudioSystem();
