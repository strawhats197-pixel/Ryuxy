import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  COLLAPSED_ORB_SIZE_PX,
  COMPANION_TWO_ORB_WIDTH_PX,
  DISCOVERY_PILL_TABS,
  DOCK_GAP_PX,
  DOCK_HEIGHT_PX,
  PROFILE_EXPANDED_PILL_WIDTH_PX,
  PROFILE_MENU_ITEMS,
  RYU_DOCK_CLEARANCE_PX,
  SYSTEM_CONSOLE_MENU_ITEM,
  getProfileSectionLabel,
  resolveActiveDockGroup,
  resolveDiscoveryTabIndex,
  resolveDockElementLayout,
  resolveDockMorphState,
  resolveDockPillWidths,
  resolveLastDiscoveryTab,
  resolveProfileFooterState,
  resolveProfileIdentityDisplay,
  resolveProfilePillLabel,
  resolveRightPillDestination,
  resolveScrollShrink,
  shouldFadeRyuForPopover,
  shouldShowProfileAura,
} from './liquidGlassDock.ts';

describe('liquidGlassDock 2-pill helpers', () => {
  it('defines the 3 fixed discovery tabs for Pill 1', () => {
    assert.deepEqual(
      DISCOVERY_PILL_TABS.map((t) => t.label),
      ['Home', 'Explore', 'Read']
    );
    assert.equal(resolveDiscoveryTabIndex('anime'), 0);
    assert.equal(resolveDiscoveryTabIndex('explore'), 1);
    assert.equal(resolveDiscoveryTabIndex('manga'), 2);
    assert.equal(resolveDiscoveryTabIndex('lists'), -1);
    assert.equal(resolveDiscoveryTabIndex('profile'), -1);
  });

  it('resolves active dock group accurately for the 2-pill architecture', () => {
    assert.equal(resolveActiveDockGroup('anime', false), 'discovery');
    assert.equal(resolveActiveDockGroup('explore', false), 'discovery');
    assert.equal(resolveActiveDockGroup('manga', false), 'discovery');
    assert.equal(resolveActiveDockGroup('lists', false), 'lists');
    assert.equal(resolveActiveDockGroup('friends', false), 'profile');
    assert.equal(resolveActiveDockGroup('profile', false), 'profile');
    assert.equal(resolveActiveDockGroup('anime', true), 'profile');
  });

  it('resolves exact 3-state squeeze-morph dock modes and last discovery tab', () => {
    assert.equal(resolveDockMorphState('anime', false), 'discovery');
    assert.equal(resolveDockMorphState('explore', false), 'discovery');
    assert.equal(resolveDockMorphState('manga', false), 'discovery');
    assert.equal(resolveDockMorphState('lists', false), 'lists');
    assert.equal(resolveDockMorphState('profile', false), 'profile');
    assert.equal(resolveDockMorphState('friends', false), 'profile');
    assert.equal(resolveDockMorphState('anime', true), 'menu');
    assert.equal(resolveDockMorphState('lists', true), 'menu');
    assert.equal(resolveDockMorphState('profile', true), 'menu');

    assert.equal(resolveLastDiscoveryTab('explore', 'anime'), 'explore');
    assert.equal(resolveLastDiscoveryTab('manga', 'explore'), 'manga');
    assert.equal(resolveLastDiscoveryTab('lists', 'explore'), 'explore');
    assert.equal(resolveLastDiscoveryTab('profile', 'manga'), 'manga');
    assert.equal(COMPANION_TWO_ORB_WIDTH_PX, 96);
    assert.equal(PROFILE_EXPANDED_PILL_WIDTH_PX, 148);
    assert.equal(DOCK_GAP_PX, 10);
    assert.deepEqual(resolveDockPillWidths(false, false), {
      leftPillWidth: 'calc(100% - 106px)',
      rightPillWidth: '96px',
    });
    assert.deepEqual(resolveDockPillWidths(false, true), {
      leftPillWidth: '52px',
      rightPillWidth: 'calc(100% - 62px)',
    });
    assert.deepEqual(resolveDockPillWidths(true, false), {
      leftPillWidth: '96px',
      rightPillWidth: 'calc(100% - 106px)',
    });
    assert.deepEqual(resolveDockPillWidths(true, true), {
      leftPillWidth: '96px',
      rightPillWidth: 'calc(100% - 106px)',
    });
    assert.equal(resolveProfilePillLabel(false, 'Nilesh'), 'Profile');
    assert.equal(resolveProfilePillLabel(true, ''), 'Profile');
    assert.equal(resolveProfilePillLabel(true, 'Guest Mode'), 'Profile');
    assert.equal(resolveProfilePillLabel(true, 'Nilesh'), 'Nilesh');
    assert.equal(resolveRightPillDestination('anime', 'account'), null);
    assert.equal(resolveRightPillDestination('explore', 'account'), null);
    assert.equal(resolveRightPillDestination('manga', 'account'), null);
    assert.deepEqual(resolveRightPillDestination('profile', 'account'), { key: 'account', label: 'Profile' });
    assert.equal(resolveRightPillDestination('lists', 'account'), null);
    assert.deepEqual(resolveRightPillDestination('friends', 'account'), { key: 'friends', label: 'Friends' });
    assert.deepEqual(resolveRightPillDestination('leaderboard', 'account'), { key: 'leaderboard', label: 'Leaderboard' });
    assert.deepEqual(resolveRightPillDestination('trivia', 'account'), { key: 'arena', label: 'Trivia' });
    assert.deepEqual(resolveRightPillDestination('wallpapers', 'account'), { key: 'wallpapers', label: 'Wallpapers' });
    assert.deepEqual(resolveRightPillDestination('profile', 'settings'), { key: 'settings', label: 'Settings' });
    assert.deepEqual(resolveRightPillDestination('profile', 'appearance'), { key: 'settings', label: 'Settings' });
    assert.deepEqual(resolveRightPillDestination('profile', 'leaderboard'), { key: 'leaderboard', label: 'Leaderboard' });
    assert.deepEqual(resolveRightPillDestination('profile', 'arena'), { key: 'arena', label: 'Trivia' });
    assert.deepEqual(resolveRightPillDestination('profile', 'wallpapers'), { key: 'wallpapers', label: 'Wallpapers' });
    assert.deepEqual(resolveRightPillDestination('profile', 'admin'), { key: 'admin', label: 'Console' });
    assert.deepEqual(resolveDockElementLayout('anime', 'account', false), {
      state: 'A',
      pillCount: 2,
      leftMode: 'tabs',
      main: 'tabs',
      rightMode: 'paired-capsule',
      library: 'paired',
      profile: 'orb',
      destination: null,
    });
    assert.deepEqual(resolveDockElementLayout('lists', 'account', false), {
      state: 'B',
      pillCount: 3,
      leftMode: 'orb',
      main: 'orb',
      rightMode: 'split',
      library: 'pill',
      profile: 'orb',
      destination: null,
    });
    assert.deepEqual(resolveDockElementLayout('anime', 'account', true), {
      state: 'C',
      pillCount: 2,
      leftMode: 'paired-capsule',
      main: 'orb',
      rightMode: 'popup-open',
      library: 'paired',
      profile: 'hidden',
      destination: null,
    });
    assert.deepEqual(resolveDockElementLayout('profile', 'account', false), {
      state: 'D',
      pillCount: 2,
      leftMode: 'paired-capsule',
      main: 'orb',
      rightMode: 'identity-pill',
      library: 'paired',
      profile: 'pill',
      destination: { key: 'account', label: 'Profile' },
    });
    assert.deepEqual(resolveDockElementLayout('profile', 'settings', false), {
      state: 'D',
      pillCount: 2,
      leftMode: 'paired-capsule',
      main: 'orb',
      rightMode: 'identity-pill',
      library: 'paired',
      profile: 'pill',
      destination: { key: 'settings', label: 'Settings' },
    });
    assert.deepEqual(resolveDockElementLayout('friends', 'account', false), {
      state: 'D',
      pillCount: 2,
      leftMode: 'paired-capsule',
      main: 'orb',
      rightMode: 'identity-pill',
      library: 'paired',
      profile: 'pill',
      destination: { key: 'friends', label: 'Friends' },
    });
    assert.deepEqual(resolveDockElementLayout('leaderboard', 'account', false), {
      state: 'D',
      pillCount: 2,
      leftMode: 'paired-capsule',
      main: 'orb',
      rightMode: 'identity-pill',
      library: 'paired',
      profile: 'pill',
      destination: { key: 'leaderboard', label: 'Leaderboard' },
    });
    assert.deepEqual(resolveDockElementLayout('trivia', 'account', false), {
      state: 'D',
      pillCount: 2,
      leftMode: 'paired-capsule',
      main: 'orb',
      rightMode: 'identity-pill',
      library: 'paired',
      profile: 'pill',
      destination: { key: 'arena', label: 'Trivia' },
    });
    assert.deepEqual(resolveDockElementLayout('wallpapers', 'account', false), {
      state: 'D',
      pillCount: 2,
      leftMode: 'paired-capsule',
      main: 'orb',
      rightMode: 'identity-pill',
      library: 'paired',
      profile: 'pill',
      destination: { key: 'wallpapers', label: 'Wallpapers' },
    });
  });

  it('exposes the exact 6 standard rows + System Console row 7 in required order', () => {
    assert.deepEqual(
      PROFILE_MENU_ITEMS.map((i) => i.label),
      [
        'Profile',
        'Friends',
        'Leaderboard',
        'Trivia',
        'Wallpapers & PFPs',
        'Settings',
      ]
    );
    assert.equal(SYSTEM_CONSOLE_MENU_ITEM.key, 'admin');
    assert.equal(SYSTEM_CONSOLE_MENU_ITEM.label, 'System Console');
    assert.equal(getProfileSectionLabel('settings'), 'Settings');
    assert.equal(getProfileSectionLabel('appearance'), 'Themes');
    assert.equal(getProfileSectionLabel('extensions'), 'Extensions');
    assert.equal(getProfileSectionLabel('ai'), 'AI & Keys');
    assert.equal(getProfileSectionLabel('updates'), 'Backup');
    assert.equal(getProfileSectionLabel('admin'), 'System Console');
  });

  it('keeps profile aura calm when inactive and fades Ryu whenever menu is open', () => {
    assert.equal(shouldShowProfileAura('discovery', false), false);
    assert.equal(shouldShowProfileAura('lists', false), false);
    assert.equal(shouldShowProfileAura('discovery', true), true);
    assert.equal(shouldShowProfileAura('profile', false), true);
    assert.equal(shouldFadeRyuForPopover(false), false);
    assert.equal(shouldFadeRyuForPopover(true), true);
  });

  it('maintains compact dock constants and disabled scroll-shrink', () => {
    assert.equal(DOCK_HEIGHT_PX, 52);
    assert.equal(COLLAPSED_ORB_SIZE_PX, 52);
    assert.equal(RYU_DOCK_CLEARANCE_PX, 70);
    assert.equal(resolveScrollShrink(300, 100, true, false), false);
  });

  it('never displays generic Profile/Menu placeholders in identity footer', () => {
    assert.deepEqual(
      resolveProfileIdentityDisplay({
        isSignedIn: false,
        displayName: 'Profile',
        sequenceNumber: 9,
        sequenceTitle: 'Initiate',
      }),
      { displayName: 'Guest', sequenceLine: 'SEQ 9 · Initiate', monogram: 'G' }
    );
    assert.deepEqual(
      resolveProfileIdentityDisplay({
        isSignedIn: true,
        displayName: 'Nilesh',
        sequenceNumber: 0,
        sequenceTitle: 'Transcended',
      }),
      { displayName: 'Nilesh', sequenceLine: 'SEQ 0 · Transcended', monogram: 'N' }
    );
    assert.deepEqual(resolveProfileFooterState(false), {
      showSignInPill: false,
      statusLabel: null,
      showIdentityInBottomBar: true,
    });
  });
});
