import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_RYU_POSES,
  clampRyuSizePx,
  getContextualBaselinePose,
  getRyuEvolutionProgress,
  getRyuEvolutionStage,
  getRyuEvolutionStageForSequence,
  getRyuPoseLabel,
  isRyuRoamingEnabled,
  isRyuStageUnlocked,
  mapAppEventToRyuPose,
  pickAutonomousRyuAntic,
  pickNextRyuPerchCorner,
  resolveRyuPerchBottomOffsetPx,
  resolveThrowReaction,
  RYU_DEFAULT_FLIGHT_MODE,
  RYU_DEFAULT_MOBILE_NAV_HEIGHT_PX,
  RYU_DEFAULT_SIZE_PX,
  RYU_FLIGHT_SPRING,
  RYU_MAX_SIZE_PX,
  RYU_MIN_SIZE_PX,
  RYU_MOBILE_NAV_GAP_PX,
  RYU_MOBILE_NAV_TOP_PAD_PX,
  RYU_STAGES,
  STAGE_EXPRESSIONS,
  stepRyuSpring2D,
} from './ryuLogic.ts';
import {
  getSpriteCellRect,
  processSpriteTransparencyBuffer,
  resolveRyuSpriteSpec,
} from './ryuSpriteEngine.ts';

test('RYU_STAGES defines strictly 3 Sequence-based stages (Hatchling, Drake, Dragon) with no 4th stage or role locks', () => {
  assert.equal(RYU_STAGES.length, 3);
  assert.deepEqual(
    RYU_STAGES.map((s) => ({stage: s.stage, title: s.title, unlockHint: s.unlockHint})),
    [
      {stage: 1, title: 'Hatchling', unlockHint: 'Seq 9–8'},
      {stage: 2, title: 'Drake', unlockHint: 'Seq 7–5'},
      {stage: 3, title: 'Dragon', unlockHint: 'Seq 4–0'},
    ]
  );

  // Direct Sequence number (9 down to 0) mapping
  assert.equal(getRyuEvolutionStageForSequence(9), 1);
  assert.equal(getRyuEvolutionStageForSequence(8), 1);
  assert.equal(getRyuEvolutionStageForSequence(7), 2);
  assert.equal(getRyuEvolutionStageForSequence(6), 2);
  assert.equal(getRyuEvolutionStageForSequence(5), 2);
  assert.equal(getRyuEvolutionStageForSequence(4), 3);
  assert.equal(getRyuEvolutionStageForSequence(3), 3); // Seq 3 · Eternal unlocks all 3 stages
  assert.equal(getRyuEvolutionStageForSequence(2), 3);
  assert.equal(getRyuEvolutionStageForSequence(1), 3);
  assert.equal(getRyuEvolutionStageForSequence(0), 3);

  // rankIndex (1 = Seq 9 ... 7 = Seq 3 ... 10 = Seq 0) mapping
  assert.equal(getRyuEvolutionStage(1), 1);
  assert.equal(getRyuEvolutionStage(2), 1);
  assert.equal(getRyuEvolutionStage(3), 2);
  assert.equal(getRyuEvolutionStage(5), 2);
  assert.equal(getRyuEvolutionStage(6), 3);
  assert.equal(getRyuEvolutionStage(7), 3);
  assert.equal(getRyuEvolutionStage(10), 3);

  assert.equal(isRyuStageUnlocked(1, 1), true);
  assert.equal(isRyuStageUnlocked(2, 2), false);
  assert.equal(isRyuStageUnlocked(2, 3), true);
  assert.equal(isRyuStageUnlocked(3, 5), false);
  assert.equal(isRyuStageUnlocked(3, 6), true);
  assert.equal(isRyuStageUnlocked(1, 7), true);
  assert.equal(isRyuStageUnlocked(2, 7), true);
  assert.equal(isRyuStageUnlocked(3, 7), true);
});

