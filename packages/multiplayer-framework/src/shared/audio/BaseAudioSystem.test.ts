import { afterEach, describe, expect, it, vi } from 'vitest';
import { ensurePlaybackAudioSession } from './BaseAudioSystem';

describe('ensurePlaybackAudioSession', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('sets navigator.audioSession.type to playback when the API exists', () => {
        const audioSession = { type: 'auto' };
        vi.stubGlobal('navigator', { audioSession });

        ensurePlaybackAudioSession();

        expect(audioSession.type).toBe('playback');
    });

    it('no-ops when audioSession is missing', () => {
        vi.stubGlobal('navigator', {});

        expect(() => ensurePlaybackAudioSession()).not.toThrow();
    });

    it('swallows assignment errors', () => {
        const audioSession = {
            get type() {
                return 'auto';
            },
            set type(_value: string) {
                throw new Error('rejected');
            }
        };
        vi.stubGlobal('navigator', { audioSession });

        expect(() => ensurePlaybackAudioSession()).not.toThrow();
    });
});
