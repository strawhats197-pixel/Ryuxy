/**
 * Pure helper functions for deciding when the floating Ryu companion overlay
 * should automatically hide so it never covers modals, sheets, dropdown menus,
 * readers, or dedicated full-screen sub-pages.
 */

export interface RyuExplicitHideFlags {
  enabled: boolean;
  hiddenProp?: boolean;
  isKeyboardOpen?: boolean;
  appLocked?: boolean;
  onboardingVisible?: boolean;
  detailOpen?: boolean;
  raphaelOpen?: boolean;
  wallpaperStudioOpen?: boolean;
  sanctuaryOpen?: boolean;
  publicProfileOpen?: boolean;
  sharedPreviewOpen?: boolean;
  levelMilestoneOpen?: boolean;
  signInModalOpen?: boolean;
  updateModalOpen?: boolean;
  profileOpen?: boolean;
}

/**
 * CSS selector matching any active blocking overlay, modal, bottom sheet,
 * dropdown portal, menu, reader, or dedicated sub-page that Ryu must hide behind.
 */
export const RYU_HIDE_DOM_SELECTOR = [
  '[data-ryu-hide="true"]',
  '[aria-modal="true"]',
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="listbox"]',
  '[role="menu"]',
  '[data-testid="taste-analytics-page"]',
  '[data-testid="watch-order-page"]',
  '[data-testid="person-detail-page"]',
  '[data-testid="upload-artwork-page"]',
  '[data-testid="wallpaper-lightbox"]',
  '[data-testid="manga-reader-overlay"]',
  '[data-testid="book-reader-modal"]',
].join(',');

export function shouldHideRyuFromFlags(flags: RyuExplicitHideFlags): boolean {
  if (!flags.enabled) return true;
  return Boolean(
    flags.hiddenProp ||
      flags.isKeyboardOpen ||
      flags.appLocked ||
      flags.onboardingVisible ||
      flags.detailOpen ||
      flags.raphaelOpen ||
      flags.wallpaperStudioOpen ||
      flags.sanctuaryOpen ||
      flags.publicProfileOpen ||
      flags.sharedPreviewOpen ||
      flags.levelMilestoneOpen ||
      flags.signInModalOpen ||
      flags.updateModalOpen ||
      flags.profileOpen
  );
}

/**
 * Safely checks whether any matching overlay/sub-page element is currently
 * visible in the DOM. Returns false in non-DOM test environments.
 */
export function hasBlockingOverlayInDom(root: ParentNode | null | undefined): boolean {
  if (!root || typeof root.querySelectorAll !== 'function') return false;
  const nodes = root.querySelectorAll(RYU_HIDE_DOM_SELECTOR);
  for (let i = 0; i < nodes.length; i += 1) {
    const el = nodes[i] as HTMLElement;
    if (!el) continue;
    // Skip elements explicitly marked hidden/aria-hidden
    if (el.getAttribute('aria-hidden') === 'true') continue;
    if (el.hasAttribute('hidden')) continue;
    // Ignore Ryu's own portal if anything ever nested inside it
    if (el.getAttribute('data-testid') === 'ryu-companion-overlay') continue;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        continue;
      }
    }
    return true;
  }
  return false;
}
