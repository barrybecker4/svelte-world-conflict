import { afterEach, describe, expect, it, vi } from 'vitest';
import { BaseAudioSystem, ensurePlaybackAudioSession } from './BaseAudioSystem';
import { ConfigDrivenAudioSystem } from './configDrivenAudioSystem';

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

describe('BaseAudioSystem.unlockFromUserGesture', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    function stubSuspendedAudioContext() {
        const close = vi.fn().mockResolvedValue(undefined);
        let resumeResolve: (() => void) | undefined;
        const resume = vi.fn(
            () =>
                new Promise<void>(resolve => {
                    resumeResolve = resolve;
                })
        );
        const instances: Array<{ state: string; close: typeof close; resume: typeof resume }> = [];

        class FakeAudioContext {
            state = 'suspended';
            close = close;
            resume = resume;
            constructor() {
                instances.push(this as unknown as (typeof instances)[number]);
            }
        }

        vi.stubGlobal('AudioContext', FakeAudioContext);
        vi.stubGlobal('window', {
            AudioContext: FakeAudioContext,
            webkitAudioContext: FakeAudioContext
        });
        vi.stubGlobal('navigator', {});

        return { close, resume, instances, finishResume: () => resumeResolve?.() };
    }

    it('does not close/recreate while a gesture resume is already pending', () => {
        const { close, resume, instances } = stubSuspendedAudioContext();
        const audio = new BaseAudioSystem();

        audio.unlockFromUserGesture();
        expect(instances).toHaveLength(1);
        expect(resume).toHaveBeenCalledTimes(1);

        // Simulate pointermove spam while still suspended (iOS mid-drag).
        audio.unlockFromUserGesture();
        audio.unlockFromUserGesture();

        expect(close).not.toHaveBeenCalled();
        expect(instances).toHaveLength(1);
        expect(resume).toHaveBeenCalledTimes(1);
    });

    it('no-ops when context is already running', () => {
        const { close, resume, instances, finishResume } = stubSuspendedAudioContext();
        const audio = new BaseAudioSystem();

        audio.unlockFromUserGesture();
        instances[0]!.state = 'running';
        finishResume();

        audio.unlockFromUserGesture();

        expect(close).not.toHaveBeenCalled();
        expect(instances).toHaveLength(1);
        expect(resume).toHaveBeenCalledTimes(1);
    });
});

describe('ConfigDrivenAudioSystem.playSound', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('does not call resume() outside a user gesture when still suspended', async () => {
        const resume = vi.fn().mockResolvedValue(undefined);
        class FakeAudioContext {
            state = 'suspended';
            close = vi.fn().mockResolvedValue(undefined);
            resume = resume;
            createBuffer = vi.fn();
            createBufferSource = vi.fn();
            destination = {};
        }
        vi.stubGlobal('AudioContext', FakeAudioContext);
        vi.stubGlobal('window', {
            AudioContext: FakeAudioContext,
            webkitAudioContext: FakeAudioContext
        });
        vi.stubGlobal('navigator', {});
        vi.stubGlobal('document', {
            addEventListener: vi.fn()
        });

        const audio = new ConfigDrivenAudioSystem(
            { click: { type: 'note', frequencies: [{ t: 0, p: 440, d: 1 }], volume: 0.5, length: 0.1 } },
            { resumeIfSuspended: true }
        );

        await audio.playSound('click');

        // initializeAudio may construct a context; bare resume outside gesture must not run.
        expect(resume).not.toHaveBeenCalled();
    });
});