test('STAGE_EXPRESSIONS are strictly isolated per stage with consistent character designs (16 / 25 / 32)', () => {
  assert.equal(STAGE_EXPRESSIONS[1].length, 16);
  assert.equal(STAGE_EXPRESSIONS[2].length, 25);
  assert.equal(STAGE_EXPRESSIONS[3].length, 32);

  // Stage 1 resolves ONLY to Sheet 1 (Hatchling)
  for (const pose of ALL_RYU_POSES) {
    const spec = resolveRyuSpriteSpec(1, pose);
    assert.equal(spec.sheet, 'stage1', `Stage 1 pose ${pose} must use stage1 sheet`);
  }

  // Stage 2 resolves ONLY to Drake sheets (`stage23` cols 0–2, `dj_monarch` cols 0–1, or `stage2_exp` cols 0–1)
  for (const pose of ALL_RYU_POSES) {
    const spec = resolveRyuSpriteSpec(2, pose);
    assert.ok(
      spec.sheet === 'stage23' || spec.sheet === 'dj_monarch' || spec.sheet === 'stage2_exp',
      `Stage 2 pose ${pose} must use Drake sheets (got ${spec.sheet})`
    );
    if (spec.sheet === 'stage23') {
      assert.ok(spec.col >= 0 && spec.col <= 2, `Stage 2 stage23 col ${spec.col} must stay in 0..2`);
    } else if (spec.sheet === 'dj_monarch') {
      assert.ok(spec.col >= 0 && spec.col <= 1, `Stage 2 dj_monarch col ${spec.col} must stay in 0..1`);
    } else {
      assert.ok(spec.col >= 0 && spec.col <= 1, `Stage 2 stage2_exp col ${spec.col} must stay in 0..1`);
    }
  }

  // Stage 3 resolves ONLY to Armored Dragon sheets (`dj_monarch` cols 2–3, `stage3_exp_a`, `stage3_exp_b`)
  for (const pose of ALL_RYU_POSES) {
    const spec = resolveRyuSpriteSpec(3, pose);
    assert.ok(
      spec.sheet === 'dj_monarch' || spec.sheet === 'stage3_exp_a' || spec.sheet === 'stage3_exp_b',
      `Stage 3 pose ${pose} must use Armored Dragon sheets (got ${spec.sheet})`
    );
    if (spec.sheet === 'dj_monarch') {
      assert.ok(spec.col >= 2 && spec.col <= 3, `Stage 3 dj_monarch col ${spec.col} must stay in 2..3`);
    }
  }

  // Exact Stage 2 & Stage 3 label spot-checks
  const stage2Labels = STAGE_EXPRESSIONS[2].map((p) => getRyuPoseLabel(p));
  assert.ok(stage2Labels.includes('DJ Singing'));
  assert.ok(stage2Labels.includes('Note Orb'));
  assert.ok(stage2Labels.includes('DJ Chill Nap'));
  assert.ok(stage2Labels.includes('Popcorn'));
  assert.ok(stage2Labels.includes('Ledge Peek'));

  const stage3Labels = STAGE_EXPRESSIONS[3].map((p) => getRyuPoseLabel(p));
  assert.ok(stage3Labels.includes('Overdrive'));
  assert.ok(stage3Labels.includes('Flame Breath'));
  assert.ok(stage3Labels.includes('Searching'));
  assert.ok(stage3Labels.includes('Royal Bow'));
});

test('getRyuEvolutionProgress computes remaining Sequences accurately across Stages 1-3', () => {
  const s1 = getRyuEvolutionProgress(1); // Seq 9 Initiate
  assert.equal(s1.stage, 1);
  assert.equal(s1.sequenceNumber, 9);
  assert.equal(s1.nextStage, 2);
  assert.equal(s1.nextStageTitle, 'Drake');
  assert.equal(s1.nextSequenceLabel, 'Seq 7');
  assert.equal(s1.sequencesRemaining, 2);
  assert.equal(s1.allStagesUnlocked, false);

  const s2 = getRyuEvolutionProgress(4); // Seq 6 Conqueror
  assert.equal(s2.stage, 2);
  assert.equal(s2.sequenceNumber, 6);
  assert.equal(s2.nextStage, 3);
  assert.equal(s2.nextStageTitle, 'Dragon');
  assert.equal(s2.nextSequenceLabel, 'Seq 4');
  assert.equal(s2.sequencesRemaining, 2);
  assert.equal(s2.allStagesUnlocked, false);

  const s3 = getRyuEvolutionProgress(7); // Seq 3 Eternal
  assert.equal(s3.stage, 3);
  assert.equal(s3.sequenceNumber, 3);
  assert.equal(s3.nextStage, null);
  assert.equal(s3.allStagesUnlocked, true);
  assert.equal(s3.stageProgressPct, 100);
});

test('clampRyuSizePx clamps smoothly between 52px and 112px with 72px default', () => {
  assert.equal(RYU_DEFAULT_SIZE_PX, 72);
  assert.equal(clampRyuSizePx(Number.NaN), 72);
  assert.equal(clampRyuSizePx(10), RYU_MIN_SIZE_PX);
  assert.equal(clampRyuSizePx(250), RYU_MAX_SIZE_PX);
  assert.equal(clampRyuSizePx(88.4), 88);
});

