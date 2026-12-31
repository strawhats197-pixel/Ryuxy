import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PRIVACY_CONSENT_VERSION,
  hasAcceptedPrivacyConsent,
  isPrivacyConsentRequiredForAuthAction,
  serializePrivacyConsent,
} from './privacyConsent.ts';

describe('privacyConsent DPDP helpers', () => {
  it('validates serialized consent payload and version strictly', () => {
    const raw = serializePrivacyConsent('2026-12-30T10:00:00.000Z');
    assert.equal(hasAcceptedPrivacyConsent(raw), true);
    assert.equal(hasAcceptedPrivacyConsent(raw, 'outdated-version'), false);
    assert.equal(hasAcceptedPrivacyConsent(null), false);
    assert.equal(hasAcceptedPrivacyConsent('not-json'), false);
    assert.equal(
      hasAcceptedPrivacyConsent(
        JSON.stringify({ accepted: false, version: PRIVACY_CONSENT_VERSION })
      ),
      false
    );
  });

  it('requires consent on registration and first-time Google onboarding only', () => {
    assert.equal(
      isPrivacyConsentRequiredForAuthAction({
        tab: 'google',
        emailMode: 'login',
        phoneMode: 'login',
        alreadyConsented: false,
      }),
      true
    );
    assert.equal(
      isPrivacyConsentRequiredForAuthAction({
        tab: 'google',
        emailMode: 'login',
        phoneMode: 'login',
        alreadyConsented: true,
      }),
      false
    );
    assert.equal(
      isPrivacyConsentRequiredForAuthAction({
        tab: 'email',
        emailMode: 'login',
        phoneMode: 'login',
        alreadyConsented: false,
      }),
      false
    );
    assert.equal(
      isPrivacyConsentRequiredForAuthAction({
        tab: 'email',
        emailMode: 'register',
        phoneMode: 'login',
        alreadyConsented: true,
      }),
      true
    );
    assert.equal(
      isPrivacyConsentRequiredForAuthAction({
        tab: 'phone',
        emailMode: 'login',
        phoneMode: 'login',
        alreadyConsented: false,
      }),
      false
    );
    assert.equal(
      isPrivacyConsentRequiredForAuthAction({
        tab: 'phone',
        emailMode: 'login',
        phoneMode: 'register',
        alreadyConsented: true,
      }),
      true
    );
  });
});
