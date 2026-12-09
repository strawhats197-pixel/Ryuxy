import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLD_BOOT_STORAGE_KEY,
  CREST_ASSEMBLY_TIMINGS,
  CREST_MEDALLION_BEZELS,
  CREST_THEME_PALETTES,
  RANK_CREST_KEYS,
  getActiveAssemblyStage,
  getCrestImagePath,
  getCrestMedallionBezel,
  getCrestThemePalette,
  hasColdBootPlayed,
  markColdBootPlayed,
  normalizeRankCrestKey,
} from './crestEmblems';

test('normalizeRankCrestKey maps all 9 rank & role names and legacy aliases', () => {
  assert.equal(normalizeRankCrestKey('Monarch'), 'monarch');
  assert.equal(normalizeRankCrestKey('owner'), 'monarch');
  assert.equal(normalizeRankCrestKey('Sentinel'), 'sentinel');
  assert.equal(normalizeRankCrestKey('admin'), 'sentinel');
  assert.equal(normalizeRankCrestKey('Transcendent'), 'transcendent');
  assert.equal(normalizeRankCrestKey('Celestial'), 'celestial');
  assert.equal(normalizeRankCrestKey('sovereign'), 'celestial');
  assert.equal(normalizeRankCrestKey('Eclipse'), 'eclipse');
  assert.equal(normalizeRankCrestKey('Nova'), 'nova');
  assert.equal(normalizeRankCrestKey('Flame'), 'flame');
  assert.equal(normalizeRankCrestKey('vanguard'), 'flame');
  assert.equal(normalizeRankCrestKey('Ember'), 'ember');
  assert.equal(normalizeRankCrestKey('awakened'), 'ember');
  assert.equal(normalizeRankCrestKey('Spark'), 'spark');
  assert.equal(normalizeRankCrestKey('unknown-rank'), 'spark');
});

test('getCrestImagePath resolves all 9 cleaned PNG assets under /crests/', () => {
  assert.equal(RANK_CREST_KEYS.length, 9);
  for (const key of RANK_CREST_KEYS) {
    assert.equal(getCrestImagePath(key), `/crests/${key}.png`);
  }
  assert.equal(getCrestImagePath('owner'), '/crests/monarch.png');
  assert.equal(getCrestImagePath('admin'), '/crests/sentinel.png');
});

test('CREST_THEME_PALETTES matches required signature colors for all 9 emblems', () => {
  assert.equal(CREST_THEME_PALETTES.monarch.primary, '#FBBF24');
  assert.equal(CREST_THEME_PALETTES.monarch.secondary, '#E11D48');
  assert.equal(CREST_THEME_PALETTES.sentinel.primary, '#14B8A6');
  assert.equal(CREST_THEME_PALETTES.sentinel.secondary, '#8B5CF6');
  assert.equal(CREST_THEME_PALETTES.transcendent.primary, '#FBBF24');
  assert.equal(CREST_THEME_PALETTES.transcendent.secondary, '#38BDF8');
  assert.equal(CREST_THEME_PALETTES.celestial.primary, '#38BDF8');
  assert.equal(CREST_THEME_PALETTES.eclipse.primary, '#8B5CF6');
  assert.equal(CREST_THEME_PALETTES.nova.primary, '#FB7185');
  assert.equal(CREST_THEME_PALETTES.flame.primary, '#F97316');
  assert.equal(CREST_THEME_PALETTES.ember.primary, '#F59E0B');
  assert.equal(CREST_THEME_PALETTES.spark.primary, '#E2E8F0');
  assert.equal(getCrestThemePalette('MONARCH').key, 'monarch');
});

test('CREST_MEDALLION_BEZELS defines bespoke double-bezel rims and spotlight glows for all 9 emblems', () => {
  for (const key of RANK_CREST_KEYS) {
    const bezel = CREST_MEDALLION_BEZELS[key];
    assert.ok(bezel.rimClass.includes('border'));
    assert.ok(bezel.spotlightColor.startsWith('rgba('));
  }
  assert.ok(getCrestMedallionBezel('monarch').rimClass.includes('border-amber-400/70'));
  assert.ok(getCrestMedallionBezel('sentinel').rimClass.includes('border-teal-400/65'));
  assert.ok(getCrestMedallionBezel('transcendent').rimClass.includes('border-amber-300/65'));
});

test('CREST_ASSEMBLY_TIMINGS aligns with the 2.4s 4-stage mechanical assembly schedule', () => {
  assert.equal(CREST_ASSEMBLY_TIMINGS.totalDurationMs, 2400);
  assert.equal(CREST_ASSEMBLY_TIMINGS.stage1Outer.startMs, 0);
  assert.equal(CREST_ASSEMBLY_TIMINGS.stage1Outer.endMs, 500);
  assert.equal(CREST_ASSEMBLY_TIMINGS.stage2Wings.startMs, 350);
  assert.equal(CREST_ASSEMBLY_TIMINGS.stage2Wings.endMs, 850);
  assert.equal(CREST_ASSEMBLY_TIMINGS.stage3Core.startMs, 700);
  assert.equal(CREST_ASSEMBLY_TIMINGS.stage3Core.endMs, 1150);
  assert.equal(CREST_ASSEMBLY_TIMINGS.stage4Ignition.startMs, 1100);
  assert.equal(CREST_ASSEMBLY_TIMINGS.stage4Ignition.endMs, 2400);

  assert.equal(getActiveAssemblyStage(0), 1);
  assert.equal(getActiveAssemblyStage(349), 1);
  assert.equal(getActiveAssemblyStage(350), 2);
  assert.equal(getActiveAssemblyStage(700), 3);
  assert.equal(getActiveAssemblyStage(1100), 4);
  assert.equal(getActiveAssemblyStage(2400), 4);
});

test('cold-boot guard uses sessionStorage ryuxy_cold_boot_played so LaunchCrestOverlay runs only once per session', () => {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as {window?: unknown}).window;
  (globalThis as {window?: unknown}).window = {
    sessionStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
    },
  };
  try {
    assert.equal(COLD_BOOT_STORAGE_KEY, 'ryuxy_cold_boot_played');
    assert.equal(hasColdBootPlayed(), false);
    markColdBootPlayed();
    assert.equal(store.get('ryuxy_cold_boot_played'), '1');
    assert.equal(hasColdBootPlayed(), true);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as {window?: unknown}).window;
    } else {
      (globalThis as {window?: unknown}).window = prevWindow;
    }
  }
});
