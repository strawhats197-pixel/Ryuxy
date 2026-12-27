import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  COLLAPSED_ORB_SIZE_PX,
  DOCK_COMPACT_HEIGHT_PX,
  DOCK_HEIGHT_PX,
  PROFILE_MENU_ITEMS,
  RYU_DOCK_CLEARANCE_PX,
  SYSTEM_CONSOLE_MENU_ITEM,
  getProfileSectionLabel,
  mapProfileMenuToSection,
  resolveActiveDockGroup,
  resolveCompanionCapsuleState,
  resolveCoreTabIndex,
  resolveExploreTabIndex,
  resolveProfileFooterState,
  resolveProfileIdentityDisplay,
  resolveScrollShrink,
  shouldFadeRyuForPopover,
  shouldShowProfileAura,
} from './liquidGlassDock.ts';

describe('liquidGlassDock helpers', () => {
  it('resolves active dock group accurately', () => {
    assert.equal(resolveActiveDockGroup('anime', false), 'core');
    assert.equal(resolveActiveDockGroup('lists', false), 'core');
    assert.equal(resolveActiveDockGroup('friends', false), 'core');
    assert.equal(resolveActiveDockGroup('explore', false), 'explore');
    assert.equal(resolveActiveDockGroup('manga', false), 'explore');
    assert.equal(resolveActiveDockGroup('profile', false), 'profile');
  });

  it('gives open profile menu priority over underlying screen', () => {
    assert.equal(resolveActiveDockGroup('anime', true), 'profile');
    assert.equal(resolveActiveDockGroup('explore', true), 'profile');
    assert.equal(resolveActiveDockGroup('manga', true), 'profile');
  });

  it('computes active lens indices for core and explore groups', () => {
    assert.equal(resolveCoreTabIndex('anime'), 0);
    assert.equal(resolveCoreTabIndex('lists'), 1);
    assert.equal(resolveCoreTabIndex('friends'), 2);
    assert.equal(resolveCoreTabIndex('explore'), 0);

    assert.equal(resolveExploreTabIndex('explore', 'anime'), 0);
    assert.equal(resolveExploreTabIndex('manga', 'anime'), 1);
    assert.equal(resolveExploreTabIndex('manga', 'cinema'), 1);
    assert.equal(resolveExploreTabIndex('explore', 'cinema'), 2);
  });

  it('collapses both left core orb and explore orb symmetrically when profile is active', () => {
    assert.deepEqual(resolveCompanionCapsuleState('core'), {
      showRightCompanion: true,
      showLeftCoreOrb: false,
      showExploreOrbOnly: false,
      showProfilePill: false,
    });
    assert.deepEqual(resolveCompanionCapsuleState('explore'), {
      showRightCompanion: false,
      showLeftCoreOrb: true,
      showExploreOrbOnly: false,
      showProfilePill: true,
    });
    assert.deepEqual(resolveCompanionCapsuleState('profile'), {
      showRightCompanion: false,
      showLeftCoreOrb: true,
      showExploreOrbOnly: true,
      showProfilePill: true,
    });
  });

  it('keeps profile aura calm when inactive and fades Ryu whenever menu is open', () => {
    assert.equal(shouldShowProfileAura('core', false), false);
    assert.equal(shouldShowProfileAura('explore', false), false);
    assert.equal(shouldShowProfileAura('core', true), true);
    assert.equal(shouldShowProfileAura('profile', false), true);
    assert.equal(shouldFadeRyuForPopover(false), false);
    assert.equal(shouldFadeRyuForPopover(true), true);
  });

  it('maintains balanced flagship dock geometry constants', () => {
    assert.equal(DOCK_HEIGHT_PX, 60);
    assert.equal(DOCK_COMPACT_HEIGHT_PX, 46);
    assert.equal(COLLAPSED_ORB_SIZE_PX, 60);
    assert.equal(RYU_DOCK_CLEARANCE_PX, 78);
  });

  it('exposes the exact 6 plush profile menu items with Wallpapers & PFPs under Themes', () => {
    assert.deepEqual(
      PROFILE_MENU_ITEMS.map((i) => ({ label: i.label, subtitle: i.subtitle })),
      [
        { label: 'Profile', subtitle: 'Stats, Sequence & Wrapped' },
        { label: 'Themes', subtitle: 'Colors, Aura & Playback' },
        { label: 'Wallpapers & PFPs', subtitle: '4K art & character avatars' },
        { label: 'Extensions', subtitle: 'Stream sources & add-ons' },
        { label: 'AI & Key', subtitle: 'Raphael & Gemini API key' },
        { label: 'Backup', subtitle: 'Export & restore library' },
      ]
    );
    assert.equal(mapProfileMenuToSection('appearance'), 'appearance');
    assert.equal(mapProfileMenuToSection('wallpapers'), 'wallpapers');
    assert.equal(mapProfileMenuToSection('updates'), 'updates');
    assert.equal(getProfileSectionLabel('account'), 'Profile');
    assert.equal(getProfileSectionLabel('appearance'), 'Themes');
    assert.equal(getProfileSectionLabel('wallpapers'), 'Wallpapers & PFPs');
    assert.equal(getProfileSectionLabel('extensions'), 'Extensions');
    assert.equal(getProfileSectionLabel('ai'), 'AI & Key');
    assert.equal(getProfileSectionLabel('updates'), 'Backup');
    assert.equal(getProfileSectionLabel('admin'), 'System Console');
    assert.equal(SYSTEM_CONSOLE_MENU_ITEM.key, 'admin');
    assert.equal(SYSTEM_CONSOLE_MENU_ITEM.label, 'System Console');
    assert.equal(SYSTEM_CONSOLE_MENU_ITEM.subtitle, 'Moderation, telemetry & releases');
    assert.equal(getProfileSectionLabel(undefined), 'Profile');
  });

  it('keeps scroll-shrink permanently disabled so active orb and label stay visible', () => {
    assert.equal(resolveScrollShrink(0, 120, true, false), false);
    assert.equal(resolveScrollShrink(80, 40, false, false), false);
    assert.equal(resolveScrollShrink(300, 100, true, false), false);
    assert.equal(resolveScrollShrink(300, 100, true, true), false);
  });

  it('never displays generic Profile/Menu placeholders in identity header', () => {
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
        displayName: 'Menu',
        sequenceNumber: 0,
        sequenceTitle: 'Transcended',
      }),
      { displayName: 'Guest', sequenceLine: 'SEQ 0 · Transcended', monogram: 'G' }
    );
    assert.deepEqual(
      resolveProfileIdentityDisplay({
        isSignedIn: true,
        displayName: 'Akira',
        sequenceNumber: 0,
        sequenceTitle: 'Transcended',
      }),
      { displayName: 'Akira', sequenceLine: 'SEQ 0 · Transcended', monogram: 'A' }
    );
  });

  it('anchors identity cleanly in the bottom bar with no Sign in or Guest mode text', () => {
    assert.deepEqual(resolveProfileFooterState(false), {
      showSignInPill: false,
      statusLabel: null,
      showIdentityInBottomBar: true,
    });
    assert.deepEqual(resolveProfileFooterState(true), {
      showSignInPill: false,
      statusLabel: null,
      showIdentityInBottomBar: true,
    });
  });
});
