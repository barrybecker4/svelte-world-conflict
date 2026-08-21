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
        const instances: Array<{
            state: string;
            close: ReturnType<typeof vi.fn>;
            resume: ReturnType<typeof vi.fn>;
            createBuffer: ReturnType<typeof vi.fn>;
            createBufferSource: ReturnType<typeof vi.fn>;
            destination: object;
        }> = [];

        class FakeAudioContext {
            state = 'suspended';
            sampleRate = 44100;
            destination = {};
            close = vi.fn().mockResolvedValue(undefined);
            resume = vi.fn().mockReturnValue(new Promise(() => {})); // hung — never resolves
            createBuffer = vi.fn(() => ({}));
            createBufferSource = vi.fn(() => ({
                buffer: null as unknown,
                connect: vi.fn(),
                start: vi.fn()
            }));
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

        return { instances };
    }

    it('abandons a hung resume and recreates on a later unlock (new pointerdown)', () => {
        const { instances } = stubSuspendedAudioContext();
        const audio = new BaseAudioSystem();

        audio.unlockFromUserGesture();
        expect(instances).toHaveLength(1);
        expect(instances[0]!.resume).toHaveBeenCalledTimes(1);
        expect(instances[0]!.createBufferSource).toHaveBeenCalled();

        // Second press while first resume() is still hung — must not get stuck forever.
        audio.unlockFromUserGesture();

        expect(instances[0]!.close).toHaveBeenCalled();
        expect(instances).toHaveLength(2);
        expect(instances[1]!.resume).toHaveBeenCalledTimes(1);
    });

    it('no-ops when context is already running', () => {
        const { instances } = stubSuspendedAudioContext();
        instances; // create via unlock
        const audio = new BaseAudioSystem();

        audio.unlockFromUserGesture();
        instances[0]!.state = 'running';
        const created = instances.length;

        audio.unlockFromUserGesture();

        expect(instances).toHaveLength(created);
        expect(instances[0]!.close).not.toHaveBeenCalled();
    });
});

describe('BaseAudioSystem.unlockFromPointerEvent', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    function stubSuspendedAudioContext() {
        const instances: Array<{
            state: string;
            close: ReturnType<typeof vi.fn>;
            resume: ReturnType<typeof vi.fn>;
            createBuffer: ReturnType<typeof vi.fn>;
            createBufferSource: ReturnType<typeof vi.fn>;
            destination: object;
        }> = [];

        class FakeAudioContext {
            state = 'suspended';
            sampleRate = 44100;
            destination = {};
            close = vi.fn().mockResolvedValue(undefined);
            resume = vi.fn().mockImplementation(async function (this: { state: string }) {
                this.state = 'running';
            });
            createBuffer = vi.fn(() => ({}));
            createBufferSource = vi.fn(() => ({
                buffer: null as unknown,
                connect: vi.fn(),
                start: vi.fn()
            }));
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

        return { instances };
    }

    it('unlocks on mouse pointerdown but not touch pointerdown', () => {
        const { instances } = stubSuspendedAudioContext();
        const audio = new BaseAudioSystem();

        audio.unlockFromPointerEvent({ type: 'pointerdown', pointerType: 'touch' });
        expect(instances).toHaveLength(0);

        audio.unlockFromPointerEvent({ type: 'pointerdown', pointerType: 'mouse' });
        expect(instances).toHaveLength(1);
        expect(instances[0]!.resume).toHaveBeenCalled();
    });

    it('unlocks on touch pointerup (drag end) so drag-only play can hear SFX', () => {
        const { instances } = stubSuspendedAudioContext();
        const audio = new BaseAudioSystem();

        audio.unlockFromPointerEvent({ type: 'pointerup', pointerType: 'touch' });
        expect(instances).toHaveLength(1);
        expect(instances[0]!.resume).toHaveBeenCalled();
    });

    it('ignores pointerleave so leave handlers do not unlock outside activation', () => {
        const { instances } = stubSuspendedAudioContext();
        const audio = new BaseAudioSystem();

        audio.unlockFromPointerEvent({ type: 'pointerleave', pointerType: 'touch' });
        expect(instances).toHaveLength(0);
    });
});

describe('BaseAudioSystem.addUnlockListener events', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('registers pointerup/touchend (not touchstart) for iOS drag unlock', async () => {
        const addEventListener = vi.fn();
        class FakeAudioContext {
            state = 'suspended';
            resume = vi.fn().mockResolvedValue(undefined);
        }
        vi.stubGlobal('AudioContext', FakeAudioContext);
        vi.stubGlobal('window', {
            AudioContext: FakeAudioContext,
            webkitAudioContext: FakeAudioContext
        });
        vi.stubGlobal('navigator', {});
        vi.stubGlobal('document', { addEventListener });

        const audio = new BaseAudioSystem();
        await audio.enable();

        const eventNames = addEventListener.mock.calls.map(call => call[0] as string);
        expect(eventNames).toEqual(
            expect.arrayContaining(['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'])
        );
        expect(eventNames).not.toContain('touchstart');
    });
});

describe('ConfigDrivenAudioSystem.playSound', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('falls back to resume() when resumeIfSuspended and no gesture promise', async () => {
        const resume = vi.fn().mockImplementation(async function (this: { state: string }) {
            this.state = 'running';
        });
        class FakeAudioContext {
            state = 'suspended';
            sampleRate = 44100;
            destination = {};
            close = vi.fn().mockResolvedValue(undefined);
            resume = resume;
            createBuffer = vi.fn(() => ({
                getChannelData: () => new Float32Array(1)
            }));
            createBufferSource = vi.fn(() => ({
                buffer: null as unknown,
                connect: vi.fn(),
                start: vi.fn()
            }));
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

        expect(resume).toHaveBeenCalled();
    });
});
