import { describe, expect, it } from 'vitest';
import {
  canAccessFeature,
  FREE_TRIAL_MAX_VERSIONS,
} from './entitlements';

describe('entitlements engine', () => {
  it('Guest Trial allows versions 1-2 and blocks version 3+ and pro exports', () => {
    const guest = { isSignedIn: false, isPro: false };

    expect(
      canAccessFeature(guest, 'unlimited_versions', 0).allowed
    ).toBe(true);
    expect(
      canAccessFeature(guest, 'unlimited_versions', FREE_TRIAL_MAX_VERSIONS - 1)
        .allowed
    ).toBe(true);

    const v3 = canAccessFeature(
      guest,
      'unlimited_versions',
      FREE_TRIAL_MAX_VERSIONS
    );
    expect(v3.allowed).toBe(false);
    expect(v3.tierLabel).toBe('GUEST TRIAL');

    expect(canAccessFeature(guest, 'dxf_export').allowed).toBe(false);
    expect(canAccessFeature(guest, 'ardupilot_param').allowed).toBe(false);
    expect(canAccessFeature(guest, 'bom_csv').allowed).toBe(false);
    expect(canAccessFeature(guest, 'cloud_sync').allowed).toBe(false);
  });

  it('Signed-In Early Access unlocks all features and unlimited versions', () => {
    const signedIn = { isSignedIn: true, isPro: false };

    const res = canAccessFeature(signedIn, 'unlimited_versions', 10);
    expect(res.allowed).toBe(true);
    expect(res.tierLabel).toBe('EARLY ACCESS');

    expect(canAccessFeature(signedIn, 'dxf_export').allowed).toBe(true);
    expect(canAccessFeature(signedIn, 'ardupilot_param').allowed).toBe(true);
    expect(canAccessFeature(signedIn, 'bom_csv').allowed).toBe(true);
    expect(canAccessFeature(signedIn, 'cloud_sync').allowed).toBe(true);
  });

  it('Pro unlocks all features with PRO tierLabel', () => {
    const pro = { isSignedIn: true, isPro: true };
    const res = canAccessFeature(pro, 'dxf_export');
    expect(res.allowed).toBe(true);
    expect(res.tierLabel).toBe('PRO');
    expect(canAccessFeature(pro, 'unlimited_versions', 50).allowed).toBe(true);
  });
});