test('pickNextRyuPerchCorner toggles cleanly between bottom-right and bottom-left without top-right', () => {
  const first = pickNextRyuPerchCorner('bottom-right');
  const second = pickNextRyuPerchCorner(first);
  assert.equal(first, 'bottom-left');
  assert.equal(second, 'bottom-right');
  assert.equal(pickNextRyuPerchCorner('top-right'), 'bottom-right');
  assert.notEqual(pickNextRyuPerchCorner('bottom-right', 0.2), 'bottom-right');
  assert.notEqual(pickNextRyuPerchCorner('bottom-left', 0.8), 'bottom-left');
});

test('stepRyuSpring2D converges cleanly to target using 60fps spring constants', () => {
  assert.equal(RYU_FLIGHT_SPRING.stiffness, 120);
  assert.equal(RYU_FLIGHT_SPRING.damping, 18);
  assert.equal(RYU_FLIGHT_SPRING.mass, 0.8);

  let state = {x: 40, y: 80, vx: 0, vy: 0};
  const target = {x: 280, y: 520};
  let settled = false;
  for (let i = 0; i < 180; i++) {
    const next = stepRyuSpring2D(state, target, 1 / 60);
    state = next.state;
    if (next.settled) {
      settled = true;
      break;
    }
  }
  assert.equal(settled, true);
  assert.equal(state.x, target.x);
  assert.equal(state.y, target.y);
});

test('getSpriteCellRect returns strictly in-bounds positive pixel rectangles for every sheet cell', () => {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const rect = getSpriteCellRect('stage1', r, c, 1536, 1024);
      assert.ok(rect.sw > 200 && rect.sh > 200);
      assert.ok(rect.sx >= 0 && rect.sx + rect.sw <= 1536);
      assert.ok(rect.sy >= 0 && rect.sy + rect.sh <= 1024);
    }
  }
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const rect = getSpriteCellRect('stage23', r, c, 1774, 887);
      assert.ok(rect.sw > 200 && rect.sh > 200);
      assert.ok(rect.sx >= 0 && rect.sx + rect.sw <= 1774);
      assert.ok(rect.sy >= 0 && rect.sy + rect.sh <= 887);
    }
  }
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const rect = getSpriteCellRect('dj_monarch', r, c, 2496, 1664);
      assert.ok(rect.sw > 400 && rect.sh > 300);
      assert.ok(rect.sx >= 0 && rect.sx + rect.sw <= 2496);
      assert.ok(rect.sy >= 0 && rect.sy + rect.sh <= 1664);
    }
  }
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 2; c++) {
      const rect = getSpriteCellRect('stage2_exp', r, c, 1024, 1536);
      assert.ok(rect.sw > 300 && rect.sh > 300);
      assert.ok(rect.sx >= 0 && rect.sx + rect.sw <= 1024);
      assert.ok(rect.sy >= 0 && rect.sy + rect.sh <= 1536);
    }
  }
  for (const sheet of ['stage3_exp_a', 'stage3_exp_b'] as const) {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        const rect = getSpriteCellRect(sheet, r, c, 1230, 1278);
        assert.ok(rect.sw > 300 && rect.sh > 250);
        assert.ok(rect.sx >= 0 && rect.sx + rect.sw <= 1230);
        assert.ok(rect.sy >= 0 && rect.sy + rect.sh <= 1278);
      }
    }
  }
});

test('processSpriteTransparencyBuffer strips outer #000000 black box while preserving interior dark navy scales', () => {
  const w = 10;
  const h = 10;
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4 + 3] = 255;
  }
  for (let y = 3; y <= 6; y++) {
    for (let x = 3; x <= 6; x++) {
      const o = (y * w + x) * 4;
      buf[o] = 18;
      buf[o + 1] = 22;
      buf[o + 2] = 52;
      buf[o + 3] = 255;
    }
  }
  const eyeO = (4 * w + 4) * 4;
  buf[eyeO] = 2;
  buf[eyeO + 1] = 2;
  buf[eyeO + 2] = 3;
  buf[eyeO + 3] = 255;

  const bounds = processSpriteTransparencyBuffer(buf, w, h);
  assert.equal(bounds.hasContent, true);
  assert.equal(bounds.minX, 3);
  assert.equal(bounds.maxX, 6);
  assert.equal(bounds.minY, 3);
  assert.equal(bounds.maxY, 6);
  assert.equal(buf[3], 0);
  assert.equal(buf[(3 * w + 3) * 4 + 3], 255);
  assert.equal(buf[eyeO + 3], 255);
});

