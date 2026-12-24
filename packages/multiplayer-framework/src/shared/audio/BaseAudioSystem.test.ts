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

function stubAudioGlobals(options?: { resumeHangs?: boolean; userActivationActive?: boolean | null }) {
    const instances: Array<{
        state: string;
        close: ReturnType<typeof vi.fn>;
        resume: ReturnType<typeof vi.fn>;
        createBuffer: ReturnType<typeof vi.fn>;
        createBufferSource: ReturnType<typeof vi.fn>;
        destination: object;
        sampleRate: number;
    }> = [];

    class FakeAudioContext {
        state = 'suspended';
        sampleRate = 44100;
        destination = {};
        close = vi.fn().mockResolvedValue(undefined);
        resume = options?.resumeHangs
            ? vi.fn().mockReturnValue(new Promise(() => {}))
            : vi.fn().mockImplementation(async function (this: { state: string }) {
                  this.state = 'running';
              });
        createBuffer = vi.fn(() => ({
            getChannelData: () => new Float32Array(1)
        }));
        createBufferSource = vi.fn(() => ({
            buffer: null as unknown,
            connect: vi.fn(),
            start: vi.fn()
        }));
        constructor() {
            instances.push(this as unknown as (typeof instances)[number]);
        }
    }

    const navigatorStub: Record<string, unknown> = {};
    if (options?.userActivationActive !== null && options?.userActivationActive !== undefined) {
        navigatorStub.userActivation = { isActive: options.userActivationActive };
    }

    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('window', {
        AudioContext: FakeAudioContext,
        webkitAudioContext: FakeAudioContext
    });
    vi.stubGlobal('navigator', navigatorStub);

    return { instances };
}

describe('BaseAudioSystem.unlockFromUserGesture', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('abandons a hung resume and recreates on a later unlock', () => {
        const { instances } = stubAudioGlobals({ resumeHangs: true });
        const audio = new BaseAudioSystem();

        audio.unlockFromUserGesture();
        expect(instances).toHaveLength(1);
        expect(instances[0]!.resume).toHaveBeenCalledTimes(1);

        audio.unlockFromUserGesture();

        expect(instances[0]!.close).toHaveBeenCalled();
        expect(instances).toHaveLength(2);
        expect(instances[1]!.resume).toHaveBeenCalledTimes(1);
    });

    it('no-ops when context is already running', () => {
        const { instances } = stubAudioGlobals();
        const audio = new BaseAudioSystem();

        audio.unlockFromUserGesture();
        instances[0]!.state = 'running';
        const created = instances.length;

        audio.unlockFromUserGesture();

        expect(instances).toHaveLength(created);
        expect(instances[0]!.close).not.toHaveBeenCalled();
    });

    it('does not create AudioContext when navigator.userActivation.isActive is false', () => {
        const { instances } = stubAudioGlobals({ userActivationActive: false });
        vi.stubGlobal('document', { addEventListener: vi.fn() });
        const audio = new BaseAudioSystem();

        audio.unlockFromUserGesture();

        expect(instances).toHaveLength(0);
    });

    it('creates AudioContext when navigator.userActivation.isActive is true', () => {
        const { instances } = stubAudioGlobals({ userActivationActive: true });
        const audio = new BaseAudioSystem();

        audio.unlockFromUserGesture();

        expect(instances).toHaveLength(1);
        expect(instances[0]!.resume).toHaveBeenCalled();
    });

    it('resumes before priming output so iOS honors the gesture start()', () => {
        const order: string[] = [];
        class FakeAudioContext {
            state = 'suspended';
            sampleRate = 44100;
            destination = {};
            close = vi.fn().mockResolvedValue(undefined);
            resume = vi.fn().mockImplementation(async function (this: { state: string }) {
                order.push('resume');
                this.state = 'running';
            });
            createBuffer = vi.fn(() => ({
                getChannelData: () => new Float32Array(1)
            }));
            createBufferSource = vi.fn(() => ({
                buffer: null as unknown,
                connect: vi.fn(),
                start: vi.fn(() => {
                    order.push('start');
                })
            }));
        }
        vi.stubGlobal('AudioContext', FakeAudioContext);
        vi.stubGlobal('window', {
            AudioContext: FakeAudioContext,
            webkitAudioContext: FakeAudioContext
        });
        vi.stubGlobal('navigator', { userActivation: { isActive: true } });

        const audio = new BaseAudioSystem();
        audio.unlockFromUserGesture();

        expect(order).toEqual(['resume', 'start']);
    });

    it('unlocks during initializeAudio when called inside transient activation', async () => {
        const { instances } = stubAudioGlobals({ userActivationActive: true });
        vi.stubGlobal('document', { addEventListener: vi.fn() });
        const audio = new BaseAudioSystem();

        await audio.initializeAudio();

        expect(instances).toHaveLength(1);
        expect(instances[0]!.resume).toHaveBeenCalled();
    });

    it('does not create context during initializeAudio without activation', async () => {
        const { instances } = stubAudioGlobals({ userActivationActive: false });
        vi.stubGlobal('document', { addEventListener: vi.fn() });
        const audio = new BaseAudioSystem();

        await audio.initializeAudio();

        expect(instances).toHaveLength(0);
    });
});

