import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  computeProgressBarPercent,
  isFinishedReleaseStatus,
  isOngoingReleaseStatus,
  isProgressIncrementDisabled,
  resolveEffectiveTotalUnits,
  resolveProgressOnManualStatusChange,
  resolveWatchStatusOnProgressChange,
} from './watchProgress';
import {classifyRaphaelErrorMessage} from './raphaelErrors';
import {buildExploreSwrKey, normalizeCinemaLanguage} from '../services/exploreHelpers';

describe('watchProgress', () => {
  it('classifies finished vs ongoing statuses accurately', () => {
    assert.equal(isFinishedReleaseStatus('FINISHED'), true);
    assert.equal(isFinishedReleaseStatus('Completed'), true);
    assert.equal(isFinishedReleaseStatus('Released'), true);
    assert.equal(isFinishedReleaseStatus('RELEASING'), false);
    assert.equal(isOngoingReleaseStatus('RELEASING'), true);
    assert.equal(isOngoingReleaseStatus('Airing'), true);
    assert.equal(isOngoingReleaseStatus('Publishing'), true);
    assert.equal(isOngoingReleaseStatus('FINISHED'), false);
  });

  it('auto-completes finished series & manga when progress reaches total', () => {
    assert.equal(
      resolveWatchStatusOnProgressChange({
        currentStatus: 'watching',
        mediaStatus: 'FINISHED',
        nextProgress: 13,
        totalUnits: 13,
        format: 'TV',
      }),
      'completed'
    );
    assert.equal(
      resolveWatchStatusOnProgressChange({
        currentStatus: 'watch_later',
        mediaStatus: 'FINISHED',
        nextProgress: 120,
        totalUnits: 120,
        format: 'MANGA',
      }),
      'completed'
    );
    assert.equal(
      isProgressIncrementDisabled({
        mediaStatus: 'FINISHED',
        currentProgress: 13,
        totalUnits: 13,
        format: 'TV',
      }),
      true
    );
  });

  it('never auto-completes ongoing/airing/publishing titles and keeps +1 enabled', () => {
    assert.equal(
      resolveWatchStatusOnProgressChange({
        currentStatus: 'watching',
        mediaStatus: 'RELEASING',
        nextProgress: 1120,
        totalUnits: 1120,
        format: 'TV',
      }),
      'watching'
    );
    assert.equal(
      resolveWatchStatusOnProgressChange({
        currentStatus: 'watching',
        mediaStatus: 'RELEASING',
        nextProgress: 250,
        totalUnits: 250,
        format: 'MANGA',
      }),
      'watching'
    );
    assert.equal(
      isProgressIncrementDisabled({
        mediaStatus: 'RELEASING',
        currentProgress: 250,
        totalUnits: 250,
        format: 'MANGA',
      }),
      false
    );
  });

  it('reverts Completed to Watching/Reading on step-back undo below total', () => {
    assert.equal(
      resolveWatchStatusOnProgressChange({
        currentStatus: 'completed',
        mediaStatus: 'FINISHED',
        nextProgress: 12,
        totalUnits: 13,
        format: 'TV',
      }),
      'watching'
    );
    assert.equal(
      resolveWatchStatusOnProgressChange({
        currentStatus: 'completed',
        mediaStatus: 'FINISHED',
        nextProgress: 2,
        totalUnits: 3,
        format: 'MOVIE',
      }),
      'watching'
    );
  });

  it('preserves multi-part movie totals and fills them on manual Completed', () => {
    assert.equal(
      resolveEffectiveTotalUnits({format: 'MOVIE', totalUnits: 3}),
      3
    );
    assert.equal(
      resolveProgressOnManualStatusChange({
        nextStatus: 'completed',
        mediaStatus: 'FINISHED',
        currentProgress: 1,
        totalUnits: 3,
        format: 'MOVIE',
      }),
      3
    );
    // Single-part movie defaults to 1
    assert.equal(
      resolveProgressOnManualStatusChange({
        nextStatus: 'completed',
        mediaStatus: 'FINISHED',
        currentProgress: 0,
        totalUnits: null,
        format: 'MOVIE',
      }),
      1
    );
  });

  it('always renders 100% progress bar width for Completed items', () => {
    assert.equal(computeProgressBarPercent(1, 3, 'completed'), 100);
    assert.equal(computeProgressBarPercent(0, 12, 'completed'), 100);
    assert.equal(computeProgressBarPercent(1, 3, 'watching'), 33);
    assert.equal(computeProgressBarPercent(6, 12, 'watching'), 50);
  });
});

describe('raphaelErrors & cinema language filter', () => {
  it('classifies API key, rate limit, model, network, and timeout errors accurately', () => {
    assert.match(classifyRaphaelErrorMessage(new Error('No AI API key configured')), /API key/i);
    assert.match(classifyRaphaelErrorMessage(new Error('429 RESOURCE_EXHAUSTED quota')), /rate limit/i);
    assert.match(classifyRaphaelErrorMessage(new Error('404 model not found')), /model is unavailable/i);
    assert.match(classifyRaphaelErrorMessage(new Error('Failed to fetch')), /network/i);
    const timeoutErr = new Error('signal timed out');
    timeoutErr.name = 'TimeoutError';
    assert.match(classifyRaphaelErrorMessage(timeoutErr), /too long/i);
    // Generic non-timeout message must NOT become a timeout message
    assert.doesNotMatch(classifyRaphaelErrorMessage(new Error('Internal server boom')), /too long/i);
  });

  it('allowlists TMDB cinema language codes and includes them in SWR keys', () => {
    assert.equal(normalizeCinemaLanguage('hi'), 'hi');
    assert.equal(normalizeCinemaLanguage(' EN '), 'en');
    assert.equal(normalizeCinemaLanguage('ko'), 'ko');
    assert.equal(normalizeCinemaLanguage('ja'), 'ja');
    assert.equal(normalizeCinemaLanguage('xx&include_adult=true'), '');
    assert.equal(
      buildExploreSwrKey({
        exploreMode: 'cinema',
        query: '',
        status: '',
        genre: '',
        format: '',
        animeSort: '',
        showSeasonal: false,
        seasonMode: 'current',
        cinemaKind: 'movie',
        cinemaGenreId: '',
        cinemaSort: 'trending',
        cinemaLanguage: 'hi',
      }),
      'cinema||movie||trending|hi'
    );
  });
});