test('throw reactions, contextual poses, app events, and autonomous starlight teleportation work cleanly', () => {
  assert.equal(resolveThrowReaction(1200).pose, 'shocked_exclaim');
  assert.equal(resolveThrowReaction(300).pose, 'cheeky_wink');

  assert.equal(getContextualBaselinePose('anime', false, 1), 'anime_popcorn');
  assert.equal(getContextualBaselinePose('anime', false, 2), 'anime_popcorn');
  assert.equal(getContextualBaselinePose('anime', false, 3), 'anime_popcorn');
  assert.equal(getContextualBaselinePose('manga', false, 2), 'manga_book');
  assert.equal(getContextualBaselinePose('manga', false, 3), 'manga_book');
  assert.equal(getContextualBaselinePose('explore', false, 3), 'search_magnifier');
  assert.equal(getContextualBaselinePose('anime', true, 1), 'music_headphones');
  assert.equal(getContextualBaselinePose('anime', true, 3), 'music_headphones');

  assert.equal(mapAppEventToRyuPose('ryuxy:media-rated', {rating: 10}, 1)?.pose, 'love_heart_eyes');
  assert.equal(mapAppEventToRyuPose('ryuxy:media-rated', {rating: 10}, 3)?.pose, 'love_heart_eyes');
  assert.equal(mapAppEventToRyuPose('ryuxy:music-state', {isPlaying: true}, 2)?.pose, 'dj_singing');
  assert.equal(mapAppEventToRyuPose('ryuxy:music-state', {isPlaying: true}, 3)?.pose, 'dj_singing');
  assert.equal(mapAppEventToRyuPose('ryuxy:raphael-summon', {}, 3)?.pose, 'search_magnifier');
  assert.equal(mapAppEventToRyuPose('ryuxy:media-rated', {rating: 4, status: 'dropped'}, 1)?.pose, 'sad_teary');
  assert.equal(mapAppEventToRyuPose('ryuxy:media-rated', {rating: 4, status: 'dropped'}, 3)?.pose, 'heartbreak_sad');

  const xpReaction = mapAppEventToRyuPose('ryuxy:xp-earned', {amount: 15}, 1);
  assert.equal(xpReaction?.pose, 'excited_sparkle');
  assert.equal(xpReaction?.celebrateHop, true);
  assert.equal(xpReaction?.quip, '+15 XP!');
  assert.equal(mapAppEventToRyuPose('ryuxy:level-up', {}, 3)?.pose, 'overdrive_flame');

  assert.equal(RYU_DEFAULT_FLIGHT_MODE, 'perch');
  assert.equal(isRyuRoamingEnabled(undefined), false);
  assert.equal(isRyuRoamingEnabled('perch'), false);
  assert.equal(isRyuRoamingEnabled('roam'), true);

  const idleWarp = pickAutonomousRyuAntic({flightMode: 'perch', activeTab: 'explore', stage: 3, seed: 0.9});
  assert.equal(idleWarp.shouldTeleport, false);
  assert.equal(idleWarp.shouldRoam, false);
});

test('resolveRyuPerchBottomOffsetPx keeps mobile Ryu snug above the floating pill rim unless a composer is open', () => {
  const mobileSnug = resolveRyuPerchBottomOffsetPx({
    navHeightPx: RYU_DEFAULT_MOBILE_NAV_HEIGHT_PX,
    navVisible: true,
    isDesktop: false,
    hasBottomComposer: false,
  });
  assert.equal(
    mobileSnug,
    RYU_DEFAULT_MOBILE_NAV_HEIGHT_PX - RYU_MOBILE_NAV_TOP_PAD_PX + RYU_MOBILE_NAV_GAP_PX
  );
  assert.equal(mobileSnug, 75);

  const mobileComposer = resolveRyuPerchBottomOffsetPx({
    navHeightPx: RYU_DEFAULT_MOBILE_NAV_HEIGHT_PX,
    navVisible: true,
    isDesktop: false,
    hasBottomComposer: true,
  });
  assert.equal(mobileComposer, 158);

  const desktopDefault = resolveRyuPerchBottomOffsetPx({
    navHeightPx: RYU_DEFAULT_MOBILE_NAV_HEIGHT_PX,
    navVisible: true,
    isDesktop: true,
    hasBottomComposer: false,
  });
  assert.equal(desktopDefault, 23);
});

