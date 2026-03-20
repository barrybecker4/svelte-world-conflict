import type { SoundConfig } from 'multiplayer-framework/shared';

function buildRiseFallFrequencies(
    risePitches: number[],
    fallPitches: number[],
    step: number,
    duration: number
): { t: number; p: number; d: number }[] {
    const frequencies: { t: number; p: number; d: number }[] = [];
    let time = 0;

    for (const pitch of risePitches) {
        frequencies.push({ t: time, p: pitch, d: duration });
        time += step;
    }

    for (const pitch of fallPitches) {
        frequencies.push({ t: time, p: pitch, d: duration });
        time += step;
    }

    return frequencies;
}

export function buildBlackSwanAlarmConfig(alarmVolume: number): SoundConfig {
    const step = 0.05;
    const duration = 2.2;
    const rise = [320, 360, 400, 450, 500, 560, 620, 700, 780, 880, 980];
    const fall = [980, 880, 780, 700, 620, 560, 500, 450, 400, 360, 320];
    const firstCycle = buildRiseFallFrequencies(rise, fall, step, duration);
    const secondCycle = buildRiseFallFrequencies(rise, fall, step, duration);
    const thirdCycle = buildRiseFallFrequencies(rise, fall, step, duration);
    const frequencies = firstCycle.concat(secondCycle).concat(thirdCycle);
    const lastNote = frequencies[frequencies.length - 1];
    const length = lastNote.t + 0.2;

    return {
        type: 'note',
        frequencies,
        volume: alarmVolume * 1.6,
        length
    };
}