describe('BaseAudioSystem.unlockFromPointerEvent', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('unlocks on mouse pointerdown but not touch pointerdown', () => {
        const { instances } = stubAudioGlobals();
        const audio = new BaseAudioSystem();

        audio.unlockFromPointerEvent({ type: 'pointerdown', pointerType: 'touch' });
        expect(instances).toHaveLength(0);

        audio.unlockFromPointerEvent({ type: 'pointerdown', pointerType: 'mouse' });
        expect(instances).toHaveLength(1);
        expect(instances[0]!.resume).toHaveBeenCalled();
    });

    it('unlocks on touch pointerup (drag end) so drag-only play can hear SFX', () => {
        const { instances } = stubAudioGlobals();
        const audio = new BaseAudioSystem();

        audio.unlockFromPointerEvent({ type: 'pointerup', pointerType: 'touch' });
        expect(instances).toHaveLength(1);
        expect(instances[0]!.resume).toHaveBeenCalled();
    });

    it('ignores pointerleave so leave handlers do not unlock outside activation', () => {
        const { instances } = stubAudioGlobals();
        const audio = new BaseAudioSystem();

        audio.unlockFromPointerEvent({ type: 'pointerleave', pointerType: 'touch' });
        expect(instances).toHaveLength(0);
    });
});

describe('BaseAudioSystem.addUnlockListener events', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('registers pointerup/touchend (not touchstart) and does not create context without activation', async () => {
        const addEventListener = vi.fn();
        const { instances } = stubAudioGlobals({ userActivationActive: false });
        vi.stubGlobal('document', { addEventListener });

        const audio = new BaseAudioSystem();
        await audio.enable();

        expect(instances).toHaveLength(0);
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

    it('plays after unlock then resumeIfSuspended if context suspends again', async () => {
        const { instances } = stubAudioGlobals();
        vi.stubGlobal('document', { addEventListener: vi.fn() });

        const audio = new ConfigDrivenAudioSystem(
            { click: { type: 'note', frequencies: [{ t: 0, p: 440, d: 1 }], volume: 0.5, length: 0.1 } },
            { resumeIfSuspended: true }
        );

        audio.unlockFromUserGesture();
        expect(instances).toHaveLength(1);
        instances[0]!.state = 'suspended';

        await audio.playSound('click');

        expect(instances[0]!.resume).toHaveBeenCalled();
    });

    it('resumes an interrupted context when resumeIfSuspended is set', async () => {
        const starts: number[] = [];
        class FakeAudioContext {
            state = 'interrupted';
            sampleRate = 44100;
            destination = {};
            close = vi.fn().mockResolvedValue(undefined);
            resume = vi.fn().mockImplementation(async function (this: { state: string }) {
                this.state = 'running';
            });
            createBuffer = vi.fn(() => ({
                getChannelData: () => new Float32Array(8)
            }));
            createBufferSource = vi.fn(() => ({
                buffer: null as unknown,
                connect: vi.fn(),
                start: vi.fn(() => {
                    starts.push(1);
                })
            }));
        }
        vi.stubGlobal('AudioContext', FakeAudioContext);
        vi.stubGlobal('window', {
            AudioContext: FakeAudioContext,
            webkitAudioContext: FakeAudioContext
        });
        vi.stubGlobal('navigator', {});
        vi.stubGlobal('document', { addEventListener: vi.fn() });

        const audio = new ConfigDrivenAudioSystem(
            { click: { type: 'note', frequencies: [{ t: 0, p: 440, d: 1 }], volume: 0.5, length: 0.1 } },
            { resumeIfSuspended: true }
        );
        // Seed a live context the way a prior gesture would, then simulate iOS interruption.
        audio.unlockFromUserGesture();
        const ctx = (audio as unknown as { audioContext: { state: string; resume: ReturnType<typeof vi.fn> } })
            .audioContext;
        ctx.state = 'interrupted';
        starts.length = 0;
        ctx.resume.mockClear();

        await audio.playSound('click');

        expect(ctx.resume).toHaveBeenCalled();
        expect(starts.length).toBeGreaterThan(0);
    });
});
