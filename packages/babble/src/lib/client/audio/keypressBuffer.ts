/**
 * Soft IBM Model M–style keypress: brief buckling-spring click + low bottom-out thump.
 * Avoids pure tones, which always read as beeps.
 */
export function createKeypressBuffer(ctx: AudioContext, masterVolume: number): AudioBuffer {
    const length = 0.055;
    const sampleRate = ctx.sampleRate;
    const samples = Math.floor(sampleRate * length);
    const buffer = ctx.createBuffer(1, samples, sampleRate);
    const data = buffer.getChannelData(0);

    let high = 0;
    let mid = 0;
    let low = 0;
    let phase = 0;
    const thumpFreq = 92;
    const gain = 0.14 * masterVolume;

    for (let i = 0; i < samples; i++) {
        const t = i / sampleRate;
        const attack = t < 0.0015 ? t / 0.0015 : 1;
        const clickEnv = attack * Math.exp(-t * 110);
        const thumpEnv = attack * Math.exp(-t * 48);

        const white = Math.random() * 2 - 1;
        // Emphasize mid band for the spring "clack", not hiss or boom.
        high += 0.42 * (white - high);
        mid += 0.18 * (high - mid);
        low += 0.07 * (mid - low);
        const click = (mid - low * 0.55) * clickEnv * 0.7;

        phase += (2 * Math.PI * thumpFreq) / sampleRate;
        const thump = Math.sin(phase) * thumpEnv * 0.28;

        data[i] = (click + thump) * gain;
    }

    return buffer;
}
