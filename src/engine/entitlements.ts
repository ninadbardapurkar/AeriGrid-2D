export type ProFeatureKey =
  | 'cloud_sync'
  | 'unlimited_versions'
  | 'dxf_export'
  | 'ardupilot_param'
  | 'bom_csv';

export const FREE_TRIAL_MAX_VERSIONS = 2;
export const PRO_PRICE_INR = 99;
export const EARLY_ACCESS_UNLOCK_ALL_SIGNED_IN = true;

export type EntitlementTierLabel = 'PRO' | 'EARLY ACCESS' | 'GUEST TRIAL';

export interface EntitlementAccessResult {
  allowed: boolean;
  tierLabel: EntitlementTierLabel;
  reason?: string;
}

const FEATURE_LABELS: Record<ProFeatureKey, string> = {
  cloud_sync: 'Cloud Sync',
  unlimited_versions: `More than ${FREE_TRIAL_MAX_VERSIONS} Version Snapshots`,
  dxf_export: '1:1 mm DXF Export',
  ardupilot_param: 'ArduPilot .PARAM Export',
  bom_csv: 'BOM CSV Export',
};

export function canAccessFeature(
  state: { isSignedIn: boolean; isPro: boolean },
  feature: ProFeatureKey,
  currentVersionCount = 0
): EntitlementAccessResult {
  if (state.isPro) {
    return { allowed: true, tierLabel: 'PRO' };
  }

  if (state.isSignedIn && EARLY_ACCESS_UNLOCK_ALL_SIGNED_IN) {
    return { allowed: true, tierLabel: 'EARLY ACCESS' };
  }

  if (feature === 'unlimited_versions') {
    if (currentVersionCount < FREE_TRIAL_MAX_VERSIONS) {
      return { allowed: true, tierLabel: 'GUEST TRIAL' };
    }
    return {
      allowed: false,
      tierLabel: 'GUEST TRIAL',
      reason: `Guest Trial includes up to ${FREE_TRIAL_MAX_VERSIONS} local snapshots. Sign in for free Early Access to save unlimited versions.`,
    };
  }

  return {
    allowed: false,
    tierLabel: 'GUEST TRIAL',
    reason: `${FEATURE_LABELS[feature]} requires a free Early Access account. Sign in to unlock all Pro exports and cloud sync.`,
  };
}
