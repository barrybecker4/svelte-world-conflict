import { describe, expect, it } from 'vitest';
import { getBlackSwanSoundForEvent } from '../audio/blackSwanSoundMap';
import { buildBlackSwanAlarmConfig } from '../audio/blackSwanAlarmSoundConfig';
import { SOUNDS, SOUND_ICONS } from '../audio/sounds';
import { SOUND_CONFIGS } from '../audio/soundConfigs';
import { SOUND_FILE_URLS, resolveSoundFileUrl } from '../audio/soundFiles';

describe('getBlackSwanSoundForEvent', () => {
    it('maps explosion-class event ids', () => {
        expect(getBlackSwanSoundForEvent('nuclear_war_extinction')).toBe(SOUNDS.BLACK_SWAN_EXPLOSION);
        expect(getBlackSwanSoundForEvent('alien_war')).toBe(SOUNDS.BLACK_SWAN_EXPLOSION);
        expect(getBlackSwanSoundForEvent('kessler_syndrome')).toBe(SOUNDS.BLACK_SWAN_EXPLOSION);
        expect(getBlackSwanSoundForEvent('planetary_independence_war')).toBe(SOUNDS.BLACK_SWAN_EXPLOSION);
    });

    it('maps alarm-bell event ids', () => {
        expect(getBlackSwanSoundForEvent('flash_crash')).toBe(SOUNDS.BLACK_SWAN_ALARM_BELL);
        expect(getBlackSwanSoundForEvent('flash_crash_stocks')).toBe(SOUNDS.BLACK_SWAN_ALARM_BELL);
        expect(getBlackSwanSoundForEvent('flash_crash_crypto')).toBe(SOUNDS.BLACK_SWAN_ALARM_BELL);
        expect(getBlackSwanSoundForEvent('ai_takeover')).toBe(SOUNDS.BLACK_SWAN_ALARM_BELL);
        expect(getBlackSwanSoundForEvent('ai_singularity_crisis')).toBe(SOUNDS.BLACK_SWAN_ALARM_BELL);
        expect(getBlackSwanSoundForEvent('supply_chain_collapse')).toBe(SOUNDS.BLACK_SWAN_ALARM_BELL);
        expect(getBlackSwanSoundForEvent('major_pandemic')).toBe(SOUNDS.BLACK_SWAN_ALARM_BELL);
    });

    it('defaults to generic alarm for unknown ids', () => {
        expect(getBlackSwanSoundForEvent('unknown_event')).toBe(SOUNDS.BLACK_SWAN_ALARM);
        expect(getBlackSwanSoundForEvent('')).toBe(SOUNDS.BLACK_SWAN_ALARM);
    });
});

describe('buildBlackSwanAlarmConfig', () => {
    it('is a note config with three identical rise/fall cycles', () => {
        const cfg = buildBlackSwanAlarmConfig(0.3);
        expect(cfg.type).toBe('note');
        if (cfg.type !== 'note') throw new Error('expected note');
        expect(cfg.length).toBeGreaterThan(0);
        expect(cfg.volume).toBeCloseTo(0.48);

        const riseLen = 11;
        const fallLen = 11;
        const oneCycle = riseLen + fallLen;
        expect(cfg.frequencies.length).toBe(oneCycle * 3);

        const firstPitch = cfg.frequencies[0].p;
        expect(cfg.frequencies[oneCycle].p).toBe(firstPitch);
        expect(cfg.frequencies[oneCycle * 2].p).toBe(firstPitch);
    });
});

describe('sound registry completeness', () => {
    it('every SOUNDS value has a synthesized config or at least one file URL', () => {
        for (const sound of Object.values(SOUNDS)) {
            const hasConfig = Boolean(SOUND_CONFIGS[sound]);
            const urls = SOUND_FILE_URLS[sound];
            const hasFile = Boolean(urls?.length);
            expect(hasConfig || hasFile, `missing audio backing for ${sound}`).toBe(true);
        }
    });
});

describe('resolveSoundFileUrl', () => {
    it('joins http pathPrefix without origin', () => {
        expect(resolveSoundFileUrl('https://cdn.example.com/', 'https://app.example.com', 'sounds/x.mp3')).toBe(
            'https://cdn.example.com/sounds/x.mp3'
        );
    });

    it('uses origin + path when pathPrefix is relative', () => {
        expect(resolveSoundFileUrl('/singularity/', 'https://example.com', 'sounds/x.mp3')).toBe(
            'https://example.com/singularity/sounds/x.mp3'
        );
    });

    it('when origin is undefined, returns normalized root-relative path', () => {
        expect(resolveSoundFileUrl('/app/', undefined, 'sounds/x.mp3')).toBe('/app/sounds/x.mp3');
    });
});

describe('SOUND_ICONS', () => {
    it('has an icon for every SOUNDS key, with overrides for abbreviated slugs', () => {
        for (const key of Object.keys(SOUNDS) as (keyof typeof SOUNDS)[]) {
            expect(SOUND_ICONS[key]).toBeDefined();
        }
        expect(SOUND_ICONS.BLACK_SWAN_ALARM).toBe('alarm');
        expect(SOUND_ICONS.CLICK).toBe('click');
    });
});
